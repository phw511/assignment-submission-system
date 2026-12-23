/**
 * 统一错误类 - 用于 Service 层抛出业务错误
 * Route 层捕获后转换为统一 Error Response
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const Errors = {
  unauthorized: (message = '请先登录') =>
    new AppError(401, 'UNAUTHORIZED', message),

  forbidden: (message = '无权执行此操作') =>
    new AppError(403, 'FORBIDDEN', message),

  notFound: (message = '资源不存在') =>
    new AppError(404, 'NOT_FOUND', message),

  conflict: (message: string) =>
    new AppError(409, 'CONFLICT', message),

  validation: (message: string, details?: unknown[]) =>
    new AppError(400, 'VALIDATION_ERROR', message, details),

  internal: (message = '服务器内部错误') =>
    new AppError(500, 'INTERNAL_ERROR', message),
};
