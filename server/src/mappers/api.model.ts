import type {
  Assignment,
  AssignmentStatus,
  Submission,
  SubmissionStatus,
  User,
  UserRole,
} from '@assignment-app/shared';

/**
 * Map to API Model（实践 8 第 05 项）
 *
 * 对应第六章 PPT 第 63 页：
 *   "Map to API Model，不直接返回数据库行"
 *   "前端与后端均有数据检查，后端不直接返回数据库行"
 *
 * 数据库行可能包含内部列（password_hash、外键、时间戳等）。
 * 这里用显式字段白名单构造 API Model，并对枚举字段做校验，
 * 任何新增数据库列都不会意外泄漏到响应中。
 */

export interface UserDbRow {
  id: number;
  username: string;
  name: string;
  role: string;
  password_hash: string;
  created_at: string;
}

export interface AssignmentDbRow {
  id: number;
  title: string;
  description: string;
  deadline: string;
  teacher_id: number;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface SubmissionDbRow {
  id: number;
  assignment_id: number;
  student_id: number;
  content: string;
  status: string;
  grade: number | null;
  feedback: string | null;
  submitted_at: string;
  graded_at: string | null;
}

const USER_ROLES: readonly string[] = ['student', 'teacher'];
const ASSIGNMENT_STATUSES: readonly string[] = ['draft', 'active', 'closed'];
const SUBMISSION_STATUSES: readonly string[] = ['pending', 'graded'];

function assertEnum(value: string, allowed: readonly string[], field: string): void {
  if (!allowed.includes(value)) {
    throw new TypeError(`Invalid ${field} in database row: ${value}`);
  }
}

/** 用户数据库行 → 公开 API Model（剔除 password_hash） */
export function mapUserRowToApi(row: UserDbRow): User {
  assertEnum(row.role, USER_ROLES, 'role');
  return {
    id: Number(row.id),
    username: String(row.username),
    name: String(row.name),
    role: row.role as UserRole,
    created_at: String(row.created_at),
  };
}

/** 作业数据库行 → API Model */
export function mapAssignmentRowToApi(row: AssignmentDbRow): Assignment {
  assertEnum(row.status, ASSIGNMENT_STATUSES, 'status');
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description),
    deadline: String(row.deadline),
    teacher_id: Number(row.teacher_id),
    status: row.status as AssignmentStatus,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

/** 提交数据库行 → API Model */
export function mapSubmissionRowToApi(row: SubmissionDbRow): Submission {
  assertEnum(row.status, SUBMISSION_STATUSES, 'status');
  return {
    id: Number(row.id),
    assignment_id: Number(row.assignment_id),
    student_id: Number(row.student_id),
    content: String(row.content),
    status: row.status as SubmissionStatus,
    grade: row.grade === null || row.grade === undefined ? null : Number(row.grade),
    feedback: row.feedback ?? null,
    submitted_at: String(row.submitted_at),
    graded_at: row.graded_at ?? null,
  };
}
