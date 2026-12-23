import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AssignmentService } from '../../services/assignment.service';
import { AuthService } from '../../services/auth.service';
import type { Assignment } from '../../models';

@Component({
  selector: 'app-assignment-list',
  standalone: true,
  imports: [RouterLink],
  template: `
    <!-- 页面头部 -->
    <div class="page-header">
      <div>
        <h1 class="page-title">作业列表</h1>
        <p class="page-subtitle">{{ auth.isTeacher() ? '管理你发布的作业' : '查看并提交作业' }}</p>
      </div>
      @if (auth.isTeacher()) {
        <a routerLink="/assignments/new" class="btn btn-primary">
          <span>+ 发布作业</span>
        </a>
      }
    </div>

    <!-- 搜索框：遵循 WCAG 2.2 Labels or Instructions -->
    <div class="search-box">
      <label class="sr-only" for="assignment-search">按作业标题或描述搜索</label>
      <span class="search-box-icon" aria-hidden="true">&#128269;</span>
      <input
        type="search"
        id="assignment-search"
        [value]="keyword()"
        (input)="onSearch($event)"
        aria-controls="assignment-results"
        placeholder="搜索作业标题或描述..."
      />
    </div>

    @if (service.state() === 'success') {
      <p class="result-count" role="status" aria-live="polite">
        @if (keyword().trim()) {
          筛选出 {{ filteredAssignments().length }} / {{ service.assignments().length }} 项结果
        } @else {
          共 {{ service.assignments().length }} 项作业
        }
      </p>
    }

    <!-- 四种请求状态的界面表达 -->
    <section id="assignment-results" aria-label="作业列表">
      @switch (service.state()) {
        @case ('loading') {
          <div class="state-box loading" role="status" aria-live="polite">
            <span class="state-icon" aria-hidden="true">&#9696;</span>
            <div class="state-title">加载中</div>
            <div class="state-desc">正在获取作业列表...</div>
          </div>
        }
        @case ('error') {
          <div class="state-box" role="alert">
            <span class="state-icon" style="color: var(--color-error);" aria-hidden="true">&#9888;</span>
            <div class="state-title">{{ service.error() }}</div>
            <button type="button" class="btn btn-primary btn-sm" style="margin-top: var(--space-md);" (click)="load()">
              重试
            </button>
          </div>
        }
        @case ('success') {
          @if (filteredAssignments().length === 0) {
            <div class="state-box" role="status" aria-live="polite">
              <span class="state-icon" aria-hidden="true">&#128193;</span>
              <div class="state-title">
                {{ keyword() ? '未找到匹配的作业' : '暂无作业' }}
              </div>
              <div class="state-desc">
                {{ keyword() ? '试试其他关键词' : (auth.isTeacher() ? '点击右上角发布第一份作业' : '请等待老师发布作业') }}
              </div>
            </div>
          } @else {
            @for (item of filteredAssignments(); track item.id) {
              <article class="card card-hover">
                <div class="assignment-item">
                  <div class="assignment-item-body">
                    <h2 class="assignment-item-title">
                      <a [routerLink]="['/assignments', item.id]">{{ item.title }}</a>
                    </h2>
                    <p class="assignment-item-desc">{{ item.description }}</p>
                    <div class="assignment-item-meta">
                      <span aria-hidden="true">&#128197;</span>
                      <span>截止 {{ formatDate(item.deadline) }}</span>
                    </div>
                  </div>
                  <span class="badge" [class]="getBadgeClass(item.status)">
                    <span class="badge-dot" aria-hidden="true"></span>
                    {{ getStatusText(item.status) }}
                  </span>
                </div>
              </article>
            }
          }
        }
      }
    </section>
  `,
})
export class AssignmentListComponent implements OnInit {
  service = inject(AssignmentService);
  auth = inject(AuthService);

  // computed - 关键词过滤（满足实践 5 要求）
  private _keyword = signal('');
  readonly keyword = this._keyword.asReadonly();

  filteredAssignments = computed(() => {
    const kw = this._keyword().toLowerCase().trim();
    const list = this.service.assignments();
    if (!kw) return list;
    return list.filter(
      (a) =>
        a.title.toLowerCase().includes(kw) ||
        a.description.toLowerCase().includes(kw),
    );
  });

  ngOnInit() {
    this.load();
  }

  load() {
    this.service.load();
  }

  onSearch(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this._keyword.set(value);
  }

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
