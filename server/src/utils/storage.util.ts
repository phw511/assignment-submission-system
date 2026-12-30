import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * JSON 文件持久化工具（开发期使用）
 *
 * 解决 tsx watch 重启后内存数据丢失的问题。
 * 数据落盘到 server/data/ 目录，进程重启时从文件恢复。
 *
 * 注意：
 * - 采用同步 I/O，开发环境小数据量下足够，且能保证数据即时落盘
 * - 生产环境应替换为 SQLite/PostgreSQL（实践 8）
 * - tsx watch 只监控源码依赖链，data/*.json 不会触发重启循环
 * - 目录可用 DATA_DIR 环境变量覆盖（测试 / CI 用临时目录隔离，避免污染开发数据）
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
// src/utils/ → src/ → server/
const DATA_DIR = process.env.DATA_DIR
  ? resolve(process.env.DATA_DIR)
  : join(__dirname, '../../data');

let dirReady = false;
function ensureDir(): void {
  if (dirReady) return;
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
  dirReady = true;
}

/** 持久化状态格式：记录数组 + 自增 ID 计数器 */
export interface PersistedState<T> {
  records: T[];
  nextId: number;
}

/** 从 JSON 文件加载状态，文件不存在或解析失败返回 null */
export function loadState<T>(filename: string): PersistedState<T> | null {
  ensureDir();
  const filepath = join(DATA_DIR, filename);
  if (!existsSync(filepath)) return null;
  try {
    const raw = readFileSync(filepath, 'utf-8');
    const parsed = JSON.parse(raw) as PersistedState<T>;
    if (!Array.isArray(parsed.records) || typeof parsed.nextId !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** 将状态同步写入 JSON 文件 */
export function saveState<T>(filename: string, state: PersistedState<T>): void {
  ensureDir();
  const filepath = join(DATA_DIR, filename);
  writeFileSync(filepath, JSON.stringify(state, null, 2), 'utf-8');
}

/** 删除数据文件（测试清理用） */
export function clearState(filename: string): void {
  ensureDir();
  const filepath = join(DATA_DIR, filename);
  if (existsSync(filepath)) {
    writeFileSync(filepath, '{"records":[],"nextId":1}', 'utf-8');
  }
}
