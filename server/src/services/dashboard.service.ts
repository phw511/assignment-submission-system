import type { DashboardStats } from '@assignment-app/shared';
import { repositories } from '../repositories/index.js';
import type { AuthUser } from '../types.js';

/** 「即将截止」窗口：7 天 */
const DUE_SOON_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 数据概览服务（仪表盘统计）
 *
 * 教师与学生的统计口径不同：
 * - 教师：作业总数/进行中、7 天内截止数、全部提交的待批改/已批改/平均分；
 * - 学生：在公共作业计数之外，额外返回本人的已提交、待批改、已批改、平均分与待提交作业数。
 */
export class DashboardService {
  async getStats(user: AuthUser): Promise<DashboardStats> {
    const now = new Date();
    const soonBefore = new Date(now.getTime() + DUE_SOON_WINDOW_MS);

    const assignments = await repositories.assignments.countAssignments(
      now.toISOString(),
      soonBefore.toISOString(),
    );
    const submissions = await repositories.submissions.stats();

    const stats: DashboardStats = { role: user.role, assignments, submissions };

    if (user.role === 'student') {
      const mine = await repositories.submissions.statsByStudent(user.id);
      stats.mine = {
        submitted: mine.submitted,
        pending: mine.pending,
        graded: mine.graded,
        averageGrade: mine.averageGrade,
        todo: Math.max(0, assignments.total - mine.submitted),
      };
    }

    return stats;
  }
}

export const dashboardService = new DashboardService();