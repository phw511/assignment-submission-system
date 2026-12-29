import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { setupErrorHandler } from './plugins/error.plugin.js';
import { setupStaticFrontend, CLIENT_DIST } from './plugins/static.plugin.js';
import { authRoutes } from './routes/auth.routes.js';
import { assignmentRoutes } from './routes/assignment.routes.js';
import { submissionRoutes } from './routes/submission.routes.js';
import { dashboardRoutes } from './routes/dashboard.routes.js';
import { repositories } from './repositories/index.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4200';

export async function buildApp() {
  // 等待统一 Repository 初始化完成（SQLite 建表/迁移/seed 或 JSON 恢复）
  await repositories.ready;

  const app = Fastify({
    logger: {
      level: 'info',
      // 日志脱敏：认证头、密码与邀请码不进入日志（后端 Review · Security 维度）
      redact: {
        paths: [
          'req.headers.authorization',
          'req.body.password',
          'req.body.invite_code',
          '*.password',
          '*.token',
        ],
        censor: '[REDACTED]',
      },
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
  await app.register(dashboardRoutes, { prefix: '/api' });

  // 健康检查
  app.get('/health', async () => ({ status: 'ok' }));

  // 前端静态资源 + SPA 回退（仅在 client/dist 存在时启用；开发模式仍走 4200）
  const staticEnabled = await setupStaticFrontend(app);
  if (staticEnabled) {
    app.log.info(`静态前端已启用：${CLIENT_DIST}`);
  }

  return app;
}

export async function start() {
  const app = await buildApp();
  try {
    await app.listen({ port: PORT, host: HOST });
    app.log.info(`Server running at http://localhost:${PORT} (repository driver: ${repositories.driver})`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}
