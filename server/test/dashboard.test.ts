import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * 数据概览接口（GET /api/dashboard/stats）inject 测试
 * 覆盖：教师视角、学生视角、未登录 401
 *
 * 数据隔离：同 assignment.test.ts，使用独立临时库与空 DATA_DIR。
 */
const tempDir = mkdtempSync(join(tmpdir(), 'dashboard-test-'));
process.env.DB_FILE = join(tempDir, 'test.db');
process.env.DATA_DIR = join(tempDir, 'json-data');
delete process.env.DB_DRIVER;

const { buildApp } = await import('../src/server.js');
const { repositories } = await import('../src/repositories/index.js');
describe('Dashboard API - inject 测试', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  async function login(username: string): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username, password: '123456' },
    });
    return JSON.parse(res.body).token;
  }

  it('setup', async () => {
    app = await buildApp();
  });

  it('✅ GET /api/dashboard/stats 教师视角返回作业与提交统计', async () => {
    const token = await login('teacher');
    const res = await app.inject({
      method: 'GET',
      url: '/api/dashboard/stats',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.role, 'teacher');
    assert.equal(typeof body.assignments.total, 'number');
    assert.ok(body.assignments.total >= body.assignments.active + body.assignments.closed);
    assert.equal(typeof body.assignments.dueSoon, 'number');
    assert.equal(body.submissions.total, body.submissions.pending + body.submissions.graded);
    assert.ok(body.submissions.averageGrade === null || typeof body.submissions.averageGrade === 'number');
    assert.equal(body.mine, undefined, '教师视角不返回 mine');
  });

  it('✅ GET /api/dashboard/stats 学生视角额外返回本人统计', async () => {
    const token = await login('student');
    const res = await app.inject({
      method: 'GET',
      url: '/api/dashboard/stats',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.role, 'student');
    assert.ok(body.mine, '学生视角必须返回 mine');
    assert.equal(body.mine.submitted + body.mine.todo, body.assignments.total);
    assert.equal(typeof body.mine.pending, 'number');
    assert.equal(typeof body.mine.graded, 'number');
  });

  it('❌ GET /api/dashboard/stats 未登录返回 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/dashboard/stats' });
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.body).error, 'UNAUTHORIZED');
  });

  it('teardown', async () => {
    await app.close();
    repositories.close();
    rmSync(tempDir, { recursive: true, force: true });
  });
});