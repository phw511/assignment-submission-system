import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { AuthService } from '../services/auth.service.js';
import { loginSchema } from '../schemas/index.js';
import type { LoginDto } from '@assignment-app/shared';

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
}
