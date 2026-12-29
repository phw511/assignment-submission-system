/**
 * 实践 8 证据采集：统一 Repository + SQLite + Map to API Model + 前后端数据检查
 *
 * 用法（需先 npm run dev）：
 *   node server/scripts/repository-evidence.mjs
 *
 * 产物：docs/evidence/repository-walkthrough.json
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '../..');
const DB_FILE = join(ROOT, 'server/data/assignment.db');
const OUT_FILE = join(ROOT, 'docs/evidence/repository-walkthrough.json');
const SERVER = 'http://localhost:3000';

const API_FIELDS = {
  user: ['created_at', 'id', 'name', 'role', 'token', 'username'],
  assignment: ['created_at', 'deadline', 'description', 'id', 'status', 'teacher_id', 'title', 'updated_at'],
  submission: ['assignment_id', 'content', 'feedback', 'grade', 'graded_at', 'id', 'status', 'student_id', 'submitted_at'],
};

function assert(cond, message) {
  if (!cond) throw new Error('ASSERT FAILED: ' + message);
}

async function api(path, options = {}) {
  const res = await fetch(SERVER + path, options);
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  return { status: res.status, body };
}

function fieldsOf(obj) {
  return Object.keys(obj).sort();
}

const checks = [];
function record(name, expected, actual, passed) {
  checks.push({ name, expected, actual, passed });
  if (!passed) throw new Error(`检查失败: ${name} (expected=${JSON.stringify(expected)}, actual=${JSON.stringify(actual)})`);
  console.log(`  PASS  ${name}`);
}

// ===== 1. SQLite 数据库结构 =====
const db = new DatabaseSync(DB_FILE, { readOnly: true });
const tables = db.prepare(
  `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','assignments','submissions') ORDER BY name`,
).all().map((r) => r.name);
record('SQLite 三张业务表存在', ['assignments', 'submissions', 'users'], tables,
  JSON.stringify(tables) === JSON.stringify(['assignments', 'submissions', 'users']));

const counts = Object.fromEntries(tables.map((t) => [
  t, Number(db.prepare(`SELECT COUNT(*) AS total FROM ${t}`).get().total),
]));
record('SQLite 已有真实数据', '> 0', counts,
  Object.values(counts).every((n) => n > 0));

const schema = Object.fromEntries(tables.map((t) => [
  t, db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`).get(t).sql,
]));
record('外键约束已启用', 'ON DELETE CASCADE', schema.submissions.includes('ON DELETE CASCADE'),
  schema.submissions.includes('ON DELETE CASCADE'));
record('唯一约束防重复提交', 'UNIQUE (assignment_id, student_id)',
  schema.submissions.includes('UNIQUE (assignment_id, student_id)'),
  schema.submissions.includes('UNIQUE (assignment_id, student_id)'));

// ===== 2. 登录与 Map to API Model =====
const jsonHeaders = { 'Content-Type': 'application/json' };
const login = await api('/api/auth/login', {
  method: 'POST', headers: jsonHeaders,
  body: JSON.stringify({ username: 'teacher', password: '123456' }),
});
record('教师登录 200', 200, login.status, login.status === 200);
const token = login.body.token;
const authHeaders = { Authorization: `Bearer ${token}` };

record('登录响应不含 password_hash', false, 'password_hash' in login.body,
  !('password_hash' in login.body));
record('登录响应字段白名单', API_FIELDS.user, fieldsOf(login.body),
  JSON.stringify(fieldsOf(login.body)) === JSON.stringify(API_FIELDS.user));

// 直接查询数据库行（含 password_hash），证明 mapper 剔除了敏感列
const dbUser = db.prepare('SELECT * FROM users WHERE username = ?').get('teacher');
record('数据库行确实含 password_hash', true, 'password_hash' in dbUser,
  'password_hash' in dbUser && String(dbUser.password_hash).startsWith('$2'));

// ===== 3. 作业与提交 API Model 字段白名单 & DB 一致性 =====
const list = await api('/api/assignments', { headers: authHeaders });
record('作业列表 200', 200, list.status, list.status === 200);
assert(list.body && Array.isArray(list.body.data) && list.body.data.length > 0, '作业列表（分页结构）非空');
record('列表响应为分页结构', 'data / total / page / pageSize', Object.keys(list.body),
  ['data', 'total', 'page', 'pageSize'].every((k) => k in list.body));
record('作业响应字段白名单', API_FIELDS.assignment, fieldsOf(list.body.data[0]),
  JSON.stringify(fieldsOf(list.body.data[0])) === JSON.stringify(API_FIELDS.assignment));

const sample = list.body.data[0];
const dbAssignment = db.prepare('SELECT * FROM assignments WHERE id = ?').get(sample.id);
record('API Model 与 SQLite 行字段一致', sample,
  {
    id: dbAssignment.id, title: dbAssignment.title, description: dbAssignment.description,
    deadline: dbAssignment.deadline, teacher_id: dbAssignment.teacher_id,
    status: dbAssignment.status, created_at: dbAssignment.created_at, updated_at: dbAssignment.updated_at,
  },
  JSON.stringify(sample) === JSON.stringify({
    id: dbAssignment.id, title: dbAssignment.title, description: dbAssignment.description,
    deadline: dbAssignment.deadline, teacher_id: dbAssignment.teacher_id,
    status: dbAssignment.status, created_at: dbAssignment.created_at, updated_at: dbAssignment.updated_at,
  }));

const subs = await api(`/api/assignments/${sample.id}/submissions`, { headers: authHeaders });
record('提交列表 200', 200, subs.status, subs.status === 200);
if (subs.body.length > 0) {
  record('提交响应字段白名单', API_FIELDS.submission, fieldsOf(subs.body[0]),
    JSON.stringify(fieldsOf(subs.body[0])) === JSON.stringify(API_FIELDS.submission));
}

// ===== 4. 参数化查询 / SQL 注入防护 =====
const injectionLogin = await api('/api/auth/login', {
  method: 'POST', headers: jsonHeaders,
  body: JSON.stringify({ username: "teacher' OR '1'='1", password: '123456' }),
});
record('SQL 注入登录被拒绝', 401, injectionLogin.status, injectionLogin.status === 401);
record('统一错误模型', 'UNAUTHORIZED', injectionLogin.body?.error,
  injectionLogin.body?.error === 'UNAUTHORIZED');

const injectionParam = await api("/api/assignments/1' OR '1'='1", { headers: authHeaders });
record('非法 id 参数被 Schema 拦截', 400, injectionParam.status, injectionParam.status === 400);

// ===== 5. 前后端数据检查 =====
const badCreate = await api('/api/assignments', {
  method: 'POST', headers: { ...jsonHeaders, ...authHeaders },
  body: JSON.stringify({ title: '', description: '', deadline: 'bad-date' }),
});
record('后端 Schema 校验拦截非法输入', 400, badCreate.status, badCreate.status === 400);
record('校验错误含统一错误模型', 'VALIDATION_ERROR', badCreate.body?.error,
  badCreate.body?.error === 'VALIDATION_ERROR');

db.close();

mkdirSync(dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, JSON.stringify({
  generated_at: new Date().toISOString(),
  database: 'server/data/assignment.db',
  driver: 'sqlite (node:sqlite)',
  tables,
  counts,
  api_field_whitelists: API_FIELDS,
  checks,
  summary: `${checks.length}/${checks.length} PASS`,
}, null, 2), 'utf-8');

console.log(`\n实践 8 证据采集完成：${checks.length}/${checks.length} PASS -> ${OUT_FILE}`);
