import type { User } from '@assignment-app/shared';
import { loadState, saveState } from '../../utils/storage.util.js';
import { mapUserRowToApi, type UserDbRow } from '../../mappers/api.model.js';
import type { IUserRepository, UserRow } from '../interfaces.js';

/**
 * 用户仓储 - JSON 文件实现（可切换后端，DB_DRIVER=json）
 * 作为课程统一 Repository 的可替换实现保留，默认驱动为 SQLite。
 */
export class JsonUserRepository implements IUserRepository {
  private users: Map<number, UserRow> = new Map();
  private nextId = 1;
  private readonly FILE = 'users.json';

  /** 初始化完成 Promise，外部可 await 确保数据就绪 */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    const state = loadState<UserRow>(this.FILE);
    if (state && state.records.length > 0) {
      state.records.forEach((r) => this.users.set(r.id, r));
      this.nextId = state.nextId;
      return;
    }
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

  private persist(): void {
    saveState(this.FILE, {
      records: Array.from(this.users.values()),
      nextId: this.nextId,
    });
  }

  private createInternal(data: Omit<UserRow, 'id' | 'created_at'>): UserRow {
    const id = this.nextId++;
    const user: UserRow = {
      id,
      username: data.username,
      name: data.name,
      role: data.role,
      password_hash: data.password_hash,
      created_at: new Date().toISOString(),
    };
    this.users.set(id, user);
    return user;
  }

  async create(data: Omit<UserRow, 'id' | 'created_at'>): Promise<User> {
    const user = this.createInternal(data);
    this.persist();
    return mapUserRowToApi(user);
  }

  async findByUsername(username: string): Promise<UserRow | null> {
    for (const user of this.users.values()) {
      if (user.username === username) {
        return { ...mapUserRowToApi(user), password_hash: user.password_hash };
      }
    }
    return null;
  }

  async findById(id: number): Promise<User | null> {
    const user = this.users.get(id);
    return user ? mapUserRowToApi(user) : null;
  }

  async verifyPassword(user: UserRow, password: string): Promise<boolean> {
    const bcrypt = (await import('bcryptjs')).default;
    return bcrypt.compare(password, user.password_hash);
  }
}
