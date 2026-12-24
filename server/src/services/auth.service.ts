import type { FastifyInstance } from 'fastify';
import type { LoginDto, RegisterDto, UserWithToken } from '@assignment-app/shared';
import { repositories } from '../repositories/index.js';
import { Errors } from '../utils/errors.js';
import type { AuthUser } from '../types.js';

export class AuthService {
  constructor(private app: FastifyInstance) {}

  async login(dto: LoginDto): Promise<UserWithToken> {
    const user = await repositories.users.findByUsername(dto.username);
    if (!user) {
      throw Errors.unauthorized('用户名或密码错误');
    }

    const valid = await repositories.users.verifyPassword(user, dto.password);
    if (!valid) {
      throw Errors.unauthorized('用户名或密码错误');
    }

    return this.toUserWithToken(user);
  }

  /**
   * 用户注册（开放注册）
   * - 学生：直接注册
   * - 教师：需提供正确的邀请码（TEACHER_INVITE_CODE 环境变量，默认 TEACHER-2026）
   */
  async register(dto: RegisterDto): Promise<UserWithToken> {
    // 用户名唯一性校验
    const existing = await repositories.users.findByUsername(dto.username);
    if (existing) {
      throw Errors.conflict('用户名已被占用');
    }

    // 教师角色需邀请码认证，防止任意用户获取教师权限
    if (dto.role === 'teacher') {
      const expectedCode = process.env.TEACHER_INVITE_CODE ?? 'TEACHER-2026';
      if (!dto.invite_code || dto.invite_code !== expectedCode) {
        throw Errors.forbidden('教师注册需要正确的邀请码');
      }
    }

    // 密码哈希存储（bcrypt）
    const bcrypt = (await import('bcryptjs')).default;
    const password_hash = await bcrypt.hash(dto.password, 10);

    const user = await repositories.users.create({
      username: dto.username,
      name: dto.name,
      role: dto.role,
      password_hash,
    });

    return this.toUserWithToken(user);
  }

  /** 统一：用户记录 + JWT → UserWithToken */
  private async toUserWithToken(user: {
    id: number;
    username: string;
    name: string;
    role: AuthUser['role'];
    created_at: string;
  }): Promise<UserWithToken> {
    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      role: user.role,
    };
    const token = this.app.jwt.sign(authUser);
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      created_at: user.created_at,
      token,
    };
  }
}
