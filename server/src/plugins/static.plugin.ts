import type { FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * 前端静态资源托管（生产模式单端口部署）
 *
 * 开发时前后端分端口运行（前端 4200 通过 proxy.conf.json 代理 /api 到 3000）；
 * 生产构建后 `client/dist/client/browser` 里是纯静态文件，由后端一并托管，
 * 只需访问一个地址（默认 http://localhost:3000）。
 *
 * 路径解析同时兼容两种运行方式：
 *   开发 src/plugins/  → 上三级 = 项目根
 *   构建 dist/plugins/ → 上三级 = 项目根
 */
export const CLIENT_DIST = process.env.CLIENT_DIST
  ? resolve(process.env.CLIENT_DIST)
  : join(__dirname, '../../../client/dist/client/browser');

/**
 * 注册静态资源与 SPA 回退。
 * @returns 是否成功启用（未构建前端时返回 false，API 仍可单独使用）
 */
export async function setupStaticFrontend(app: FastifyInstance): Promise<boolean> {
  const indexFile = join(CLIENT_DIST, 'index.html');
  if (!existsSync(indexFile)) {
    return false;
  }

  await app.register(fastifyStatic, {
    root: CLIENT_DIST,
    prefix: '/',
    // 关闭通配路由：避免把 /api/* 一起吞掉，未匹配的路径统一走 notFound 处理
    wildcard: false,
    setHeaders(reply, path) {
      // index.html 必须每次回源，否则重新部署后浏览器仍用旧入口引用旧 chunk
      if (path.endsWith('index.html')) {
        reply.header('Cache-Control', 'no-cache');
      }
    },
  });

  app.setNotFoundHandler((req, reply) => {
    const url = req.url.split('?')[0];

    // 接口路径保持 JSON 404，不要把 HTML 返回给前端请求
    if (url === '/health' || url.startsWith('/api/') || url === '/api') {
      return reply.status(404).send({
        error: 'NOT_FOUND',
        message: `接口不存在：${req.method} ${url}`,
      });
    }

    // SPA 深层路由（如刷新 /assignments/12）交回 index.html，由 Angular Router 接管
    return reply.type('text/html; charset=utf-8').sendFile('index.html');
  });

  return true;
}
