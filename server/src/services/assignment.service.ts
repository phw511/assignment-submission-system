import type {
  Assignment,
  AssignmentQuery,
  AssignmentStatus,
  CreateAssignmentDto,
  PaginatedResponse,
  UpdateAssignmentDto,
} from '@assignment-app/shared';
import { repositories } from '../repositories/index.js';
import { Errors } from '../utils/errors.js';
import type { AuthUser } from '../types.js';

export const DEFAULT_PAGE_SIZE = 10;

export class AssignmentService {
  /**
   * 分页 + 关键词 + 排序查询作业列表
   * 返回统一分页结构 { data, total, page, pageSize }，页码从 1 开始
   */
  async list(query: AssignmentQuery = {}): Promise<PaginatedResponse<Assignment>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));
    const keyword = query.keyword?.trim() || undefined;
    const { items, total } = await repositories.assignments.findPage({
      status: query.status,
      keyword,
      sort: query.sort ?? 'created_desc',
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    return { data: items, total, page, pageSize };
  }

  /** 兼容旧调用：返回全部作业数组（不分页） */
  async listAll(filters?: { status?: AssignmentStatus }): Promise<Assignment[]> {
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

    // 所有教师均可删除任意作业（便于教学协作管理），
    // 学生或其他角色删除已在上方 role 检查拦截。
    await repositories.assignments.delete(id);
  }
}

export const assignmentService = new AssignmentService();
