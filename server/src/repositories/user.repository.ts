import type { User } from '@assignment-app/shared';
import { loadState, saveState } from '../utils/storage.util.js';

/**
 * 用户仓储 - JSON 文件持久化（开发期）
 * 数据落盘到 server/data/users.json，进程重启时自动恢复。
 * 后续替换为 SQLite/PostgreSQL 适配器（实践 8）。
 */
class UserRepository {
  private users: Map<number, User & { password_hash: string }> = new Map();
  private nextId = 1;
  private readonly FILE = 'users.json';

  /** 初始化完成 Promise，外部可 await 确保数据就绪 */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    // 尝试从文件恢复
    const state = loadState<User & { password_hash: string }>(this.FILE);
    if (state && state.records.length > 0) {
      state.records.forEach((r) => this.users.set(r.id, r));
      this.nextId = state.nextId;
      return;
    }
    // 首次启动，seed 测试账号
    await this.seed();
  }

  private async seed(): Promise<void> {
    const bcrypt = (await import('bcryptjs')).default;
    const hash = await bcrypt.hash('123456', 10);

    this.createInternal({
      username: 'teacher',
      name: '张老师',
      role: 'teacher',
      password_hash: hash,
    });

    this.createInternal({
      username: 'student',
      name: '李同学',
      role: 'student',
      password_hash: hash,
    });

    this.persist();
  }

  /** 落盘当前状态 */
  private persist(): void {
    saveState(this.FILE, {
      records: Array.from(this.users.values()),
      nextId: this.nextId,
    });
  }

  /** 内部创建（seed 用，不暴露） */
  private createInternal(data: Omit<User & { password_hash: string }, 'id' | 'created_at'>): void {
    const id = this.nextId++;
    const user: User & { password_hash: string } = {
      id,
      username: data.username,
      name: data.name,
      role: data.role,
      password_hash: data.password_hash,
      created_at: new Date().toISOString(),
    };
    this.users.set(id, user);
  }

  async create(data: Omit<User & { password_hash: string }, 'id' | 'created_at'>): Promise<User> {
    const id = this.nextId++;
    const user: User & { password_hash: string } = {
      id,
      username: data.username,
      name: data.name,
      role: data.role,
      password_hash: data.password_hash,
      created_at: new Date().toISOString(),
    };
    this.users.set(id, user);
    this.persist();
    return this.toSafeUser(user);
  }

  async findByUsername(username: string): Promise<(User & { password_hash: string }) | null> {
    for (const user of this.users.values()) {
      if (user.username === username) {
        return user;
      }
    }
    return null;
  }

  async findById(id: number): Promise<User | null> {
    const user = this.users.get(id);
    return user ? this.toSafeUser(user) : null;
  }

  async verifyPassword(user: User & { password_hash: string }, password: string): Promise<boolean> {
    const bcrypt = (await import('bcryptjs')).default;
    return bcrypt.compare(password, user.password_hash);
  }

  private toSafeUser(user: User & { password_hash: string }): User {
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      created_at: user.created_at,
    };
  }
}

export const userRepository = new UserRepository();
