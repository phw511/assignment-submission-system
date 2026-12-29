import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { dashboardService } from '../services/dashboard.service.js';
import { authenticate } from '../plugins/auth.plugin.js';
import type { AuthUser } from '../types.js';

export async function dashboardRoutes(
  app: FastifyInstance,
  _opts: FastifyPluginOptions,
) {
  // GET /api/dashboard/stats - 数据概览（需登录，按角色返回不同口径）
  app.get('/dashboard/stats', {
    preHandler: [authenticate],
  }, async (req) => {
    return dashboardService.getStats(req.user as AuthUser);
  });
}