import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Fastify inject 测试 - 不启动真实服务器即可测试路由
 * 满足课程要求：至少 1 个成功场景 + 2 个失败场景
 *
 * 数据隔离：DB_FILE 指向临时库、DATA_DIR 指向空临时目录（不从 server/data/*.json 迁移），
 * 每个用例文件各自一本临时库，并行执行不争抢 SQLite 文件，也不污染开发库。
 */
const tempDir = mkdtempSync(join(tmpdir(), 'assignment-test-'));
process.env.DB_FILE = join(tempDir, 'test.db');
process.env.DATA_DIR = join(tempDir, 'json-data');
delete process.env.DB_DRIVER;

const { buildApp } = await import('../src/server.js');
const { repositories } = await import('../src/repositories/index.js');

describe('Assignment API - inject 测试', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  it('setup', async () => {
    app = await buildApp();
  });

  // ===== 成功场景 =====
  it('✅ POST /api/assignments 创建作业成功（教师登录后）', async () => {
    // 1. 教师登录获取 token
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'teacher', password: '123456' },
    });
    assert.equal(loginRes.statusCode, 200);
    const { token } = JSON.parse(loginRes.body);

    // 2. 创建作业
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/assignments',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        title: 'Web 大作业',
        description: '完成一个作业提交系统',
        deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      },
    });
    assert.equal(createRes.statusCode, 201);
    const assignment = JSON.parse(createRes.body);
    assert.equal(assignment.title, 'Web 大作业');
    assert.equal(assignment.status, 'active');
  });

  // ===== 失败场景 1 =====
  it('❌ POST /api/assignments 未登录创建作业返回 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments',
      payload: {
        title: '测试作业',
        description: '描述',
        deadline: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(res.statusCode, 401);
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'UNAUTHORIZED');
  });

  // ===== 失败场景 2 =====
  it('❌ POST /api/assignments 学生创建作业返回 403', async () => {
    // 学生登录
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'student', password: '123456' },
    });
    const { token } = JSON.parse(loginRes.body);

    // 学生尝试创建作业
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        title: '测试',
        description: '描述',
        deadline: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(res.statusCode, 403);
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'FORBIDDEN');
  });

  // ===== 失败场景 3：Query Schema 拦截非法 status =====
  it('❌ GET /api/assignments 非法 status 查询参数返回 400', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'teacher', password: '123456' },
    });
    const { token } = JSON.parse(loginRes.body);

    const res = await app.inject({
      method: 'GET',
      url: '/api/assignments?status=INVALID_STATUS',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 400);
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'VALIDATION_ERROR');
  });

  // ===== 成功场景 2：Query Schema 放行合法 status，返回统一分页结构 =====
  it('✅ GET /api/assignments 合法 status 查询返回 200 + 分页结构', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'teacher', password: '123456' },
    });
    const { token } = JSON.parse(loginRes.body);

    const res = await app.inject({
      method: 'GET',
      url: '/api/assignments?status=active',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.ok(Array.isArray(body.data));
    assert.equal(typeof body.total, 'number');
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 10);
    assert.ok(body.data.length <= 10);
    assert.ok(body.data.every((item: { status: string }) => item.status === 'active'));
  });

  // ===== 分页 / 排序 / 关键词（列表增强） =====
  async function teacherToken(): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'teacher', password: '123456' },
    });
    return JSON.parse(res.body).token;
  }

  it('✅ GET /api/assignments 分页：page/pageSize 生效且 total 不变', async () => {
    const token = await teacherToken();
    const headers = { authorization: `Bearer ${token}` };
    const first = JSON.parse((await app.inject({ method: 'GET', url: '/api/assignments?pageSize=5&page=1', headers })).body);
    const second = JSON.parse((await app.inject({ method: 'GET', url: '/api/assignments?pageSize=5&page=2', headers })).body);
    assert.equal(first.page, 1);
    assert.equal(first.pageSize, 5);
    assert.equal(second.page, 2);
    assert.equal(first.total, second.total);
    assert.ok(first.data.length <= 5 && second.data.length <= 5);
    const firstIds = new Set(first.data.map((a: { id: number }) => a.id));
    assert.ok(second.data.every((a: { id: number }) => !firstIds.has(a.id)), '第 2 页不应与第 1 页重复');
  });

  it('✅ GET /api/assignments 排序：deadline_asc 按截止时间升序', async () => {
    const token = await teacherToken();
    const res = await app.inject({
      method: 'GET',
      url: '/api/assignments?sort=deadline_asc&pageSize=50',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    const deadlines: string[] = JSON.parse(res.body).data.map((a: { deadline: string }) => a.deadline);
    const sorted = [...deadlines].sort();
    assert.deepEqual(deadlines, sorted);
  });

  it('✅ GET /api/assignments 关键词：只返回标题或描述命中的作业', async () => {
    const token = await teacherToken();
    const headers = { authorization: `Bearer ${token}` };
    const any = JSON.parse((await app.inject({ method: 'GET', url: '/api/assignments?pageSize=1', headers })).body);
    const sample = any.data[0] ?? { title: '作业' };
    const keyword = String(sample.title).slice(0, 2);

    const res = await app.inject({
      method: 'GET',
      url: `/api/assignments?keyword=${encodeURIComponent(keyword)}&pageSize=50`,
      headers,
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.ok(body.total >= 1);
    assert.ok(body.data.every((a: { title: string; description: string }) =>
      a.title.toLowerCase().includes(keyword.toLowerCase()) ||
      a.description.toLowerCase().includes(keyword.toLowerCase())));

    const none = JSON.parse((await app.inject({
      method: 'GET',
      url: '/api/assignments?keyword=zzz-not-exist-zzz',
      headers,
    })).body);
    assert.equal(none.total, 0);
    assert.deepEqual(none.data, []);
  });

  it('❌ GET /api/assignments page=0 或非法 sort 返回 400', async () => {
    const token = await teacherToken();
    const headers = { authorization: `Bearer ${token}` };
    const badPage = await app.inject({ method: 'GET', url: '/api/assignments?page=0', headers });
    assert.equal(badPage.statusCode, 400);
    assert.equal(JSON.parse(badPage.body).error, 'VALIDATION_ERROR');

    const badSort = await app.inject({ method: 'GET', url: '/api/assignments?sort=title_desc', headers });
    assert.equal(badSort.statusCode, 400);
    assert.equal(JSON.parse(badSort.body).error, 'VALIDATION_ERROR');
  });

  it('teardown', async () => {
    await app.close();
    repositories.close();
    rmSync(tempDir, { recursive: true, force: true });
  });
});
