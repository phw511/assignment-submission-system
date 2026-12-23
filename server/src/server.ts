import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { setupErrorHandler } from './plugins/error.plugin.js';
import { authRoutes } from './routes/auth.routes.js';
import { assignmentRoutes } from './routes/assignment.routes.js';
import { submissionRoutes } from './routes/submission.routes.js';
import { userRepository } from './repositories/user.repository.js';
import { assignmentRepository } from './repositories/assignment.repository.js';
import { submissionRepository } from './repositories/submission.repository.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4200';

export async function buildApp() {
  // 等待所有仓储初始化完成（从文件恢复或 seed）
  await Promise.all([
    userRepository.ready,
    assignmentRepository.ready,
    submissionRepository.ready,
  ]);

  const app = Fastify({
    logger: {
      level: 'info',
      transport: {
        target: 'pino-pretty',
        options: { translateTime: 'HH:MM:ss', singleLine: false },
      },
    },
  });

  // ===== 插件 =====
  await app.register(cors, {
    origin: CORS_ORIGIN,
    credentials: true,
  });

  await app.register(jwt, {
    secret: JWT_SECRET,
    sign: { expiresIn: '24h' },
  });

  // 错误处理器：直接在主作用域设置（不用 register，避免子作用域隔离）
  setupErrorHandler(app);

  // ===== 路由 =====
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(assignmentRoutes, { prefix: '/api' });
  await app.register(submissionRoutes, { prefix: '/api' });

  // 健康检查
  app.get('/health', async () => ({ status: 'ok' }));

  return app;
}

export async function start() {
  const app = await buildApp();
  try {
    await app.listen({ port: PORT, host: HOST });
    app.log.info(`Server running at http://localhost:${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}
