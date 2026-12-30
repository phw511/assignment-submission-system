import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * 提交 / 评分接口 inject 测试
 *
 * 数据隔离：DB_FILE 指向临时库、DATA_DIR 指向空临时目录（避免 SQLite 首次启动时
 * 从开发目录的 server/data/*.json 迁移旧数据），因此种子账号 teacher / student 由
 * 建库逻辑重新生成。
 * 仓储实例在模块加载时创建，必须在 import buildApp 之前设置环境变量，故用动态 import。
 */
const tempDir = mkdtempSync(join(tmpdir(), 'assignment-submission-test-'));
process.env.DB_FILE = join(tempDir, 'test.db');
process.env.DATA_DIR = join(tempDir, 'json-data');
delete process.env.DB_DRIVER;
process.env.TEACHER_INVITE_CODE = 'INVITE-TEST';

const { buildApp } = await import('../src/server.js');
const { repositories } = await import('../src/repositories/index.js');

const RUN = Date.now();
const DAY = 24 * 60 * 60 * 1000;

describe('Submission 提交与评分 API - inject 测试', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let teacherToken = '';
  let studentToken = '';
  let otherStudentToken = '';
  let assignmentId = 0;
  let expiredAssignmentId = 0;
  let submissionId = 0;

  async function login(username: string): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username, password: '123456' },
    });
    assert.equal(res.statusCode, 200, `登录失败：${username}`);
    return JSON.parse(res.body).token;
  }

  async function createAssignment(title: string): Promise<number> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments',
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: {
        title,
        description: '提交测试用作业',
        deadline: new Date(Date.now() + 7 * DAY).toISOString(),
      },
    });
    assert.equal(res.statusCode, 201);
    return JSON.parse(res.body).id;
  }

  it('setup', async () => {
    app = await buildApp();
    teacherToken = await login('teacher');
    studentToken = await login('student');
    assignmentId = await createAssignment(`提交测试作业_${RUN}`);
    expiredAssignmentId = await createAssignment(`已截止作业_${RUN}`);

    // 通过注册接口创建第二名学号，用于验证「学生只能看到自己的提交」
    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { username: `stu2_${RUN}`, name: '学生二', password: '123456', role: 'student' },
    });
    assert.equal(reg.statusCode, 201);
    otherStudentToken = JSON.parse(reg.body).token;
  });

  // ===== 成功场景：学生提交 =====
  it('✅ POST /api/assignments/:id/submissions 学生提交返回 201（pending、未评分）', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { content: '这是我的作业提交内容' },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.assignment_id, assignmentId);
    assert.equal(body.status, 'pending');
    assert.equal(body.grade, null);
    assert.equal(body.graded_at, null);
    assert.equal(body.content, '这是我的作业提交内容');
    submissionId = body.id;
  });

  it('❌ 同一学生重复提交返回 409 CONFLICT', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { content: '重复提交' },
    });
    assert.equal(res.statusCode, 409);
    assert.equal(JSON.parse(res.body).error, 'CONFLICT');
  });

  it('❌ 教师提交作业返回 403 FORBIDDEN', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: { content: '老师也来交一份' },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, 'FORBIDDEN');
  });

  it('❌ 提交到不存在的作业返回 404 NOT_FOUND', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/999999/submissions',
      headers: { authorization: `Bearer ${otherStudentToken}` },
      payload: { content: '不存在作业' },
    });
    assert.equal(res.statusCode, 404);
    assert.equal(JSON.parse(res.body).error, 'NOT_FOUND');
  });

  it('❌ 作业已截止后提交返回 409 CONFLICT', async () => {
    // 通过仓储把截止时间改到过去（模拟时间流逝），再走接口提交
    await repositories.assignments.update(expiredAssignmentId, {
      deadline: new Date(Date.now() - DAY).toISOString(),
    });
    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${expiredAssignmentId}/submissions`,
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { content: '迟到的提交' },
    });
    assert.equal(res.statusCode, 409);
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'CONFLICT');
    assert.match(body.message, /已截止/);
  });

  it('❌ 提交内容为空返回 400 VALIDATION_ERROR', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${otherStudentToken}` },
      payload: { content: '' },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'VALIDATION_ERROR');
  });

  it('❌ 未登录提交返回 401 UNAUTHORIZED', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/submissions`,
      payload: { content: '匿名提交' },
    });
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.body).error, 'UNAUTHORIZED');
  });

  // ===== 提交列表：按角色可见 =====
  it('✅ GET /api/assignments/:id/submissions 学生只能看到自己的提交，教师看到全部', async () => {
    // 第二名同学也提交同一份作业
    const submit2 = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${otherStudentToken}` },
      payload: { content: '学生二的提交' },
    });
    assert.equal(submit2.statusCode, 201);

    const mine = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${studentToken}` },
    });
    assert.equal(mine.statusCode, 200);
    const mineBody = JSON.parse(mine.body);
    assert.equal(mineBody.length, 1);
    assert.equal(mineBody[0].id, submissionId);

    const all = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}/submissions`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(all.statusCode, 200);
    assert.equal(JSON.parse(all.body).length, 2);
  });

  it('❌ 查询不存在作业的提交列表返回 404 NOT_FOUND', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/assignments/999999/submissions',
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(res.statusCode, 404);
    assert.equal(JSON.parse(res.body).error, 'NOT_FOUND');
  });

  // ===== 评分 =====
  it('❌ 学生调用评分接口返回 403 FORBIDDEN', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/submissions/${submissionId}/grade`,
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { grade: 100 },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, 'FORBIDDEN');
  });

  it('✅ PUT /api/submissions/:id/grade 教师评分返回 200（graded + 评语 + graded_at）', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/submissions/${submissionId}/grade`,
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: { grade: 88, feedback: '结构清晰，边界情况处理到位' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.status, 'graded');
    assert.equal(body.grade, 88);
    assert.equal(body.feedback, '结构清晰，边界情况处理到位');
    assert.ok(typeof body.graded_at === 'string' && body.graded_at.length > 0);
  });

  it('❌ 评分越界（150 分）返回 400 VALIDATION_ERROR', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/submissions/${submissionId}/grade`,
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: { grade: 150 },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'VALIDATION_ERROR');
  });

  it('❌ 给不存在的提交评分返回 404 NOT_FOUND', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/submissions/999999/grade',
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: { grade: 60 },
    });
    assert.equal(res.statusCode, 404);
    assert.equal(JSON.parse(res.body).error, 'NOT_FOUND');
  });

  it('teardown', async () => {
    await app.close();
    repositories.close();
    rmSync(tempDir, { recursive: true, force: true });
  });
});