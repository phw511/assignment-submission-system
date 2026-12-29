import type { DatabaseSync } from 'node:sqlite';
import type { CreateSubmissionDto, GradeSubmissionDto, Submission } from '@assignment-app/shared';
import { mapSubmissionRowToApi, type SubmissionDbRow } from '../../mappers/api.model.js';
import { transaction } from '../database.js';
import type { ISubmissionRepository, StudentSubmissionCounts, SubmissionCounts } from '../interfaces.js';

/** 平均分保留两位小数；没有已批改记录时返回 null */
function roundAverage(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return Math.round(Number(value) * 100) / 100;
}

/** 提交仓储 - SQLite 实现（参数化查询 + 事务 + Map to API Model） */
export class SqliteSubmissionRepository implements ISubmissionRepository {
  constructor(private readonly db: DatabaseSync) {}

  async create(data: CreateSubmissionDto & {
    assignment_id: number;
    student_id: number;
  }): Promise<Submission> {
    const now = new Date().toISOString();
    const id = transaction(this.db, () => {
      const result = this.db.prepare(
        `INSERT INTO submissions
         (assignment_id, student_id, content, status, grade, feedback, submitted_at, graded_at)
         VALUES (?, ?, ?, 'pending', NULL, NULL, ?, NULL)`,
      ).run(data.assignment_id, data.student_id, data.content, now);
      return Number(result.lastInsertRowid);
    });
    return (await this.findById(id))!;
  }

  async findByAssignment(assignmentId: number): Promise<Submission[]> {
    const rows = this.db.prepare(
      'SELECT * FROM submissions WHERE assignment_id = ? ORDER BY submitted_at ASC',
    ).all(assignmentId) as unknown as SubmissionDbRow[];
    return rows.map(mapSubmissionRowToApi);
  }

  async findByStudentAndAssignment(studentId: number, assignmentId: number): Promise<Submission | null> {
    const row = this.db.prepare(
      'SELECT * FROM submissions WHERE student_id = ? AND assignment_id = ?',
    ).get(studentId, assignmentId) as SubmissionDbRow | undefined;
    return row ? mapSubmissionRowToApi(row) : null;
  }

  async findById(id: number): Promise<Submission | null> {
    const row = this.db.prepare('SELECT * FROM submissions WHERE id = ?').get(id) as
      | SubmissionDbRow
      | undefined;
    return row ? mapSubmissionRowToApi(row) : null;
  }

  async grade(id: number, data: GradeSubmissionDto): Promise<Submission | null> {
    const now = new Date().toISOString();
    const result = transaction(this.db, () =>
      this.db.prepare(
        `UPDATE submissions
         SET grade = ?, feedback = ?, status = 'graded', graded_at = ?
         WHERE id = ?`,
      ).run(data.grade, data.feedback ?? null, now, id),
    );
    return result.changes > 0 ? this.findById(id) : null;
  }

  async hasSubmitted(studentId: number, assignmentId: number): Promise<boolean> {
    const row = this.db.prepare(
      'SELECT 1 AS ok FROM submissions WHERE student_id = ? AND assignment_id = ?',
    ).get(studentId, assignmentId);
    return row !== undefined;
  }

  async stats(): Promise<SubmissionCounts> {
    const row = this.db.prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
              COALESCE(SUM(CASE WHEN status = 'graded' THEN 1 ELSE 0 END), 0) AS graded,
              AVG(CASE WHEN status = 'graded' THEN grade END) AS avg
       FROM submissions`,
    ).get() as { total: number; pending: number; graded: number; avg: number | null };
    return {
      total: Number(row.total),
      pending: Number(row.pending),
      graded: Number(row.graded),
      averageGrade: roundAverage(row.avg),
    };
  }

  async statsByStudent(studentId: number): Promise<StudentSubmissionCounts> {
    const row = this.db.prepare(
      `SELECT COUNT(DISTINCT assignment_id) AS submitted,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
              COALESCE(SUM(CASE WHEN status = 'graded' THEN 1 ELSE 0 END), 0) AS graded,
              AVG(CASE WHEN status = 'graded' THEN grade END) AS avg
       FROM submissions WHERE student_id = ?`,
    ).get(studentId) as { submitted: number; pending: number; graded: number; avg: number | null };
    return {
      submitted: Number(row.submitted),
      pending: Number(row.pending),
      graded: Number(row.graded),
      averageGrade: roundAverage(row.avg),
    };
  }
}
