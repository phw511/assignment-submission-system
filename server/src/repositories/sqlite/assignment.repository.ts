import type { DatabaseSync } from 'node:sqlite';
import type { Assignment, AssignmentSort, AssignmentStatus, CreateAssignmentDto, UpdateAssignmentDto } from '@assignment-app/shared';
import { mapAssignmentRowToApi, type AssignmentDbRow } from '../../mappers/api.model.js';
import type { AssignmentCounts, AssignmentPageQuery, IAssignmentRepository } from '../interfaces.js';

/** 白名单映射排序参数 → SQL ORDER BY，杜绝把用户输入拼进 SQL */
const ORDER_BY: Record<AssignmentSort, string> = {
  created_desc: 'created_at DESC, id DESC',
  created_asc: 'created_at ASC, id ASC',
  deadline_asc: 'deadline ASC, id ASC',
  deadline_desc: 'deadline DESC, id DESC',
};

/** 转义 LIKE 通配符（% _ \），关键词按字面量匹配 */
function escapeLike(keyword: string): string {
  return keyword.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** 作业仓储 - SQLite 实现（参数化查询 + Map to API Model） */
export class SqliteAssignmentRepository implements IAssignmentRepository {
  constructor(private readonly db: DatabaseSync) {}

  async create(data: CreateAssignmentDto & { teacher_id: number }): Promise<Assignment> {
    const now = new Date().toISOString();
    const result = this.db.prepare(
      `INSERT INTO assignments
       (title, description, deadline, teacher_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)`,
    ).run(data.title, data.description, data.deadline, data.teacher_id, now, now);

    return (await this.findById(Number(result.lastInsertRowid)))!;
  }

  async findAll(filters?: {
    status?: AssignmentStatus;
    teacher_id?: number;
  }): Promise<Assignment[]> {
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (filters?.status) {
      conditions.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.teacher_id) {
      conditions.push('teacher_id = ?');
      params.push(filters.teacher_id);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db.prepare(
      `SELECT * FROM assignments ${where} ORDER BY created_at DESC`,
    ).all(...params) as unknown as AssignmentDbRow[];
    return rows.map(mapAssignmentRowToApi);
  }

  async findPage(query: AssignmentPageQuery): Promise<{ items: Assignment[]; total: number }> {
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (query.status) {
      conditions.push('status = ?');
      params.push(query.status);
    }
    if (query.teacher_id) {
      conditions.push('teacher_id = ?');
      params.push(query.teacher_id);
    }
    const keyword = query.keyword?.trim();
    if (keyword) {
      // 标题或描述命中即可；LIKE 配合 ESCAPE 让 % _ \ 按字面量匹配
      conditions.push("(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
      const pattern = `%${escapeLike(keyword)}%`;
      params.push(pattern, pattern);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = ORDER_BY[query.sort ?? 'created_desc'];

    const countRow = this.db.prepare(
      `SELECT COUNT(*) AS total FROM assignments ${where}`,
    ).get(...params) as { total: number };
    const rows = this.db.prepare(
      `SELECT * FROM assignments ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    ).all(...params, query.limit, query.offset) as unknown as AssignmentDbRow[];

    return { items: rows.map(mapAssignmentRowToApi), total: Number(countRow.total) };
  }

  async countAssignments(nowIso: string, soonBeforeIso: string): Promise<AssignmentCounts> {
    const row = this.db.prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS active,
              COALESCE(SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END), 0) AS closed,
              COALESCE(SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END), 0) AS draft,
              COALESCE(SUM(CASE WHEN status = 'active' AND deadline >= ? AND deadline <= ? THEN 1 ELSE 0 END), 0) AS dueSoon
       FROM assignments`,
    ).get(nowIso, soonBeforeIso) as Record<string, number>;
    return {
      total: Number(row.total),
      active: Number(row.active),
      closed: Number(row.closed),
      draft: Number(row.draft),
      dueSoon: Number(row.dueSoon),
    };
  }

  async findById(id: number): Promise<Assignment | null> {
    const row = this.db.prepare('SELECT * FROM assignments WHERE id = ?').get(id) as
      | AssignmentDbRow
      | undefined;
    return row ? mapAssignmentRowToApi(row) : null;
  }

  async update(id: number, data: UpdateAssignmentDto): Promise<Assignment | null> {
    const sets: string[] = [];
    const params: (string | number)[] = [];
    if (data.title !== undefined) {
      sets.push('title = ?');
      params.push(data.title);
    }
    if (data.description !== undefined) {
      sets.push('description = ?');
      params.push(data.description);
    }
    if (data.deadline !== undefined) {
      sets.push('deadline = ?');
      params.push(data.deadline);
    }
    if (data.status !== undefined) {
      sets.push('status = ?');
      params.push(data.status);
    }
    if (sets.length === 0) return this.findById(id);

    sets.push('updated_at = ?');
    params.push(new Date().toISOString(), id);

    const result = this.db.prepare(
      `UPDATE assignments SET ${sets.join(', ')} WHERE id = ?`,
    ).run(...params);
    return result.changes > 0 ? this.findById(id) : null;
  }

  async delete(id: number): Promise<boolean> {
    const result = this.db.prepare('DELETE FROM assignments WHERE id = ?').run(id);
    return result.changes > 0;
  }

  async exists(id: number): Promise<boolean> {
    const row = this.db.prepare('SELECT 1 AS ok FROM assignments WHERE id = ?').get(id);
    return row !== undefined;
  }
}
