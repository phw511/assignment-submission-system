import type {
  Assignment,
  AssignmentStatus,
  CreateAssignmentDto,
  CreateSubmissionDto,
  GradeSubmissionDto,
  Submission,
  UpdateAssignmentDto,
  User,
} from '@assignment-app/shared';

/**
 * 统一 Repository 契约（实践 8）
 *
 * 对应第六章 PPT 第 42 页：
 *   "Repository 接口隔离持久化细节，Service 无需知道数据库种类"
 *   "替换 InMemory / PostgreSQL / SQLite 实现，不应改变业务规则"
 *
 * Service 层只依赖这里的接口，不关心底层是 SQLite 还是 JSON 文件。
 * 所有返回值均为 API Model（经 mappers/api.model.ts 白名单映射），
 * 绝不直接返回数据库行。
 */

/** 用户数据库行（含敏感字段，仅仓储内部与认证校验使用） */
export interface UserRow extends User {
  password_hash: string;
}

export interface IUserRepository {
  create(data: Omit<UserRow, 'id' | 'created_at'>): Promise<User>;
  findByUsername(username: string): Promise<UserRow | null>;
  findById(id: number): Promise<User | null>;
  verifyPassword(user: UserRow, password: string): Promise<boolean>;
}

export interface IAssignmentRepository {
  create(data: CreateAssignmentDto & { teacher_id: number }): Promise<Assignment>;
  findAll(filters?: {
    status?: AssignmentStatus;
    teacher_id?: number;
  }): Promise<Assignment[]>;
  findById(id: number): Promise<Assignment | null>;
  update(id: number, data: UpdateAssignmentDto): Promise<Assignment | null>;
  delete(id: number): Promise<boolean>;
  exists(id: number): Promise<boolean>;
}

export interface ISubmissionRepository {
  create(data: CreateSubmissionDto & {
    assignment_id: number;
    student_id: number;
  }): Promise<Submission>;
  findByAssignment(assignmentId: number): Promise<Submission[]>;
  findByStudentAndAssignment(studentId: number, assignmentId: number): Promise<Submission | null>;
  findById(id: number): Promise<Submission | null>;
  grade(id: number, data: GradeSubmissionDto): Promise<Submission | null>;
  hasSubmitted(studentId: number, assignmentId: number): Promise<boolean>;
}

/** 统一仓储集合：服务层通过它访问数据，driver 由 DB_DRIVER 环境变量决定 */
export interface RepositorySet {
  readonly driver: 'sqlite' | 'json';
  readonly ready: Promise<void>;
  readonly users: IUserRepository;
  readonly assignments: IAssignmentRepository;
  readonly submissions: ISubmissionRepository;
  close(): void;
}
