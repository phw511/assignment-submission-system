import { HttpErrorResponse } from '@angular/common/http';
import type { ApiError } from '../models';

/**
 * 表单错误映射（第五章实践 6：处理 201 / 400 / 409）
 *
 * 后端使用统一 Error Model：{ error, message, details? }
 * 前端按 HTTP 状态码区分校验失败（400）与状态冲突（409），给出可操作的修复提示。
 */
export interface FormErrorInfo {
  status: number;
  code: string;
  message: string;
  hint: string;
}

export type FormContext = 'createAssignment' | 'submitAssignment' | 'deleteAssignment' | 'register';

export function mapFormError(err: unknown, context: FormContext): FormErrorInfo {
  const httpErr = err instanceof HttpErrorResponse ? err : null;
  const status = httpErr?.status ?? 0;
  const body = (httpErr?.error ?? {}) as Partial<ApiError>;
  const message = body.message ?? '请求失败，请稍后重试';

  if (status === 400) {
    return {
      status,
      code: body.error ?? 'VALIDATION_ERROR',
      message,
      hint: context === 'createAssignment'
        ? '请检查标题（1-100 字）、作业要求（1-2000 字）及截止时间（必须为未来时间）'
        : context === 'register'
          ? '请检查用户名（3-50 位）、姓名（1-50 字）与密码（6-100 位）是否符合要求'
          : '请检查提交内容（1-5000 字）后重试',
    };
  }

  if (status === 409) {
    return {
      status,
      code: body.error ?? 'CONFLICT',
      message,
      hint: context === 'createAssignment'
        ? '作业状态与当前请求冲突，请修改后重新发布'
        : context === 'register'
          ? '该用户名已被占用，请更换用户名后重新提交'
          : context === 'deleteAssignment'
            ? '作业状态已变化，请返回列表刷新后重试'
            : '该作业可能已提交或已截止，请返回详情页查看提交状态',
    };
  }

  if (status === 403 || status === 404) {
    return {
      status,
      code: body.error ?? (status === 403 ? 'FORBIDDEN' : 'NOT_FOUND'),
      message,
      hint: context === 'register'
        ? '教师注册需要有效邀请码，请向任课教师索取；学生注册可直接提交'
        : '该作业可能已被删除，请返回列表刷新',
    };
  }

  return {
    status,
    code: body.error ?? (status === 0 ? 'NETWORK_ERROR' : 'UNKNOWN_ERROR'),
    message: status === 0 ? '网络异常，无法连接服务器' : message,
    hint: '请稍后重试；若持续失败可在 DevTools Network 面板查看响应',
  };
}
