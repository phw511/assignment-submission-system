import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/server.js';

/**
 * Fastify inject 测试 - 不启动真实服务器即可测试路由
 * 满足课程要求：至少 1 个成功场景 + 2 个失败场景
 */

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

  it('teardown', async () => {
    await app.close();
  });
});
