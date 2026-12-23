import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Assignment } from '../../models';

/**
 * 作业卡片组件（实践 5：Component + Signal 拆分）
 *
 * - 通过 signal input 接收单个 Assignment，父组件只负责过滤与列表状态
 * - 保留语义化 <article> 与键盘可操作的标题链接
 */
@Component({
  selector: 'app-assignment-card',
  standalone: true,
  imports: [RouterLink],
  template: `
    <article class="card card-hover">
      <div class="assignment-item">
        <div class="assignment-item-body">
          <h2 class="assignment-item-title">
            <a [routerLink]="['/assignments', assignment().id]">{{ assignment().title }}</a>
          </h2>
          <p class="assignment-item-desc">{{ assignment().description }}</p>
          <div class="assignment-item-meta">
            <span aria-hidden="true">&#128197;</span>
            <span>截止 {{ formatDate(assignment().deadline) }}</span>
          </div>
        </div>
        <span class="badge" [class]="getBadgeClass(assignment().status)">
          <span class="badge-dot" aria-hidden="true"></span>
          {{ getStatusText(assignment().status) }}
        </span>
      </div>
    </article>
  `,
})
export class AssignmentCardComponent {
  readonly assignment = input.required<Assignment>();

  formatDate(iso: string): string {
    return new Date(iso).toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getStatusText(status: string): string {
    return { draft: '草稿', active: '进行中', closed: '已截止' }[status] ?? status;
  }

  getBadgeClass(status: string): string {
    return { draft: 'badge-pending', active: 'badge-active', closed: 'badge-closed' }[status] ?? 'badge-pending';
  }
}
