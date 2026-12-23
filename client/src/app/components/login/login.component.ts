import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div style="max-width: 380px; margin: var(--space-2xl) auto;">
      <div class="card" style="padding: var(--space-xl); box-shadow: var(--shadow-lg);">

        <div class="text-center mb-0" style="margin-bottom: var(--space-xl);">
          <div style="font-size: 2.5rem; margin-bottom: var(--space-sm);">&#128218;</div>
          <h2 style="font-size: 1.4rem; font-weight: 700;">作业提交系统</h2>
          <p class="text-muted text-sm" style="margin-top: var(--space-xs);">请登录以继续</p>
        </div>

        @if (auth.error()) {
          <div class="error-box">
            <span class="error-box-icon">&#9888;</span>
            <span>{{ auth.error() }}</span>
          </div>
        }

        <div class="form-group">
          <label class="form-label" for="username">用户名</label>
          <input
            type="text"
            id="username"
            class="form-control"
            [(ngModel)]="username"
            placeholder="输入用户名"
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="password">密码</label>
          <input
            type="password"
            id="password"
            class="form-control"
            [(ngModel)]="password"
            placeholder="输入密码"
            (keyup.enter)="onSubmit()"
          />
        </div>

        <button
          class="btn btn-primary btn-block"
          (click)="onSubmit()"
          [disabled]="auth.loading()"
        >
          @if (auth.loading()) {
            <span class="state-icon" style="font-size: 1rem; animation: spin 0.8s linear infinite; display: inline-block;">&#9696;</span>
          }
          {{ auth.loading() ? '登录中...' : '登录' }}
        </button>

        <div class="info-box">
          <div class="info-box-title">&#128161; 测试账号</div>
          <div>教师 <code>teacher</code> / <code>123456</code></div>
          <div>学生 <code>student</code> / <code>123456</code></div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  auth = inject(AuthService);
  username = signal('');
  password = signal('');

  onSubmit() {
    this.auth.login({
      username: this.username(),
      password: this.password(),
    });
  }
}
