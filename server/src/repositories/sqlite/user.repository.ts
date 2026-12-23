import type { DatabaseSync } from 'node:sqlite';
import type { User } from '@assignment-app/shared';
import { mapUserRowToApi, type UserDbRow } from '../../mappers/api.model.js';
import type { IUserRepository, UserRow } from '../interfaces.js';

/** 用户仓储 - SQLite 实现（参数化查询 + Map to API Model） */
export class SqliteUserRepository implements IUserRepository {
  constructor(private readonly db: DatabaseSync) {}

  async create(data: Omit<UserRow, 'id' | 'created_at'>): Promise<User> {
    const createdAt = new Date().toISOString();
    const result = this.db.prepare(
      `INSERT INTO users (username, name, role, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(data.username, data.name, data.role, data.password_hash, createdAt);

    const id = Number(result.lastInsertRowid);
    return this.findById(id) as Promise<User>;
  }

  async findByUsername(username: string): Promise<UserRow | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE username = ?').get(username) as
      | UserDbRow
      | undefined;
    return row ? { ...mapUserRowToApi(row), password_hash: row.password_hash } : null;
  }

  async findById(id: number): Promise<User | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | UserDbRow
      | undefined;
    return row ? mapUserRowToApi(row) : null;
  }

  async verifyPassword(user: UserRow, password: string): Promise<boolean> {
    const bcrypt = (await import('bcryptjs')).default;
    return bcrypt.compare(password, user.password_hash);
  }
}
