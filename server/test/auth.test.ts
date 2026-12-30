import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * 注册接口 inject 测试
 *
 * 数据隔离：用 DB_FILE 指向临时库，避免污染开发库 server/data/assignment.db，
 * 也避免与 assignment.test.ts 并行执行时争抢同一个 SQLite 文件。
 * 由于仓储实例在模块加载时创建，必须在 import buildApp 之前设置环境变量，
 * 因此这里使用动态 import。
 */
const tempDir = mkdtempSync(join(tmpdir(), 'assignment-auth-test-'));
process.env.DB_FILE = join(tempDir, 'test.db');
process.env.DATA_DIR = join(tempDir, 'json-data');
delete process.env.DB_DRIVER;
process.env.TEACHER_INVITE_CODE = 'INVITE-TEST';

const { buildApp } = await import('../src/server.js');
const { repositories } = await import('../src/repositories/index.js');

const RUN = Date.now();

describe('Auth 注册 API - inject 测试', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  it('setup', async () => {
    app = await buildApp();
  });

  // ===== 成功场景 1：学生注册 =====
  it('✅ POST /api/auth/register 学生注册成功返回 201 + token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        username: `stu_${RUN}`,
        name: '新同学',
        password: '123456',
        role: 'student',
      },
    });

    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.username, `stu_${RUN}`);
    assert.equal(body.role, 'student');
    assert.ok(typeof body.token === 'string' && body.token.length > 0);
    // 安全边界：任何响应都不应回传密码哈希
    assert.equal(body.password_hash, undefined);
    assert.equal(body.password, undefined);
  });

  // 注册后应能直接用新账号登录（证明密码以哈希形式落库）
  it('✅ 新注册账号可直接登录', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: `stu_${RUN}`, password: '123456' },
    });

    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.role, 'student');
  });

  // ===== 成功场景 2：教师凭邀请码注册 =====
  it('✅ POST /api/auth/register 教师凭正确邀请码注册成功', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        username: `tea_${RUN}`,
        name: '新老师',
        password: '123456',
        role: 'teacher',
        invite_code: 'INVITE-TEST',
      },
    });

    assert.equal(res.statusCode, 201);
    assert.equal(JSON.parse(res.body).role, 'teacher');
  });

  // ===== 失败场景 1：用户名重复 → 409 =====
  it('❌ 重复用户名注册返回 409 CONFLICT', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        username: `stu_${RUN}`,
        name: '重复同学',
        password: '123456',
        role: 'student',
      },
    });

    assert.equal(res.statusCode, 409);
    assert.equal(JSON.parse(res.body).error, 'CONFLICT');
  });

  // ===== 失败场景 2：教师邀请码错误 → 403 =====
  it('❌ 教师邀请码错误返回 403 FORBIDDEN', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        username: `tea_bad_${RUN}`,
        name: '越权老师',
        password: '123456',
        role: 'teacher',
        invite_code: 'WRONG-CODE',
      },
    });

    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, 'FORBIDDEN');
  });

  // ===== 失败场景 3：参数非法 → 400 =====
  it('❌ 密码过短返回 400 VALIDATION_ERROR', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        username: `stu_short_${RUN}`,
        name: '短密码',
        password: '123',
        role: 'student',
      },
    });

    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'VALIDATION_ERROR');
  });

  it('teardown', async () => {
    await app.close();
    // 仓储连接是模块级单例，必须显式关闭，Windows 上句柄未释放会导致临时库删不掉
    repositories.close();
    rmSync(tempDir, { recursive: true, force: true });
  });
});
