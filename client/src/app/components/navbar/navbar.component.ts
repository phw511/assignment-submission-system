import { Component, inject } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink],
  template: `
    <nav class="navbar" aria-label="主导航">
      <div class="navbar-inner">
        <a routerLink="/assignments" class="navbar-brand" aria-label="作业提交系统首页">
          <span class="navbar-brand-icon" aria-hidden="true">&#128218;</span>
          作业提交系统
        </a>

        @if (auth.isLoggedIn()) {
          <div class="navbar-right">
            <span class="navbar-user">
              <span class="navbar-avatar" aria-hidden="true">{{ initial() }}</span>
              <span>当前用户：{{ auth.currentUser()?.name }}</span>
              <span class="navbar-role">
                {{ auth.currentUser()?.role === 'teacher' ? '教师' : '学生' }}
              </span>
            </span>
            @if (auth.isTeacher()) {
              <a routerLink="/assignments/new" class="navbar-link">+ 发布作业</a>
            }
            <button type="button" class="btn-logout" (click)="logout()" aria-label="退出登录">
              退出
            </button>
          </div>
        } @else {
          <div class="navbar-right">
            <a routerLink="/register" class="navbar-link">注册</a>
            <a routerLink="/login" class="navbar-link">登录</a>
          </div>
        }
      </div>
    </nav>
  `,
})
export class NavbarComponent {
  auth = inject(AuthService);
  private router = inject(Router);

  initial(): string {
    const name = this.auth.currentUser()?.name ?? '';
    return name.charAt(0);
  }

  logout() {
    this.auth.logout();
  }
}
