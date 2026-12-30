import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * 仓储层双驱动一致性测试（SQLite vs JSON）
 *
 * 目标：验证 README / AGENT.md 里「DB_DRIVER=json 可切换、两套实现语义一致」不是声明，
 * 而是被断言过的行为：分页不重复、排序、关键词转义（% _）、状态筛选、作业计数、
 * 提交统计与平均分舍入、敏感字段不出仓储边界。
 *
 * 隔离：SQLite 用 DB_FILE 指向临时库，JSON 驱动用 DATA_DIR 指向空临时目录。
 * 两个目录都在系统临时目录下，测试结束删除，不触碰 server/data 开发数据。
 * 仓储实例在模块加载时读取环境变量，因此先设置 env 再动态 import。
 */
const sqliteDir = mkdtempSync(join(tmpdir(), 'asb-repo-sqlite-'));
const jsonDir = mkdtempSync(join(tmpdir(), 'asb-repo-json-'));
process.env.DB_FILE = join(sqliteDir, 'repo-test.db');
process.env.DATA_DIR = jsonDir;
// 模块级默认实例让它走 json（写到 jsonDir，避免与下面显式打开的 SQLite 连接争抢种子写入），
// 被测的两个仓储集合则由 createRepositories('sqlite' | 'json') 显式创建。
process.env.DB_DRIVER = 'json';
delete process.env.TEACHER_INVITE_CODE;

const { createRepositories, repositories: defaultSet } = await import('../src/repositories/index.js');
await defaultSet.ready; // 等默认实例初始化完成，避免后台写文件与用例清理竞态
type RepositoryModule = typeof import('../src/repositories/index.js');
type RepoSet = ReturnType<RepositoryModule['createRepositories']>;

const DAY = 24 * 60 * 60 * 1000;

