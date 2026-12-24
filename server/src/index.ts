/**
 * 服务器启动入口
 * 开发时由 tsx watch 加载，生产时由 node dist/index.js 启动
 *
 * 数据持久化：统一 Repository 默认通过 SQLite（server/data/assignment.db）落盘，
 * 可通过 DB_DRIVER=json 切换为 JSON 文件实现；重启时数据自动恢复。
 *
 * 环境变量：启动前读取 server/.env（存在时），随后再加载读取环境变量的模块，
 * 保证 DB_FILE / TEACHER_INVITE_CODE / PORT 等配置生效。
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
// 开发 src/index.ts → server/.env；构建 dist/index.js → server/.env
const envFile = join(__dirname, '../.env');

if (existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFile);
}

const { start } = await import('./server.js');
start();
