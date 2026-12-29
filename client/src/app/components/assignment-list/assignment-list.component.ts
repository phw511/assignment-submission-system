import { Component, OnDestroy, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AssignmentService } from '../../services/assignment.service';
import { AuthService } from '../../services/auth.service';
import { AssignmentCardComponent } from '../assignment-card/assignment-card.component';
import { DashboardComponent } from '../dashboard/dashboard.component';
import type { AssignmentSort } from '../../models';

/** 输入停止后等待多久再发起检索（毫秒） */
const SEARCH_DEBOUNCE_MS = 250;

@Component({
  selector: 'app-assignment-list',
  standalone: true,
  imports: [RouterLink, AssignmentCardComponent, DashboardComponent],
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

    <!-- 数据概览：教师 / 学生不同口径 -->
    <app-dashboard />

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

    <!-- 结果计数 + 排序 -->
    <div class="list-toolbar">
      @if (service.state() === 'success' || service.state() === 'empty') {
        <p class="result-count" role="status" aria-live="polite">
          @if (service.keyword().trim()) {
            筛选出 {{ service.total() }} 项作业
          } @else {
            共 {{ service.total() }} 项作业
          }
        </p>
      }
      <div class="sort-box">
        <label class="sort-label" for="assignment-sort">排序</label>
        <select
          id="assignment-sort"
          class="form-control sort-select"
          [value]="service.sort()"
          (change)="onSort($event)"
        >
          <option value="created_desc">最新发布</option>
          <option value="created_asc">最早发布</option>
          <option value="deadline_asc">截止时间最近</option>
          <option value="deadline_desc">截止时间最远</option>
        </select>
      </div>
    </div>

    <!-- 四种请求状态的界面表达：loading / success / empty / error -->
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
        @case ('empty') {
          <!-- 请求成功但没有作业：空状态 -->
          <div class="state-box" role="status" aria-live="polite">
            <span class="state-icon" aria-hidden="true">&#128193;</span>
            <div class="state-title">暂无作业</div>
            <div class="state-desc">
              {{ auth.isTeacher() ? '点击右上角发布第一份作业' : '请等待老师发布作业' }}
            </div>
          </div>
        }
        @case ('success') {
          <!-- @for 渲染当前页，@empty 呈现「有数据但关键词无命中」 -->
          @for (item of service.assignments(); track item.id) {
            <app-assignment-card [assignment]="item" />
          } @empty {
            <div class="state-box" role="status" aria-live="polite">
              <span class="state-icon" aria-hidden="true">&#128269;</span>
              <div class="state-title">未找到匹配的作业</div>
              <div class="state-desc">试试其他关键词</div>
            </div>
          }
        }
      }
    </section>

    <!-- 分页导航：仅当结果多于 1 页时显示 -->
    @if (service.state() === 'success' && service.totalPages() > 1) {
      <nav class="pagination" aria-label="分页导航">
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          [disabled]="service.page() <= 1"
          (click)="goPage(service.page() - 1)"
        >
          ← 上一页
        </button>
        <span class="pagination-info" role="status" aria-live="polite">
          第 {{ service.page() }} / {{ service.totalPages() }} 页
        </span>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          [disabled]="service.page() >= service.totalPages()"
          (click)="goPage(service.page() + 1)"
        >
          下一页 →
        </button>
      </nav>
    }
  `,
})
export class AssignmentListComponent implements OnInit, OnDestroy {
  service = inject(AssignmentService);
  auth = inject(AuthService);

  /** 输入框的即时值（防抖前的显示值）；实际检索由 service.keyword() 驱动 */
  private _keyword = signal('');
  readonly keyword = this._keyword.asReadonly();
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit() {
    this.service.load({ page: 1 });
  }

  ngOnDestroy() {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  load() {
    this.service.load();
  }

  /** 关键词检索：输入防抖 250ms 后回到第 1 页重新查询 */
  onSearch(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this._keyword.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.service.load({ page: 1, keyword: value });
    }, SEARCH_DEBOUNCE_MS);
  }

  onSort(event: Event) {
    const sort = (event.target as HTMLSelectElement).value as AssignmentSort;
    this.service.load({ page: 1, sort });
  }

  goPage(page: number) {
    if (page < 1 || page > this.service.totalPages()) return;
    this.service.load({ page });
  }
}