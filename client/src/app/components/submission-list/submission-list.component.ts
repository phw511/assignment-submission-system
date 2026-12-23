import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SubmissionService } from '../../services/submission.service';
import { AuthService } from '../../services/auth.service';
import type { Submission } from '../../models';

/**
 * 提交列表与评分组件
 *
 * - 教师视角：查看某作业的全部学生提交，可逐条评分
 * - 四种请求状态：loading / error / success / empty
 * - 评分后局部更新对应提交，无需整页刷新
 */
@Component({
  selector: 'app-submission-list',
  standalone: true,
  imports: [RouterLink, FormsModule],
  template: `
    <a [routerLink]="['/assignments', assignmentId()]" class="back-link">
      &larr; 返回作业详情
    </a>

    <div class="page-header">
      <div>
        <h1 class="page-title">提交列表</h1>
        <p class="page-subtitle">作业 #{{ assignmentId() }} · 共 {{ submissions().length }} 条提交</p>
      </div>
    </div>

    <!-- 四种请求状态的界面表达 -->
    @switch (state()) {
      @case ('loading') {
        <div class="state-box loading" role="status" aria-live="polite">
          <span class="state-icon" aria-hidden="true">&#9696;</span>
          <div class="state-title">加载中</div>
          <div class="state-desc">正在获取提交列表...</div>
        </div>
      }
      @case ('error') {
        <div class="state-box" role="alert">
          <span class="state-icon" style="color: var(--color-error);" aria-hidden="true">&#9888;</span>
          <div class="state-title">{{ error() }}</div>
          <button type="button" class="btn btn-primary btn-sm" style="margin-top: var(--space-md);" (click)="load()">
            重试
          </button>
        </div>
      }
      @case ('success') {
        @if (submissions().length === 0) {
          <div class="state-box" role="status" aria-live="polite">
            <span class="state-icon" aria-hidden="true">&#128203;</span>
            <div class="state-title">暂无学生提交</div>
            <div class="state-desc">等待学生提交作业</div>
          </div>
        } @else {
          @for (sub of submissions(); track sub.id) {
            <article class="card" [attr.aria-label]="'学生 #' + sub.student_id + ' 的提交'">
              <div class="submission-header">
                <div style="display: flex; align-items: center; gap: var(--space-sm);">
                  <span class="navbar-avatar" style="background: var(--color-primary-light); color: var(--color-primary);">
                    {{ sub.student_id }}
                  </span>
                  <strong>学生 #{{ sub.student_id }}</strong>
                </div>
                <span class="badge" [class]="sub.status === 'graded' ? 'badge-graded' : 'badge-pending'">
                  <span class="badge-dot"></span>
                  {{ sub.status === 'graded' ? '已评分' : '待批改' }}
                </span>
              </div>

              <p class="text-muted text-sm" style="margin: var(--space-sm) 0;">
                &#128197; 提交时间：{{ formatDate(sub.submitted_at) }}
              </p>

              <div class="submission-content-box">{{ sub.content }}</div>

              @if (sub.status === 'graded') {
                <div class="grade-result mt-sm">
                  <div style="display: flex; align-items: baseline; gap: var(--space-sm);">
                    <span class="grade-result-score">{{ sub.grade }} 分</span>
                    @if (sub.feedback) {
                      <span class="text-muted">{{ sub.feedback }}</span>
                    }
                  </div>
                </div>
              } @else {
                <!-- 评分表单 -->
                @if (gradingId() === sub.id) {
                  <div style="border-top: 1px solid var(--color-border-light); padding-top: var(--space-md); margin-top: var(--space-sm);">
                    @if (gradeError()) {
                      <div class="error-box" role="alert" aria-live="assertive">
                        <span class="error-box-icon" aria-hidden="true">&#9888;</span>
                        <span>{{ gradeError() }}</span>
                      </div>
                    }
                    <div class="form-group" style="margin-bottom: var(--space-md);">
                      <label class="form-label" [for]="'grade-' + sub.id">成绩（0-100）</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        class="form-control"
                        [id]="'grade-' + sub.id"
                        [(ngModel)]="gradeInput"
                        placeholder="输入分数"
                        style="max-width: 120px;"
                      />
                    </div>
                    <div class="form-group" style="margin-bottom: var(--space-md);">
                      <label class="form-label" [for]="'feedback-' + sub.id">反馈（可选）</label>
                      <textarea
                        class="form-control"
                        rows="2"
                        [id]="'feedback-' + sub.id"
                        [(ngModel)]="feedbackInput"
                        placeholder="输入评语..."
                      ></textarea>
                    </div>
                    <div class="form-actions" role="group" aria-label="评分操作">
                      <button type="button" class="btn btn-primary btn-sm" (click)="confirmGrade(sub.id)" [disabled]="gradeInput() === null">
                        确认评分
                      </button>
                      <button type="button" class="btn btn-ghost btn-sm" (click)="cancelGrade()">取消</button>
                    </div>
                  </div>
                } @else {
                  <button type="button" class="btn btn-primary btn-sm" (click)="startGrade(sub.id)"
                    [attr.aria-label]="'为学生 #' + sub.student_id + ' 评分'">
                    评分
                  </button>
                }
              }
            </article>
          }
        }
      }
    }
  `,
})
export class SubmissionListComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private submissionService = inject(SubmissionService);
  auth = inject(AuthService);

  // 状态 signals（四种请求状态）
  private _state = signal<'loading' | 'error' | 'success'>('loading');
  readonly state = this._state.asReadonly();

  private _submissions = signal<Submission[]>([]);
  readonly submissions = this._submissions.asReadonly();

  private _error = signal<string | null>(null);
  readonly error = this._error.asReadonly();

  private _assignmentId = signal(0);
  readonly assignmentId = this._assignmentId.asReadonly();

  // 评分相关状态
  private _gradingId = signal<number | null>(null);
  readonly gradingId = this._gradingId.asReadonly();

  gradeInput = signal<number | null>(null);
  feedbackInput = signal('');
  private _gradeError = signal<string | null>(null);
  readonly gradeError = this._gradeError.asReadonly();

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this._assignmentId.set(id);
    this.load();
  }

  load() {
    const id = this.assignmentId();
    if (!id) return;

    this._state.set('loading');
    this._error.set(null);

    this.submissionService.listByAssignment(id).subscribe({
      next: (data) => {
        this._submissions.set(data);
        this._state.set('success');
      },
      error: (err) => {
        this._error.set(err.error?.message ?? '加载提交列表失败');
        this._state.set('error');
      },
    });
  }

  startGrade(id: number) {
    this._gradingId.set(id);
    this.gradeInput.set(null);
    this.feedbackInput.set('');
    this._gradeError.set(null);
  }

  cancelGrade() {
    this._gradingId.set(null);
    this.gradeInput.set(null);
    this.feedbackInput.set('');
    this._gradeError.set(null);
  }

  confirmGrade(id: number) {
    const grade = this.gradeInput();
    if (grade === null || grade < 0 || grade > 100) {
      this._gradeError.set('成绩必须在 0-100 之间');
      return;
    }

    const feedback = this.feedbackInput().trim();
    this._gradeError.set(null);

    this.submissionService
      .grade(id, { grade, feedback: feedback || undefined })
      .subscribe({
        next: (updated) => {
          // 局部更新：替换对应提交，不重新加载整页
          const list = this._submissions();
          const idx = list.findIndex((s) => s.id === updated.id);
          if (idx >= 0) {
            const next = [...list];
            next[idx] = updated;
            this._submissions.set(next);
          }
          this.cancelGrade();
        },
        error: (err) => {
          this._gradeError.set(err.error?.message ?? '评分失败');
        },
      });
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleString('zh-CN');
  }
}
