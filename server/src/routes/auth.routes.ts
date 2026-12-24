import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { AuthService } from '../services/auth.service.js';
import { loginSchema, registerSchema } from '../schemas/index.js';
import type { LoginDto, RegisterDto } from '@assignment-app/shared';

export async function authRoutes(
  app: FastifyInstance,
  _opts: FastifyPluginOptions,
) {
  // POST /api/auth/login - 用户登录（无需认证）
  app.post('/login', {
    schema: loginSchema,
    config: { requireAuth: false },
  }, async (req, reply) => {
    const dto = req.body as LoginDto;
    const authService = new AuthService(app);
    const result = await authService.login(dto);
    return reply.status(200).send(result);
  });

  // POST /api/auth/register - 用户注册（无需认证）
  // 学生可直接注册；教师需在请求体提供正确的 invite_code
  app.post('/register', {
    schema: registerSchema,
    config: { requireAuth: false },
  }, async (req, reply) => {
    const dto = req.body as RegisterDto;
    const authService = new AuthService(app);
    const result = await authService.register(dto);
    return reply.status(201).send(result);
  });
}
