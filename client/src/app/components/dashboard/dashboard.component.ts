import { Component, OnInit, computed, inject } from '@angular/core';
import { DashboardService } from '../../services/dashboard.service';

interface StatCard {
  key: string;
  label: string;
  value: string;
  hint: string;
  tone: 'primary' | 'warning' | 'danger' | 'success' | 'default';
}

/**
 * 数据概览组件（仪表盘统计卡片）
 *
 * - 独立 standalone 组件，嵌入作业列表页顶部
 * - 模板只读取 computed 派生出的卡片数组，教师 / 学生口径由后端返回的 role 与 mine 决定
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  template: `
    <section class="dashboard" aria-label="数据概览">
      <h2 class="sr-only">数据概览</h2>
      @switch (dashboard.state()) {
        @case ('loading') {
          <div class="stat-grid" role="status" aria-live="polite" aria-label="正在加载数据概览">
            @for (placeholder of placeholders; track placeholder) {
              <div class="stat-card">
                <span class="stat-label">加载中…</span>
                <span class="stat-value">—</span>
                <span class="stat-hint">&nbsp;</span>
              </div>
            }
          </div>
        }
        @case ('error') {
          <p class="dashboard-error" role="alert">数据概览加载失败：{{ dashboard.error() }}</p>
        }
        @case ('success') {
          <div class="stat-grid">
            @for (card of cards(); track card.key) {
              <div class="stat-card" [attr.data-stat]="card.key">
                <span class="stat-label">{{ card.label }}</span>
                <span [class]="valueClass(card.tone)">{{ card.value }}</span>
                <span class="stat-hint">{{ card.hint }}</span>
              </div>
            }
          </div>
        }
      }
    </section>
  `,
})
export class DashboardComponent implements OnInit {
  dashboard = inject(DashboardService);
  readonly placeholders = [1, 2, 3, 4];

  /** computed：把接口返回的统计对象派生为 4 张卡片，模板不做计算 */
  readonly cards = computed<StatCard[]>(() => {
    const s = this.dashboard.stats();
    if (!s) return [];
    const avg = (v: number | null) => (v === null ? '—' : v.toFixed(1));

    if (s.role === 'teacher') {
      return [
        {
          key: 'assignments-total',
          label: '作业总数',
          value: String(s.assignments.total),
          hint: `进行中 ${s.assignments.active} · 已关闭 ${s.assignments.closed}`,
          tone: 'primary',
        },
        {
          key: 'due-soon',
          label: '7 天内截止',
          value: String(s.assignments.dueSoon),
          hint: '进行中且临近截止的作业',
          tone: s.assignments.dueSoon > 0 ? 'warning' : 'default',
        },
        {
          key: 'submissions-pending',
          label: '待批改提交',
          value: String(s.submissions.pending),
          hint: `共收到 ${s.submissions.total} 份提交`,
          tone: s.submissions.pending > 0 ? 'danger' : 'success',
        },
        {
          key: 'average-grade',
          label: '提交平均分',
          value: avg(s.submissions.averageGrade),
          hint: `已批改 ${s.submissions.graded} 份`,
          tone: 'success',
        },
      ];
    }

    const mine = s.mine;
    return [
      {
        key: 'assignments-total',
        label: '作业总数',
        value: String(s.assignments.total),
        hint: `进行中 ${s.assignments.active} · 已关闭 ${s.assignments.closed}`,
        tone: 'primary',
      },
      {
        key: 'my-todo',
        label: '待提交作业',
        value: String(mine?.todo ?? 0),
        hint: `已提交 ${mine?.submitted ?? 0} 项`,
        tone: (mine?.todo ?? 0) > 0 ? 'warning' : 'success',
      },
      {
        key: 'my-pending',
        label: '待批改',
        value: String(mine?.pending ?? 0),
        hint: `已批改 ${mine?.graded ?? 0} 份`,
        tone: (mine?.pending ?? 0) > 0 ? 'danger' : 'success',
      },
      {
        key: 'my-average',
        label: '我的平均分',
        value: avg(mine?.averageGrade ?? null),
        hint: '已批改提交的平均成绩',
        tone: 'success',
      },
    ];
  });

  ngOnInit(): void {
    this.dashboard.load();
  }

  /**
   * 数值颜色类：返回完整字面量类名，保证 Tailwind 编译时能扫描到这些组件类
   * （动态拼接字符串不会出现在扫描结果里，对应样式会被裁剪）
   */
  valueClass(tone: StatCard['tone']): string {
    switch (tone) {
      case 'primary':
        return 'stat-value stat-value-primary';
      case 'warning':
        return 'stat-value stat-value-warning';
      case 'danger':
        return 'stat-value stat-value-danger';
      case 'success':
        return 'stat-value stat-value-success';
      default:
        return 'stat-value stat-value-default';
    }
  }
}