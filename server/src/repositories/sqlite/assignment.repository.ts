import type { DatabaseSync } from 'node:sqlite';
import type { Assignment, AssignmentStatus, CreateAssignmentDto, UpdateAssignmentDto } from '@assignment-app/shared';
import { mapAssignmentRowToApi, type AssignmentDbRow } from '../../mappers/api.model.js';
import type { IAssignmentRepository } from '../interfaces.js';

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
