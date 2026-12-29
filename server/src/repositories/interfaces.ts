import type {
  Assignment,
  AssignmentSort,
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

/** 作业分页查询条件（仓储层只负责 limit/offset，页码换算由 Service 完成） */
export interface AssignmentPageQuery {
  status?: AssignmentStatus;
  teacher_id?: number;
  /** 标题或描述包含该关键词（仓储内部做转义与不区分大小写处理） */
  keyword?: string;
  sort?: AssignmentSort;
  limit: number;
  offset: number;
}

/** 作业状态统计 */
export interface AssignmentCounts {
  total: number;
  active: number;
  closed: number;
  draft: number;
  /** 进行中且 deadline ∈ [now, soonBefore] 的作业数 */
  dueSoon: number;
}

/** 提交统计（教师视角 / 全量） */
export interface SubmissionCounts {
  total: number;
  pending: number;
  graded: number;
  averageGrade: number | null;
}

/** 单个学生的提交统计（学生视角） */
export interface StudentSubmissionCounts {
  /** 已提交过的作业数（按 assignment 去重） */
  submitted: number;
  pending: number;
  graded: number;
  averageGrade: number | null;
}

export interface IAssignmentRepository {
  create(data: CreateAssignmentDto & { teacher_id: number }): Promise<Assignment>;
  findAll(filters?: {
    status?: AssignmentStatus;
    teacher_id?: number;
  }): Promise<Assignment[]>;
  /** 分页 + 关键词 + 排序查询，返回当前页数据与满足条件的总条数 */
  findPage(query: AssignmentPageQuery): Promise<{ items: Assignment[]; total: number }>;
  /** 作业数量统计：按状态计数 + 7 天内截止数量 */
  countAssignments(nowIso: string, soonBeforeIso: string): Promise<AssignmentCounts>;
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
  stats(): Promise<SubmissionCounts>;
  statsByStudent(studentId: number): Promise<StudentSubmissionCounts>;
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
