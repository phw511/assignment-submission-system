import type { User, UserRole } from '@assignment-app/shared';

/**
 * 请求中附带的用户信息（由 authenticate preHandler 解析 JWT 后挂载到 req.user）
 * 注意：不通过 declare module 覆盖 FastifyRequest.user，因为 @fastify/jwt 已声明该属性。
 * 路由中使用 req.user as AuthUser 进行类型断言。
 */
export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
}

/**
 * 仓储层通用的实体接口
 */
export interface BaseEntity {
  id: number;
}

export type { User, UserRole };
