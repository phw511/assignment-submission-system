import type { FastifyInstance } from 'fastify';
import type { LoginDto, UserWithToken } from '@assignment-app/shared';
import { userRepository } from '../repositories/user.repository.js';
import { Errors } from '../utils/errors.js';
import type { AuthUser } from '../types.js';

export class AuthService {
  constructor(private app: FastifyInstance) {}

  async login(dto: LoginDto): Promise<UserWithToken> {
    const user = await userRepository.findByUsername(dto.username);
    if (!user) {
      throw Errors.unauthorized('用户名或密码错误');
    }

    const valid = await userRepository.verifyPassword(user, dto.password);
    if (!valid) {
      throw Errors.unauthorized('用户名或密码错误');
    }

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
