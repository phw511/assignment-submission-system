/**
 * 共享类型定义 - API Contract
 * 前后端共同引用，确保类型一致
 */

// ===== 用户角色 =====
export type UserRole = 'student' | 'teacher';

// ===== 用户 =====
export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  created_at: string;
}

export interface UserWithToken extends User {
  token: string;
}

// ===== 作业 =====
export type AssignmentStatus = 'draft' | 'active' | 'closed';

export interface Assignment {
  id: number;
  title: string;
  description: string;
  deadline: string; // ISO 8601
  teacher_id: number;
  teacher_name?: string;
  status: AssignmentStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateAssignmentDto {
  title: string;
  description: string;
  deadline: string;
}

export interface UpdateAssignmentDto {
  title?: string;
  description?: string;
  deadline?: string;
  status?: AssignmentStatus;
}

// ===== 提交 =====
export type SubmissionStatus = 'pending' | 'graded';

export interface Submission {
  id: number;
  assignment_id: number;
  student_id: number;
  student_name?: string;
  content: string;
  status: SubmissionStatus;
  grade?: number | null;
  feedback?: string | null;
  submitted_at: string;
  graded_at?: string | null;
}

export interface CreateSubmissionDto {
  content: string;
}

export interface GradeSubmissionDto {
  grade: number;
  feedback?: string;
}

// ===== 登录 =====
export interface LoginDto {
  username: string;
  password: string;
}

// ===== 注册 =====
export interface RegisterDto {
  username: string;
  name: string;
  password: string;
  role: UserRole;
  /** 教师注册需提供邀请码（学生注册可省略） */
  invite_code?: string;
}

// ===== 统一错误模型 =====
export interface ApiError {
  error: string;
  message: string;
  details?: unknown[];
}

// ===== 作业列表查询参数（分页 / 排序 / 关键词） =====
export type AssignmentSort = 'created_desc' | 'created_asc' | 'deadline_asc' | 'deadline_desc';

export interface AssignmentQuery {
  status?: AssignmentStatus;
  keyword?: string;
  sort?: AssignmentSort;
  page?: number;
  pageSize?: number;
}

// ===== 数据概览（仪表盘统计） =====
export interface DashboardStats {
  role: UserRole;
  assignments: {
    total: number;
    active: number;
    closed: number;
    draft: number;
    /** 进行中且 7 天内截止的作业数 */
    dueSoon: number;
  };
  submissions: {
    total: number;
    pending: number;
    graded: number;
    /** 已批改提交的平均分；没有已批改记录时为 null */
    averageGrade: number | null;
  };
  /** 仅学生视角返回：与当前学生有关的提交与待办统计 */
  mine?: {
    submitted: number;
    pending: number;
    graded: number;
    averageGrade: number | null;
    /** 尚未提交的作业数 */
    todo: number;
  };
}

// ===== 通用响应 =====
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}
