import { Component, inject, signal, OnInit, afterNextRender, Injector } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AssignmentService } from '../../services/assignment.service';
import { SubmissionService } from '../../services/submission.service';
import { AuthService } from '../../services/auth.service';
import { FormsModule } from '@angular/forms';
import type { Assignment, Submission } from '../../models';
import { mapFormError, type FormErrorInfo } from '../../utils/form-error.util';

@Component({
  selector: 'app-assignment-detail',
  standalone: true,
  imports: [RouterLink, FormsModule],
  template: `
    <a routerLink="/assignments" class="back-link">&larr; 返回列表</a>

    @if (loading()) {
      <div class="state-box loading" role="status" aria-live="polite">
        <span class="state-icon" aria-hidden="true">&#9696;</span>
        <div class="state-title">加载中</div>
      </div>
    } @else if (error()) {
      <div class="state-box" role="alert">
        <span class="state-icon" style="color: var(--color-error);" aria-hidden="true">&#9888;</span>
        <div class="state-title">{{ error() }}</div>
      </div>
    } @else if (assignment()) {
      <!-- 作业详情卡片 -->
      <article class="card" style="margin-bottom: var(--space-lg);" aria-labelledby="assignment-detail-title">
        <div class="detail-header">
          <h1 id="assignment-detail-title" class="detail-title">{{ assignment()?.title }}</h1>
          <div class="detail-actions">
            <span class="badge" [class]="getBadgeClass(assignment()?.status ?? '')">
              <span class="badge-dot" aria-hidden="true"></span>
              {{ getStatusText(assignment()?.status ?? '') }}
            </span>
            @if (canDelete()) {
              <button
                type="button"
                class="btn btn-danger btn-sm"
                (click)="openDeleteConfirm()"
                aria-haspopup="dialog"
                [attr.aria-expanded]="showDeleteConfirm()"
              >
                删除作业
              </button>
            }
          </div>
        </div>
        <div class="card-meta" style="margin-bottom: var(--space-lg);">
          <span class="card-meta-item">
            <span aria-hidden="true">&#128197;</span>
            截止 {{ formatDate(assignment()?.deadline ?? '') }}
          </span>
        </div>
        <hr class="divider" />
        <div style="white-space: pre-wrap; line-height: 1.8; color: var(--color-text-secondary);">
          {{ assignment()?.description }}
        </div>
      </article>

      <!-- 学生提交区域 -->
      @if (auth.isStudent()) {
        <section class="card" aria-labelledby="submit-section-title">
          <h2 class="card-title" id="submit-section-title" style="display: flex; align-items: center; gap: var(--space-sm);">
            <span aria-hidden="true">&#9999;</span> 我的提交
          </h2>

          @if (submitError(); as err) {
            <div class="error-box" role="alert" aria-live="assertive" [attr.data-error-status]="err.status">
              <span class="error-box-icon" aria-hidden="true">&#9888;</span>
              <div>
                <div class="font-bold">{{ err.message }}</div>
                <div class="text-[0.82rem] mt-2">{{ err.hint }}</div>
              </div>
            </div>
          }

          @if (mySubmission()) {
            <!-- 已提交状态 -->
            <div class="grade-result">
              <div style="display: flex; align-items: center; gap: var(--space-sm); margin-bottom: var(--space-sm);">
                <span class="badge badge-active">
                  <span class="badge-dot" aria-hidden="true"></span>
                  {{ mySubmission()?.status === 'graded' ? '已评分' : '已提交' }}
                </span>
                <span class="text-ink-muted text-[0.82rem]">
                  {{ formatDate(mySubmission()?.submitted_at ?? '') }}
                </span>
              </div>

              <div class="submission-content-box" style="background: rgba(255,255,255,0.6);">
                {{ mySubmission()?.content }}
              </div>

              @if (mySubmission()?.status === 'graded') {
                <div style="display: flex; align-items: baseline; gap: var(--space-sm); margin-top: var(--space-md);">
                  <span class="grade-result-score">{{ mySubmission()?.grade }} 分</span>
                  @if (mySubmission()?.feedback) {
                    <span class="text-ink-muted">— {{ mySubmission()?.feedback }}</span>
                  }
                </div>
              } @else {
                <p class="text-ink-muted text-[0.82rem]" style="margin-top: var(--space-md);">
                  &#8987; 等待教师批改...
                </p>
              }
            </div>
          } @else {
            <!-- 未提交：显示表单 -->
            <form (ngSubmit)="submit()" novalidate>
              <div class="form-group" style="margin-top: var(--space-md);">
                <label class="form-label" for="content">作业内容</label>
                <textarea
                  id="content"
                  name="content"
                  class="form-control"
                  rows="6"
                  [(ngModel)]="content"
                  placeholder="输入作业内容..."
                  required
                ></textarea>
              </div>
              <button
                type="submit"
                class="btn btn-primary"
                [disabled]="!content().trim()"
              >
                提交作业
              </button>
            </form>
          }
        </section>
      }

      <!-- 教师查看提交列表 -->
      @if (auth.isTeacher()) {
        <section class="card" aria-labelledby="teacher-submissions-title">
          <div class="panel-header">
            <h2 class="card-title mb-0" id="teacher-submissions-title" style="display: flex; align-items: center; gap: var(--space-sm);">
              <span aria-hidden="true">&#128203;</span> 学生提交
              <span class="badge badge-pending">{{ submissions().length }}</span>
            </h2>
            <a [routerLink]="['/assignments', assignment()?.id, 'submissions']" class="btn btn-primary btn-sm">
              查看全部并评分 &rarr;
            </a>
          </div>

          @if (submissions().length === 0) {
            <div class="state-box" style="padding: var(--space-xl);" role="status">
              <span class="state-icon" aria-hidden="true">&#128203;</span>
              <div class="state-title">暂无提交</div>
              <div class="state-desc">等待学生提交作业</div>
            </div>
          } @else {
            @for (sub of submissions(); track sub.id) {
              <div class="submission-item">
                <div class="submission-header">
                  <strong style="font-size: 0.95rem;">提交 #{{ sub.id }}</strong>
                  <span class="badge" [class]="sub.status === 'graded' ? 'badge-graded' : 'badge-pending'">
                    <span class="badge-dot" aria-hidden="true"></span>
                    {{ sub.status === 'graded' ? '已评分' : '待批改' }}
                  </span>
                </div>
                <p class="text-ink-muted text-[0.82rem]" style="margin-bottom: var(--space-sm);">
                  <span aria-hidden="true">&#128197;</span> {{ formatDate(sub.submitted_at) }}
                </p>
                <div class="submission-content-box">{{ sub.content }}</div>
                @if (sub.status === 'graded') {
                  <div class="grade-result mt-2">
                    <span class="grade-result-score">{{ sub.grade }} 分</span>
                    @if (sub.feedback) {
                      <span class="text-ink-muted"> — {{ sub.feedback }}</span>
                    }
                  </div>
                }
              </div>
            }
          }
        </section>
      }

      @if (showDeleteConfirm()) {
        <div class="modal-backdrop" (click)="cancelDelete()" (keydown.escape)="cancelDelete()"
             (keydown.tab)="trapFocus($event)">
          <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title"
               aria-describedby="delete-dialog-desc" (click)="$event.stopPropagation()">
            <h2 class="modal-title" id="delete-dialog-title">确认删除作业？</h2>
            <p class="modal-desc" id="delete-dialog-desc">
              即将删除「{{ assignment()?.title }}」。
            </p>
            <div class="modal-warning" role="alert">
              <span aria-hidden="true">&#9888;</span>
              此操作不可恢复，且会同时删除该作业下的所有学生提交与评分。
            </div>
            @if (deleteError(); as err) {
              <div class="error-box" role="alert" aria-live="assertive" [attr.data-error-status]="err.status">
                <span class="error-box-icon" aria-hidden="true">&#9888;</span>
                <div>
                  <div class="font-bold">{{ err.message }}</div>
                  <div class="text-[0.82rem] mt-2">{{ err.hint }}</div>
                </div>
              </div>
            }
            <div class="modal-actions">
              <button type="button" class="btn btn-ghost" (click)="cancelDelete()" [disabled]="deleting()">
                取消
              </button>
              <button id="confirm-delete-btn" type="button" class="btn btn-danger"
                      (click)="confirmDelete()" [disabled]="deleting()">
                {{ deleting() ? '删除中...' : '确认删除' }}
              </button>
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class AssignmentDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private injector = inject(Injector);
  private assignmentService = inject(AssignmentService);
  private submissionService = inject(SubmissionService);
  auth = inject(AuthService);

  assignment = signal<Assignment | null>(null);
  submissions = signal<Submission[]>([]);
  mySubmission = signal<Submission | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  content = signal('');
  submitError = signal<FormErrorInfo | null>(null);
  showDeleteConfirm = signal(false);
  deleting = signal(false);
  deleteError = signal<FormErrorInfo | null>(null);

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.loadAssignment(id);
  }

  private loadAssignment(id: number) {
    this.loading.set(true);
    this.assignmentService.getById(id).subscribe({
      next: (data) => {
        this.assignment.set(data);
        this.loading.set(false);
        this.loadSubmissions(id);
      },
      error: (err) => {
        this.error.set(err.error?.message ?? '加载失败');
        this.loading.set(false);
      },
    });
  }

  private loadSubmissions(assignmentId: number) {
    this.submissionService.listByAssignment(assignmentId).subscribe({
      next: (data) => {
        this.submissions.set(data);
        // 学生查找自己的提交
        if (this.auth.isStudent()) {
          const mine = data.find((s) => s.student_id === this.auth.currentUser()?.id);
          this.mySubmission.set(mine ?? null);
        }
      },
      error: () => {},
    });
  }

  submit() {
    const id = this.assignment()?.id;
    if (!id) return;
    this.submitError.set(null);

    this.submissionService
      .submit(id, { content: this.content() })
      .subscribe({
        next: (sub) => {
          this.mySubmission.set(sub);
          this.content.set('');
        },
        error: (err) => {
          // 400 内容校验失败 / 409 重复提交或已截止，分别给出可操作提示
          this.submitError.set(mapFormError(err, 'submitAssignment'));
        },
      });
  }

  /** 教师可见删除入口（所有教师均可删除任意作业） */
  canDelete(): boolean {
    return this.auth.isTeacher() && !!this.assignment();
  }

  openDeleteConfirm(): void {
    if (!this.canDelete()) return;
    this.deleteError.set(null);
    this.showDeleteConfirm.set(true);
    // 在 Angular 完成对话框渲染后聚焦，避免 setTimeout 早于 DOM 生成
    afterNextRender(() => {
      document.getElementById('confirm-delete-btn')?.focus();
    }, { injector: this.injector });
  }

  cancelDelete(): void {
    if (this.deleting()) return;
    this.showDeleteConfirm.set(false);
    this.deleteError.set(null);
  }

  confirmDelete(): void {
    const id = this.assignment()?.id;
    if (!id || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set(null);

    this.assignmentService.delete(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.showDeleteConfirm.set(false);
        this.router.navigate(['/assignments']);
      },
      error: (err) => {
        this.deleting.set(false);
        this.deleteError.set(mapFormError(err, 'deleteAssignment'));
      },
    });
  }

  /** 对话框内 Tab 焦点循环，避免焦点落到背景页面 */
  trapFocus(event: Event): void {
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.modal-dialog button:not([disabled])'),
    );
    if (buttons.length === 0) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const shiftKey = (event as KeyboardEvent).shiftKey;
    if (shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleString('zh-CN');
  }

  getStatusText(status: string): string {
    return { draft: '草稿', active: '进行中', closed: '已截止' }[status] ?? status;
  }

  getBadgeClass(status: string): string {
    return { draft: 'badge-pending', active: 'badge-active', closed: 'badge-closed' }[status] ?? 'badge-pending';
  }
}
