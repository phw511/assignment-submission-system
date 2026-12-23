/**
 * 服务器启动入口
 * 开发时由 tsx watch 加载，启动 Fastify 服务器
 *
 * 数据持久化：Repository 层通过 JSON 文件落盘到 server/data/，
 * tsx watch 重启进程时数据自动从文件恢复。
 */
import { start } from './server.js';

start();