/** 在给定仓储集合上跑同一组固定夹具，返回可供跨驱动对比的快照 */
async function runFixture(set: RepoSet) {
  await set.ready;
  const base = Date.now();

  const teacher = await set.users.create({
    username: 't1', name: '测试老师', role: 'teacher', password_hash: 'hash',
  });
  const s1 = await set.users.create({
    username: 's1', name: '学生一', role: 'student', password_hash: 'hash',
  });
  const s2 = await set.users.create({
    username: 's2', name: '学生二', role: 'student', password_hash: 'hash',
  });

  const mk = (title: string, description: string, offsetDays: number) =>
    set.assignments.create({
      title,
      description,
      deadline: new Date(base + offsetDays * DAY).toISOString(),
      teacher_id: teacher.id,
    });

  const a = await mk('Web 期末大作业', '实现作业提交系统', 10);
  const b = await mk('数学作业', '线性代数习题', 3);
  const c = await mk('英语作文', '关于环境保护', 20);
  const d = await mk('草稿作业', '尚未发布', 5);
  const e = await mk('含 100% 的标题', '转义测试 _x_ 与 50%_done', 1);
  for (let i = 0; i < 7; i += 1) {
    await mk(`批量作业 ${i + 1}`, '凑足分页数量的填充作业', 30 + i);
  }
  // 状态：1 个已关闭、1 个草稿，其余 10 个 active
  await set.assignments.update(c.id, { status: 'closed' });
  await set.assignments.update(d.id, { status: 'draft' });

  // ---- 分页 ----
  const page1 = await set.assignments.findPage({ limit: 5, offset: 0, sort: 'created_desc' });
  const page2 = await set.assignments.findPage({ limit: 5, offset: 5, sort: 'created_desc' });
  const ids1 = new Set(page1.items.map((x) => x.id));
  assert.equal(page1.total, 12);
  assert.equal(page2.total, 12);
  assert.equal(page1.items.length, 5);
  assert.ok(page2.items.every((x) => !ids1.has(x.id)), '第 2 页不得与第 1 页重复');

  // ---- 排序：deadline_asc 全局升序 ----
  const byDeadline = await set.assignments.findPage({ limit: 50, offset: 0, sort: 'deadline_asc' });
  const deadlines = byDeadline.items.map((x) => x.deadline);
  assert.deepEqual(deadlines, [...deadlines].sort());
  assert.equal(byDeadline.items[0].id, e.id, '截止最近的应排第一');
  const byDeadlineDesc = await set.assignments.findPage({ limit: 50, offset: 0, sort: 'deadline_desc' });
  assert.deepEqual(byDeadlineDesc.items.map((x) => x.deadline), [...deadlines].reverse());

  // ---- 排序：created_desc 不早于 created_asc 的逆序，条数一致 ----
  const byAsc = await set.assignments.findPage({ limit: 50, offset: 0, sort: 'created_asc' });
  assert.equal(byAsc.items.length, 12);
  const ascTimes = byAsc.items.map((x) => x.created_at);
  assert.deepEqual(ascTimes, [...ascTimes].sort());

  // ---- 关键词：大小写不敏感 ----
  const kWeb = await set.assignments.findPage({ keyword: 'web', limit: 10, offset: 0 });
  assert.equal(kWeb.total, 1);
  assert.equal(kWeb.items[0].id, a.id);

  // ---- 关键词：LIKE 通配符 % 与 _ 按字面量匹配（转义生效，不能命中全部 12 条）----
  const kPercent = await set.assignments.findPage({ keyword: '100%', limit: 50, offset: 0 });
  assert.equal(kPercent.total, 1);
  assert.equal(kPercent.items[0].id, e.id, '100% 只能命中字面含 100% 的作业，不能变成 LIKE 通配');
  const kUnderscore = await set.assignments.findPage({ keyword: '_x_', limit: 50, offset: 0 });
  assert.equal(kUnderscore.total, 1);
  assert.equal(kUnderscore.items[0].id, e.id, '_ 只能按字面量匹配');
  const kMixed = await set.assignments.findPage({ keyword: '50%_done', limit: 50, offset: 0 });
  assert.equal(kMixed.total, 1);

  // ---- 关键词：按描述匹配 ----
  const kDesc = await set.assignments.findPage({ keyword: '线性代数', limit: 50, offset: 0 });
  assert.equal(kDesc.total, 1);
  assert.equal(kDesc.items[0].id, b.id);

  // ---- 状态筛选 ----
  const activePage = await set.assignments.findPage({ status: 'active', limit: 50, offset: 0 });
  assert.equal(activePage.total, 10);
  assert.ok(activePage.items.every((x) => x.status === 'active'));
  const draftPage = await set.assignments.findPage({ status: 'draft', limit: 50, offset: 0 });
  assert.equal(draftPage.total, 1);
  assert.equal(draftPage.items[0].id, d.id);

  // ---- 作业计数：7 天内截止 = b(+3d) 与 e(+1d)，a(+10d) 不算 ----
  const nowIso = new Date(base).toISOString();
  const soonIso = new Date(base + 7 * DAY).toISOString();
  const counts = await set.assignments.countAssignments(nowIso, soonIso);
  assert.deepEqual(counts, { total: 12, active: 10, closed: 1, draft: 1, dueSoon: 2 });

  // ---- 提交与统计 ----
  const subA1 = await set.submissions.create({ assignment_id: a.id, student_id: s1.id, content: 's1 交 A' });
  const subB1 = await set.submissions.create({ assignment_id: b.id, student_id: s1.id, content: 's1 交 B' });
  const subA2 = await set.submissions.create({ assignment_id: a.id, student_id: s2.id, content: 's2 交 A' });
  assert.equal(subA1.status, 'pending');

  assert.equal(await set.submissions.hasSubmitted(s1.id, a.id), true);
  assert.equal(await set.submissions.hasSubmitted(s2.id, b.id), false);
  assert.equal((await set.submissions.findByAssignment(a.id)).length, 2);

  // 初始统计：3 条提交，2 条已批改，平均分 (90 + 85) / 2 = 87.5
  await set.submissions.grade(subA1.id, { grade: 90, feedback: '不错' });
  await set.submissions.grade(subB1.id, { grade: 85, feedback: '可以更好' });
  const statsPending = await set.submissions.stats();
  assert.deepEqual(statsPending, { total: 3, pending: 1, graded: 2, averageGrade: 87.5 });

  // 再批改第三条：平均分 (90 + 85 + 91) / 3 = 88.666… → 保留两位 88.67
  await set.submissions.grade(subA2.id, { grade: 91, feedback: '很好' });
  const statsAll = await set.submissions.stats();
  assert.equal(statsAll.pending, 0);
  assert.equal(statsAll.graded, 3);
  assert.equal(statsAll.averageGrade, 88.67);

  const mine1 = await set.submissions.statsByStudent(s1.id);
  assert.deepEqual(mine1, { submitted: 2, pending: 0, graded: 2, averageGrade: 87.5 });
  const mine2 = await set.submissions.statsByStudent(s2.id);
  assert.deepEqual(mine2, { submitted: 1, pending: 0, graded: 1, averageGrade: 91 });

  // ---- 映射边界：findById 返回公开字段，findByUsername 才带 password_hash ----
  const pubUser = await set.users.findById(teacher.id);
  assert.ok(pubUser);
  assert.equal((pubUser as unknown as Record<string, unknown>).password_hash, undefined);
  const authUser = await set.users.findByUsername('t1');
  assert.equal(authUser?.password_hash, 'hash');

  // ---- update / delete ----
  const updated = await set.assignments.update(d.id, { title: '草稿作业（改名）', status: 'active' });
  assert.equal(updated?.title, '草稿作业（改名）');
  assert.equal(updated?.status, 'active');
  const deleted = await set.assignments.delete(c.id);
  assert.equal(deleted, true);
  assert.equal(await set.assignments.exists(c.id), false);
  assert.equal(await set.assignments.findById(c.id), null);

  return {
    counts,
    firstDeadlineId: byDeadline.items[0].id,
    keywordTotals: [kWeb.total, kPercent.total, kUnderscore.total, kMixed.total, kDesc.total],
    activeTotal: activePage.total,
    statsPending,
    statsAll,
    mine1,
    mine2,
  };
}

describe('Repository 双驱动一致性 - SQLite 与 JSON', () => {
  let sqliteSnapshot: Awaited<ReturnType<typeof runFixture>>;

  it('✅ SQLite 驱动满足全部分页 / 检索 / 统计契约', async () => {
    const set = createRepositories('sqlite');
    try {
      sqliteSnapshot = await runFixture(set);
    } finally {
      set.close();
    }
  });

  it('✅ JSON 驱动满足同一组契约，且与 SQLite 快照完全一致', async () => {
    // jsonDir 中已有默认实例 seed 出的 teacher / student（与 SQLite 建库 seed 一致），
    // 直接在其上创建 JSON 仓储集合，跑与 SQLite 完全相同的夹具。
    const set = createRepositories('json');
    try {
      const jsonSnapshot = await runFixture(set);
      // 逐字段对比：两种驱动的计数、排序首项、关键词命中数、统计与平均分必须一致
      assert.deepEqual(jsonSnapshot, sqliteSnapshot);
    } finally {
      set.close();
    }
  });

  it('teardown', async () => {
    defaultSet.close();
    rmSync(sqliteDir, { recursive: true, force: true });
    rmSync(jsonDir, { recursive: true, force: true });
  });
});