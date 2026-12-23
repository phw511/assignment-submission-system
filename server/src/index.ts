/**
 * 服务器启动入口
 * 开发时由 tsx watch 加载，启动 Fastify 服务器
 *
 * 数据持久化：统一 Repository 默认通过 SQLite（server/data/assignment.db）落盘，
 * 可通过 DB_DRIVER=json 切换为 JSON 文件实现；tsx watch 重启时数据自动恢复。
 */
import { start } from './server.js';

start();
