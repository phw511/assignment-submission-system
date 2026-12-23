import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AssignmentService } from '../../services/assignment.service';
import { mapFormError, type FormErrorInfo } from '../../utils/form-error.util';

@Component({
  selector: 'app-assignment-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <a routerLink="/assignments" class="back-link">
      &larr; 返回列表
    </a>

    <div class="page-header">
      <h1 class="page-title">发布作业</h1>
    </div>

    <div class="card" style="max-width: 640px;">
      @if (error(); as err) {
        <div class="error-box" role="alert" aria-live="assertive" id="form-error" [attr.data-error-status]="err.status">
          <span class="error-box-icon" aria-hidden="true">&#9888;</span>
          <div>
            <div class="font-bold">{{ err.message }}</div>
            <div class="text-sm mt-sm">{{ err.hint }}</div>
          </div>
        </div>
      }

      <form (ngSubmit)="onSubmit()" novalidate>
        <div class="form-group">
          <label class="form-label" for="title">
            作业标题 <span class="required" aria-hidden="true">*</span>
          </label>
          <input
            type="text"
            id="title"
            name="title"
            class="form-control"
            [(ngModel)]="title"
            placeholder="请输入作业标题（1-100字）"
            maxlength="100"
            [attr.aria-invalid]="error()?.status === 400"
            [attr.aria-describedby]="error() ? 'form-error' : null"
            required
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="description">
            作业要求 <span class="required" aria-hidden="true">*</span>
          </label>
          <textarea
            id="description"
            name="description"
            class="form-control"
            rows="6"
            [(ngModel)]="description"
            placeholder="请输入作业要求描述..."
            maxlength="2000"
            [attr.aria-invalid]="error()?.status === 400"
            [attr.aria-describedby]="error() ? 'form-error' : null"
            required
          ></textarea>
        </div>

        <div class="form-group">
          <label class="form-label" for="deadline">
            截止时间 <span class="required" aria-hidden="true">*</span>
          </label>
          <input
            type="datetime-local"
            id="deadline"
            name="deadline"
            class="form-control"
            [(ngModel)]="deadline"
            [attr.aria-invalid]="error()?.status === 400"
            [attr.aria-describedby]="error() ? 'form-error' : null"
            required
          />
        </div>

        <div class="form-actions">
          <button
            type="submit"
            class="btn btn-primary"
            [disabled]="!canSubmit()"
          >
            @if (submitting()) {
              <span style="animation: spin 0.8s linear infinite; display: inline-block;" aria-hidden="true">&#9696;</span>
            }
            {{ submitting() ? '发布中...' : '发布作业' }}
          </button>
          <a routerLink="/assignments" class="btn btn-ghost">取消</a>
        </div>
      </form>
    </div>
  `,
})
export class AssignmentFormComponent {
  private assignmentService = inject(AssignmentService);
  private router = inject(Router);

  title = signal('');
  description = signal('');
  deadline = signal('');
  submitting = signal(false);
  error = signal<FormErrorInfo | null>(null);

  /** 前端基础校验（后端 Schema + 业务校验仍会再次检查） */
  canSubmit(): boolean {
    const deadline = new Date(this.deadline());
    return this.title().trim().length > 0 &&
           this.description().trim().length > 0 &&
           this.deadline().length > 0 &&
           !Number.isNaN(deadline.getTime()) &&
           deadline.getTime() > Date.now() &&
           !this.submitting();
  }

  onSubmit() {
    this.submitting.set(true);
    this.error.set(null);

    // 将 datetime-local 转换为 ISO 8601
    const isoDeadline = new Date(this.deadline()).toISOString();

    this.assignmentService
      .create({
        title: this.title(),
        description: this.description(),
        deadline: isoDeadline,
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.assignmentService.loading.set(false);
          this.router.navigate(['/assignments']);
        },
        error: (err) => {
          // 201 走 next；400 校验失败 / 409 状态冲突分别提示
          this.error.set(mapFormError(err, 'createAssignment'));
          this.submitting.set(false);
          this.assignmentService.loading.set(false);
        },
      });
  }
}
