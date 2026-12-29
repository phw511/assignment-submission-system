import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="login-page" aria-labelledby="login-title"
      style="max-width: 380px; margin: var(--space-2xl) auto;">
      <div class="card" style="padding: var(--space-xl); box-shadow: var(--shadow-lg);">

        <div class="text-center mb-0" style="margin-bottom: var(--space-xl);">
          <div style="font-size: 2.5rem; margin-bottom: var(--space-sm);" aria-hidden="true">&#128218;</div>
          <h1 id="login-title" style="font-size: 1.4rem; font-weight: 700;">作业提交系统</h1>
          <p class="text-ink-muted text-[0.82rem]" style="margin-top: var(--space-xs);">请登录以继续</p>
        </div>

        @if (sessionExpired) {
          <div class="info-box" role="status" aria-live="polite" style="margin: 0 0 var(--space-md);">
            <span aria-hidden="true">&#9203;</span> 登录已过期，请重新登录。
          </div>
        }

        @if (auth.error()) {
          <div class="error-box" role="alert" aria-live="assertive">
            <span class="error-box-icon" aria-hidden="true">&#9888;</span>
            <span>{{ auth.error() }}</span>
          </div>
        }

        <form (ngSubmit)="onSubmit()" novalidate>
          <div class="form-group">
            <label class="form-label" for="username">用户名</label>
            <input
              type="text"
              id="username"
              name="username"
              class="form-control"
              autocomplete="username"
              [(ngModel)]="username"
              placeholder="输入用户名"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="password">密码</label>
            <input
              type="password"
              id="password"
              name="password"
              class="form-control"
              autocomplete="current-password"
              [(ngModel)]="password"
              placeholder="输入密码"
              required
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary btn-block"
            [disabled]="auth.loading()"
          >
            @if (auth.loading()) {
              <span class="state-icon inline-block animate-spin" style="font-size: 1rem;" aria-hidden="true">&#9696;</span>
            }
            {{ auth.loading() ? '登录中...' : '登录' }}
          </button>
        </form>

        <div class="info-box" aria-label="测试账号说明">
          <div class="info-box-title">&#128161; 测试账号</div>
          <div>教师 <code>teacher</code> / <code>123456</code></div>
          <div>学生 <code>student</code> / <code>123456</code></div>
        </div>

        <p class="text-center text-[0.82rem] text-ink-muted" style="margin-top: var(--space-lg);">
          还没有账号？<a routerLink="/register">注册新账号</a>
        </p>
      </div>
    </section>
  `,
})
export class LoginComponent {
  auth = inject(AuthService);
  /** 由 401 拦截器跳转而来时（/login?expired=1）展示「登录已过期」提示 */
  sessionExpired = inject(ActivatedRoute).snapshot.queryParamMap.has('expired');
  username = signal('');
  password = signal('');

  onSubmit() {
    this.auth.login({
      username: this.username(),
      password: this.password(),
    });
  }
}
