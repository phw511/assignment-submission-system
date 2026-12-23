import type { Submission, CreateSubmissionDto, GradeSubmissionDto } from '@assignment-app/shared';
import { loadState, saveState } from '../utils/storage.util.js';

interface SubmissionRecord extends Submission {}

/**
 * 提交仓储 - JSON 文件持久化（开发期）
 * 数据落盘到 server/data/submissions.json，进程重启时自动恢复。
 */
class SubmissionRepository {
  private submissions: Map<number, SubmissionRecord> = new Map();
  private nextId = 1;
  private readonly FILE = 'submissions.json';

  /** 初始化完成 Promise，外部可 await 确保数据就绪 */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    const state = loadState<SubmissionRecord>(this.FILE);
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
    const submission: SubmissionRecord = {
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
    return { ...submission };
  }

  async findByAssignment(assignmentId: number): Promise<Submission[]> {
    const results = Array.from(this.submissions.values())
      .filter((s) => s.assignment_id === assignmentId)
      .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
    return results.map((s) => ({ ...s }));
  }

  async findByStudentAndAssignment(studentId: number, assignmentId: number): Promise<Submission | null> {
    for (const s of this.submissions.values()) {
      if (s.student_id === studentId && s.assignment_id === assignmentId) {
        return { ...s };
      }
    }
    return null;
  }

  async findById(id: number): Promise<Submission | null> {
    const submission = this.submissions.get(id);
    return submission ? { ...submission } : null;
  }

  async grade(id: number, data: GradeSubmissionDto): Promise<Submission | null> {
    const submission = this.submissions.get(id);
    if (!submission) return null;

    submission.grade = data.grade;
    submission.feedback = data.feedback ?? null;
    submission.status = 'graded';
    submission.graded_at = new Date().toISOString();

    this.persist();
    return { ...submission };
  }

  async hasSubmitted(studentId: number, assignmentId: number): Promise<boolean> {
    return (await this.findByStudentAndAssignment(studentId, assignmentId)) !== null;
  }
}

export const submissionRepository = new SubmissionRepository();
