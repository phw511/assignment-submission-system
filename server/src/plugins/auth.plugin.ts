import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Errors } from '../utils/errors.js';
import type { AuthUser } from '../types.js';

/**
 * 认证中间件函数
 * 在需要认证的路由上通过 preHandler: [authenticate] 使用
 * 验证 Bearer Token 并将解析后的用户信息挂载到 req.user
 */
export async function authenticate(req: FastifyRequest, _reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw Errors.unauthorized('缺少认证令牌');
  }

  const token = authHeader.slice(7);
  try {
    const payload = req.server.jwt.verify(token) as AuthUser;
    // req.user 类型由 @fastify/jwt 声明为 string | object | Buffer，需用 as 断言赋值
    (req as { user: AuthUser }).user = payload;
  } catch {
    throw Errors.unauthorized('认证令牌无效或已过期');
  }
}

/**
 * 认证插件 - 仅用于类型声明扩展
 * 实际认证通过 authenticate preHandler 在路由级使用
 */
export async function authPlugin(_app: FastifyInstance) {
  // 认证逻辑已移至 authenticate 函数，路由级显式使用
}

/**
 * 路由级配置：标记需要认证
 * 用法: { preHandler: [authenticate], config: { requireAuth: true } }
 */
declare module 'fastify' {
  interface RouteOptions {
    config?: {
      requireAuth?: boolean;
      roles?: ('student' | 'teacher')[];
    };
  }
}
