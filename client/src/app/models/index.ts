// 前端模型定义 - 与 shared/types.ts 保持一致
// 直接从 shared 引用，这里再导出一次方便 IDE 自动补全

export type UserRole = 'student' | 'teacher';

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

export type AssignmentStatus = 'draft' | 'active' | 'closed';

export interface Assignment {
  id: number;
  title: string;
  description: string;
  deadline: string;
  teacher_id: number;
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

export type SubmissionStatus = 'pending' | 'graded';

export interface Submission {
  id: number;
  assignment_id: number;
  student_id: number;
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

export interface LoginDto {
  username: string;
  password: string;
}

export interface RegisterDto {
  username: string;
  name: string;
  password: string;
  role: UserRole;
  invite_code?: string;
}

export interface ApiError {
  error: string;
  message: string;
  details?: unknown[];
}

export type AssignmentSort = 'created_desc' | 'created_asc' | 'deadline_asc' | 'deadline_desc';

export interface AssignmentQuery {
  status?: AssignmentStatus;
  keyword?: string;
  sort?: AssignmentSort;
  page?: number;
  pageSize?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DashboardStats {
  role: UserRole;
  assignments: {
    total: number;
    active: number;
    closed: number;
    draft: number;
    dueSoon: number;
  };
  submissions: {
    total: number;
    pending: number;
    graded: number;
    averageGrade: number | null;
  };
  mine?: {
    submitted: number;
    pending: number;
    graded: number;
    averageGrade: number | null;
    todo: number;
  };
}
