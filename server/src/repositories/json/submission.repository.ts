import type { Submission, CreateSubmissionDto, GradeSubmissionDto } from '@assignment-app/shared';
import { loadState, saveState } from '../../utils/storage.util.js';
import { mapSubmissionRowToApi, type SubmissionDbRow } from '../../mappers/api.model.js';
import type { ISubmissionRepository, StudentSubmissionCounts, SubmissionCounts } from '../interfaces.js';

function average(rows: SubmissionDbRow[]): number | null {
  const grades = rows.map((s) => s.grade).filter((g): g is number => typeof g === 'number');
  if (grades.length === 0) return null;
  return Math.round((grades.reduce((sum, g) => sum + g, 0) / grades.length) * 100) / 100;
}

/**
 * 提交仓储 - JSON 文件实现（可切换后端，DB_DRIVER=json）
 */
export class JsonSubmissionRepository implements ISubmissionRepository {
  private submissions: Map<number, SubmissionDbRow> = new Map();
  private nextId = 1;
  private readonly FILE = 'submissions.json';

  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    const state = loadState<SubmissionDbRow>(this.FILE);
    if (state && state.records.length > 0) {
      state.records.forEach((r) => this.submissions.set(r.id, r));
      this.nextId = state.nextId;
    }
  }

  private persist(): void {
    saveState(this.FILE, {
      records: Array.from(this.submissions.values()),
      nextId: this.nextId,
    });
  }

  async create(data: CreateSubmissionDto & {
    assignment_id: number;
    student_id: number;
  }): Promise<Submission> {
    const id = this.nextId++;
    const now = new Date().toISOString();
    const submission: SubmissionDbRow = {
      id,
      assignment_id: data.assignment_id,
      student_id: data.student_id,
      content: data.content,
      status: 'pending',
      grade: null,
      feedback: null,
      submitted_at: now,
      graded_at: null,
    };
    this.submissions.set(id, submission);
    this.persist();
    return mapSubmissionRowToApi(submission);
  }

  async findByAssignment(assignmentId: number): Promise<Submission[]> {
    const results = Array.from(this.submissions.values())
      .filter((s) => s.assignment_id === assignmentId)
      .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
    return results.map(mapSubmissionRowToApi);
  }

  async findByStudentAndAssignment(studentId: number, assignmentId: number): Promise<Submission | null> {
    for (const s of this.submissions.values()) {
      if (s.student_id === studentId && s.assignment_id === assignmentId) {
        return mapSubmissionRowToApi(s);
      }
    }
    return null;
  }

  async findById(id: number): Promise<Submission | null> {
    const submission = this.submissions.get(id);
    return submission ? mapSubmissionRowToApi(submission) : null;
  }

  async grade(id: number, data: GradeSubmissionDto): Promise<Submission | null> {
    const submission = this.submissions.get(id);
    if (!submission) return null;

    submission.grade = data.grade;
    submission.feedback = data.feedback ?? null;
    submission.status = 'graded';
    submission.graded_at = new Date().toISOString();

    this.persist();
    return mapSubmissionRowToApi(submission);
  }

  async hasSubmitted(studentId: number, assignmentId: number): Promise<boolean> {
    return (await this.findByStudentAndAssignment(studentId, assignmentId)) !== null;
  }

  async stats(): Promise<SubmissionCounts> {
    const all = Array.from(this.submissions.values());
    const graded = all.filter((s) => s.status === 'graded');
    return {
      total: all.length,
      pending: all.filter((s) => s.status === 'pending').length,
      graded: graded.length,
      averageGrade: average(graded),
    };
  }

  async statsByStudent(studentId: number): Promise<StudentSubmissionCounts> {
    const mine = Array.from(this.submissions.values()).filter((s) => s.student_id === studentId);
    const graded = mine.filter((s) => s.status === 'graded');
    return {
      submitted: new Set(mine.map((s) => s.assignment_id)).size,
      pending: mine.filter((s) => s.status === 'pending').length,
      graded: graded.length,
      averageGrade: average(graded),
    };
  }
}
