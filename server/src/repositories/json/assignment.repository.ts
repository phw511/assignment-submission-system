import type { Assignment, AssignmentStatus, CreateAssignmentDto, UpdateAssignmentDto } from '@assignment-app/shared';
import { loadState, saveState } from '../../utils/storage.util.js';
import { mapAssignmentRowToApi, type AssignmentDbRow } from '../../mappers/api.model.js';
import type { IAssignmentRepository } from '../interfaces.js';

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
