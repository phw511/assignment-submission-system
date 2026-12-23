import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AssignmentService } from '../../services/assignment.service';

@Component({
  selector: 'app-assignment-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <a routerLink="/assignments" class="back-link">
      &larr; 返回列表
    </a>

    <div class="page-header">
      <h2 class="page-title">发布作业</h2>
    </div>

    <div class="card" style="max-width: 640px;">
      @if (error()) {
        <div class="error-box">
          <span class="error-box-icon">&#9888;</span>
          <span>{{ error() }}</span>
        </div>
      }

      <div class="form-group">
        <label class="form-label" for="title">
          作业标题 <span class="required">*</span>
        </label>
        <input
          type="text"
          id="title"
          class="form-control"
          [(ngModel)]="title"
          placeholder="请输入作业标题（1-100字）"
          maxlength="100"
        />
      </div>

      <div class="form-group">
        <label class="form-label" for="description">
          作业要求 <span class="required">*</span>
        </label>
        <textarea
          id="description"
          class="form-control"
          rows="6"
          [(ngModel)]="description"
          placeholder="请输入作业要求描述..."
          maxlength="2000"
        ></textarea>
      </div>

      <div class="form-group">
        <label class="form-label" for="deadline">
          截止时间 <span class="required">*</span>
        </label>
        <input
          type="datetime-local"
          id="deadline"
          class="form-control"
          [(ngModel)]="deadline"
        />
      </div>

      <div style="display: flex; gap: var(--space-md); margin-top: var(--space-xl);">
        <button
          class="btn btn-primary"
          (click)="onSubmit()"
          [disabled]="!canSubmit()"
        >
          @if (submitting()) {
            <span style="animation: spin 0.8s linear infinite; display: inline-block;">&#9696;</span>
          }
          {{ submitting() ? '发布中...' : '发布作业' }}
        </button>
        <a routerLink="/assignments" class="btn btn-ghost">取消</a>
      </div>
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
  error = signal<string | null>(null);

  canSubmit(): boolean {
    return this.title().trim().length > 0 &&
           this.description().trim().length > 0 &&
           this.deadline().length > 0 &&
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
          this.router.navigate(['/assignments']);
        },
        error: (err) => {
          this.error.set(err.error?.message ?? '发布失败');
          this.submitting.set(false);
        },
      });
  }
}
