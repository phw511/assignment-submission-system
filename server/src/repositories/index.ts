import { openDatabase } from './database.js';
import { JsonUserRepository } from './json/user.repository.js';
import { JsonAssignmentRepository } from './json/assignment.repository.js';
import { JsonSubmissionRepository } from './json/submission.repository.js';
import { SqliteUserRepository } from './sqlite/user.repository.js';
import { SqliteAssignmentRepository } from './sqlite/assignment.repository.js';
import { SqliteSubmissionRepository } from './sqlite/submission.repository.js';
import type { RepositorySet } from './interfaces.js';

/**
 * 统一 Repository 工厂
 *
 * 通过环境变量 DB_DRIVER 切换持久化实现，Service 层与 API Contract 完全不变：
 *   DB_DRIVER=sqlite（默认）→ server/data/assignment.db（node:sqlite）
 *   DB_DRIVER=json          → server/data/*.json（开发期旧实现）
 *
 * 验证"替换 InMemory / PostgreSQL / SQLite 实现，不应改变业务规则"：
 * 两种驱动共用同一组接口契约与 API Model 映射器。
 */
export type DbDriver = 'sqlite' | 'json';

export function createRepositories(driver: DbDriver = resolveDriver()): RepositorySet {
  if (driver === 'json') {
    const users = new JsonUserRepository();
    const assignments = new JsonAssignmentRepository();
    const submissions = new JsonSubmissionRepository();
    return {
      driver: 'json',
      ready: Promise.all([users.ready, assignments.ready, submissions.ready]).then(() => undefined),
      users,
      assignments,
      submissions,
      close: () => undefined,
    };
  }

  const { db, ready } = openDatabase();
  return {
    driver: 'sqlite',
    ready,
    users: new SqliteUserRepository(db),
    assignments: new SqliteAssignmentRepository(db),
    submissions: new SqliteSubmissionRepository(db),
    close: () => db.close(),
  };
}

function resolveDriver(): DbDriver {
  return process.env.DB_DRIVER === 'json' ? 'json' : 'sqlite';
}

/** 应用启动时使用的统一仓储实例 */
export const repositories = createRepositories();

export type {
  IUserRepository,
  IAssignmentRepository,
  ISubmissionRepository,
  RepositorySet,
  UserRow,
} from './interfaces.js';
