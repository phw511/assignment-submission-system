import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadState } from '../utils/storage.util.js';
import type { AssignmentDbRow, SubmissionDbRow, UserDbRow } from '../mappers/api.model.js';

/**
 * SQLite 连接管理（Node 22 内置 node:sqlite，零原生编译依赖）
 *
 * 对应第六章 PPT 实践 8：引入课程统一 Repository 实现。
 * 所有 SQL 均使用参数化查询（? 占位符），用户输入绝不拼接 SQL。
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
// src/repositories/ → src/ → server/
const DATA_DIR = join(__dirname, '../../data');
/** 数据库文件路径：默认 server/data/assignment.db，测试或 CI 可用 DB_FILE 覆盖以隔离数据 */
export const DB_FILE = process.env.DB_FILE
  ? resolve(process.env.DB_FILE)
  : join(DATA_DIR, 'assignment.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  deadline TEXT NOT NULL,
  teacher_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'closed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'graded')),
  grade INTEGER,
  feedback TEXT,
  submitted_at TEXT NOT NULL,
  graded_at TEXT,
  UNIQUE (assignment_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_created ON assignments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON submissions(assignment_id, submitted_at);
`;

export interface SqliteHandle {
  db: DatabaseSync;
  ready: Promise<void>;
}

/** 打开数据库连接、建表，并异步完成数据迁移与初始化 */
export function openDatabase(): SqliteHandle {
  const dir = dirname(DB_FILE);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(DB_FILE);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return { db, ready: initializeData(db) };
}

/** 事务包装：关联写操作要么全部成功，要么全部回滚 */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function countRows(db: DatabaseSync, table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get() as { total: number };
  return Number(row.total);
}

function syncSequence(db: DatabaseSync, table: string, nextId: number): void {
  // sqlite_sequence 是 SQLite 内部表，name 列没有 UNIQUE 约束，不能用 ON CONFLICT
  const seq = Math.max(0, nextId - 1);
  const row = db.prepare('SELECT seq FROM sqlite_sequence WHERE name = ?').get(table) as
    | { seq: number }
    | undefined;
  if (row) {
    db.prepare('UPDATE sqlite_sequence SET seq = ? WHERE name = ?')
      .run(Math.max(Number(row.seq), seq), table);
  } else {
    db.prepare('INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)').run(table, seq);
  }
}

/**
 * 从原 JSON 数据文件平滑迁移（仅当对应表为空时执行）
 * 保留原始 id 与 created_at，确保重启前后数据一致，不丢失既有业务数据。
 */
function migrateFromJson(db: DatabaseSync): void {
  if (countRows(db, 'users') === 0) {
    const state = loadState<UserDbRow>('users.json');
    if (state && state.records.length > 0) {
      const insert = db.prepare(
        `INSERT INTO users (id, username, name, role, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      transaction(db, () => {
        for (const u of state.records) {
          insert.run(u.id, u.username, u.name, u.role, u.password_hash, u.created_at);
        }
      });
      syncSequence(db, 'users', state.nextId);
    }
  }

  if (countRows(db, 'assignments') === 0) {
    const state = loadState<AssignmentDbRow>('assignments.json');
    if (state && state.records.length > 0) {
      const insert = db.prepare(
        `INSERT INTO assignments
         (id, title, description, deadline, teacher_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      transaction(db, () => {
        for (const a of state.records) {
          insert.run(
            a.id, a.title, a.description, a.deadline,
            a.teacher_id, a.status, a.created_at, a.updated_at,
          );
        }
      });
      syncSequence(db, 'assignments', state.nextId);
    }
  }

  if (countRows(db, 'submissions') === 0) {
    const state = loadState<SubmissionDbRow>('submissions.json');
    if (state && state.records.length > 0) {
      const insert = db.prepare(
        `INSERT INTO submissions
         (id, assignment_id, student_id, content, status, grade, feedback, submitted_at, graded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      transaction(db, () => {
        for (const s of state.records) {
          insert.run(
            s.id, s.assignment_id, s.student_id, s.content, s.status,
            s.grade, s.feedback, s.submitted_at, s.graded_at,
          );
        }
      });
      syncSequence(db, 'submissions', state.nextId);
    }
  }
}

/** 若无任何用户（首次启动且无历史 JSON），seed 测试账号 */
async function seedIfEmpty(db: DatabaseSync): Promise<void> {
  if (countRows(db, 'users') > 0) return;
  const bcrypt = (await import('bcryptjs')).default;
  const hash = await bcrypt.hash('123456', 10);
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO users (username, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)`,
  );
  transaction(db, () => {
    insert.run('teacher', '张老师', 'teacher', hash, now);
    insert.run('student', '李同学', 'student', hash, now);
  });
}

async function initializeData(db: DatabaseSync): Promise<void> {
  migrateFromJson(db);
  await seedIfEmpty(db);
}
