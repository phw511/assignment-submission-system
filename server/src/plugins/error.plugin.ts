import type { FastifyInstance } from 'fastify';
import { AppError } from '../utils/errors.js';

/**
 * 统一错误处理器
 * 必须直接在 app 主作用域调用（不能用 register，否则子作用域隔离导致路由无法命中）
 * Error Model: { error: string, message: string, details?: unknown[] }
 */
export function setupErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((err, req, reply) => {
    // AppError: 已知的业务错误
    if (err instanceof AppError) {
      const body: Record<string, unknown> = {
        error: err.code,
        message: err.message,
      };
      if (err.details) {
        body.details = err.details;
      }
      return reply.status(err.statusCode).send(body);
    }

    // Fastify Schema 验证错误 -> 400
    const fastifyErr = err as { validation?: unknown; message: string; code?: string; statusCode?: number };
    if (fastifyErr.validation) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: fastifyErr.message,
        details: fastifyErr.validation,
      });
    }

    // JWT 错误 -> 401
    if (fastifyErr.code === 'FST_JWT_AUTHORIZATION_ERROR' || fastifyErr.statusCode === 401) {
      return reply.status(401).send({
        error: 'UNAUTHORIZED',
        message: '认证令牌无效或已过期',
      });
    }

    // 其他未处理错误 -> 500（不泄露内部信息）
    req.log.error({ err }, 'Unhandled error');
    return reply.status(500).send({
      error: 'INTERNAL_ERROR',
      message: '服务器内部错误',
    });
  });
}

/**
 * 兼容旧接口（已弃用，请直接使用 setupErrorHandler）
 * 通过 register 注册会创建子作用域，error handler 无法覆盖路由
 */
export async function errorPlugin(app: FastifyInstance) {
  setupErrorHandler(app);
}
