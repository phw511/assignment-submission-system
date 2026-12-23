import type { Assignment, AssignmentStatus, CreateAssignmentDto, UpdateAssignmentDto } from '@assignment-app/shared';
import { repositories } from '../repositories/index.js';
import { Errors } from '../utils/errors.js';
import type { AuthUser } from '../types.js';

export class AssignmentService {
  async list(filters?: { status?: AssignmentStatus }): Promise<Assignment[]> {
    return repositories.assignments.findAll(filters);
  }

  async getById(id: number): Promise<Assignment> {
    const assignment = await repositories.assignments.findById(id);
    if (!assignment) {
      throw Errors.notFound('作业不存在');
    }
    return assignment;
  }

  async create(dto: CreateAssignmentDto, user: AuthUser): Promise<Assignment> {
    // 权限检查：仅教师可创建
    if (user.role !== 'teacher') {
      throw Errors.forbidden('仅教师可以创建作业');
    }

    // 业务校验：截止时间必须为未来
    const deadline = new Date(dto.deadline);
    if (deadline.getTime() <= Date.now()) {
      throw Errors.validation('截止时间必须为未来时间');
    }

    return repositories.assignments.create({
      ...dto,
      teacher_id: user.id,
    });
  }

  async update(id: number, dto: UpdateAssignmentDto, user: AuthUser): Promise<Assignment> {
    if (user.role !== 'teacher') {
      throw Errors.forbidden('仅教师可以修改作业');
    }

    const existing = await repositories.assignments.findById(id);
    if (!existing) {
      throw Errors.notFound('作业不存在');
    }

    // 只有创建者可以修改
    if (existing.teacher_id !== user.id) {
      throw Errors.forbidden('只能修改自己创建的作业');
    }

    if (dto.deadline) {
      const deadline = new Date(dto.deadline);
      if (deadline.getTime() <= Date.now()) {
        throw Errors.validation('截止时间必须为未来时间');
      }
    }

    const updated = await repositories.assignments.update(id, dto);
    if (!updated) {
      throw Errors.internal('更新失败');
    }
    return updated;
  }

  async delete(id: number, user: AuthUser): Promise<void> {
    if (user.role !== 'teacher') {
      throw Errors.forbidden('仅教师可以删除作业');
    }

    const existing = await repositories.assignments.findById(id);
    if (!existing) {
      throw Errors.notFound('作业不存在');
    }

    if (existing.teacher_id !== user.id) {
      throw Errors.forbidden('只能删除自己创建的作业');
    }

    await repositories.assignments.delete(id);
  }
}

export const assignmentService = new AssignmentService();
