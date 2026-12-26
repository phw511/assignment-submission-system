import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AssignmentService } from '../../services/assignment.service';
import { AuthService } from '../../services/auth.service';
import { AssignmentCardComponent } from '../assignment-card/assignment-card.component';

@Component({
  selector: 'app-assignment-list',
  standalone: true,
  imports: [RouterLink, AssignmentCardComponent],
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

    @if (service.state() === 'success' || service.state() === 'empty') {
      <p class="result-count" role="status" aria-live="polite">
        @if (keyword().trim()) {
          筛选出 {{ filteredAssignments().length }} / {{ service.assignments().length }} 项结果
        } @else {
          共 {{ service.assignments().length }} 项作业
        }
      </p>
    }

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
          <!-- @for 渲染列表，@empty 呈现「有数据但筛选无结果」 -->
          @for (item of filteredAssignments(); track item.id) {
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
}
