import type { Assignment, AssignmentSort, AssignmentStatus, CreateAssignmentDto, UpdateAssignmentDto } from '@assignment-app/shared';
import { loadState, saveState } from '../../utils/storage.util.js';
import { mapAssignmentRowToApi, type AssignmentDbRow } from '../../mappers/api.model.js';
import type { AssignmentCounts, AssignmentPageQuery, IAssignmentRepository } from '../interfaces.js';

/** 排序比较器：与 SQLite 实现的 ORDER BY 语义保持一致（同值按 id 升序/降序兜底） */
const COMPARATORS: Record<AssignmentSort, (a: AssignmentDbRow, b: AssignmentDbRow) => number> = {
  created_desc: (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
  created_asc: (a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id,
  deadline_asc: (a, b) => a.deadline.localeCompare(b.deadline) || a.id - b.id,
  deadline_desc: (a, b) => b.deadline.localeCompare(a.deadline) || b.id - a.id,
};

/**
 * 作业仓储 - JSON 文件实现（可切换后端，DB_DRIVER=json）
 */
export class JsonAssignmentRepository implements IAssignmentRepository {
  private assignments: Map<number, AssignmentDbRow> = new Map();
  private nextId = 1;
  private readonly FILE = 'assignments.json';

  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    const state = loadState<AssignmentDbRow>(this.FILE);
    if (state && state.records.length > 0) {
      state.records.forEach((r) => this.assignments.set(r.id, r));
      this.nextId = state.nextId;
    }
  }

  private persist(): void {
    saveState(this.FILE, {
      records: Array.from(this.assignments.values()),
      nextId: this.nextId,
    });
  }

  async create(data: CreateAssignmentDto & { teacher_id: number }): Promise<Assignment> {
    const id = this.nextId++;
    const now = new Date().toISOString();
    const assignment: AssignmentDbRow = {
      id,
      title: data.title,
      description: data.description,
      deadline: data.deadline,
      teacher_id: data.teacher_id,
      status: 'active',
      created_at: now,
      updated_at: now,
    };
    this.assignments.set(id, assignment);
    this.persist();
    return mapAssignmentRowToApi(assignment);
  }

  async findAll(filters?: {
    status?: AssignmentStatus;
    teacher_id?: number;
  }): Promise<Assignment[]> {
    let results = Array.from(this.assignments.values());

    if (filters?.status) {
      results = results.filter((a) => a.status === filters.status);
    }
    if (filters?.teacher_id) {
      results = results.filter((a) => a.teacher_id === filters.teacher_id);
    }

    results.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return results.map(mapAssignmentRowToApi);
  }

  async findPage(query: AssignmentPageQuery): Promise<{ items: Assignment[]; total: number }> {
    let results = Array.from(this.assignments.values());
    if (query.status) {
      results = results.filter((a) => a.status === query.status);
    }
    if (query.teacher_id) {
      results = results.filter((a) => a.teacher_id === query.teacher_id);
    }
    const keyword = query.keyword?.trim().toLowerCase();
    if (keyword) {
      results = results.filter(
        (a) =>
          a.title.toLowerCase().includes(keyword) ||
          a.description.toLowerCase().includes(keyword),
      );
    }
    results.sort(COMPARATORS[query.sort ?? 'created_desc']);
    const total = results.length;
    const page = results.slice(query.offset, query.offset + query.limit);
    return { items: page.map(mapAssignmentRowToApi), total };
  }

  async countAssignments(nowIso: string, soonBeforeIso: string): Promise<AssignmentCounts> {
    const counts: AssignmentCounts = { total: 0, active: 0, closed: 0, draft: 0, dueSoon: 0 };
    for (const a of this.assignments.values()) {
      counts.total += 1;
      if (a.status === 'active') {
        counts.active += 1;
        if (a.deadline >= nowIso && a.deadline <= soonBeforeIso) counts.dueSoon += 1;
      } else if (a.status === 'closed') {
        counts.closed += 1;
      } else if (a.status === 'draft') {
        counts.draft += 1;
      }
    }
    return counts;
  }

  async findById(id: number): Promise<Assignment | null> {
    const assignment = this.assignments.get(id);
    return assignment ? mapAssignmentRowToApi(assignment) : null;
  }

  async update(id: number, data: UpdateAssignmentDto): Promise<Assignment | null> {
    const assignment = this.assignments.get(id);
    if (!assignment) return null;

    if (data.title !== undefined) assignment.title = data.title;
    if (data.description !== undefined) assignment.description = data.description;
    if (data.deadline !== undefined) assignment.deadline = data.deadline;
    if (data.status !== undefined) assignment.status = data.status;
    assignment.updated_at = new Date().toISOString();

    this.persist();
    return mapAssignmentRowToApi(assignment);
  }

  async delete(id: number): Promise<boolean> {
    const deleted = this.assignments.delete(id);
    if (deleted) this.persist();
    return deleted;
  }

  async exists(id: number): Promise<boolean> {
    return this.assignments.has(id);
  }
}
