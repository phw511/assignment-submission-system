import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import type { LoginDto, RegisterDto, UserWithToken, User } from '../models';
import { mapFormError, type FormErrorInfo } from '../utils/form-error.util';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private apiUrl = '/api/auth';

  // Signals - 响应式状态管理
  private _currentUser = signal<UserWithToken | null>(this.loadFromStorage());
  private _loading = signal(false);
  private _error = signal<string | null>(null);
  private _registerError = signal<FormErrorInfo | null>(null);

  // 只读 signal（供组件消费）
  readonly currentUser = this._currentUser.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  /** 注册失败的分类信息（400 / 409 / 403 分状态提示） */
  readonly registerError = this._registerError.asReadonly();

  // computed - 派生状态
  readonly isLoggedIn = computed(() => this._currentUser() !== null);
  readonly isTeacher = computed(() => this._currentUser()?.role === 'teacher');
  readonly isStudent = computed(() => this._currentUser()?.role === 'student');
  readonly token = computed(() => this._currentUser()?.token ?? null);

  constructor(private http: HttpClient, private router: Router) {}

  login(dto: LoginDto): void {
    this._loading.set(true);
    this._error.set(null);

    this.http.post<UserWithToken>(`${this.apiUrl}/login`, dto).subscribe({
      next: (result) => this.setSession(result),
      error: (err) => {
        this._error.set(err.error?.message ?? '登录失败');
        this._loading.set(false);
      },
    });
  }

  /** 注册（成功后自动登录并跳转作业列表） */
  register(dto: RegisterDto): void {
    this._loading.set(true);
    this._error.set(null);
    this._registerError.set(null);

    this.http.post<UserWithToken>(`${this.apiUrl}/register`, dto).subscribe({
      next: (result) => {
        this._registerError.set(null);
        this.setSession(result);
      },
      error: (err) => {
        this._registerError.set(mapFormError(err, 'register'));
        this._loading.set(false);
      },
    });
  }

  /** 统一：写入当前用户、持久化、跳转列表 */
  private setSession(result: UserWithToken): void {
    this._currentUser.set(result);
    localStorage.setItem('currentUser', JSON.stringify(result));
    this._loading.set(false);
    this.router.navigate(['/assignments']);
  }

  /** 仅清除本地会话（不跳转）；供 401 拦截器在令牌失效时调用 */
  clearSession(): void {
    this._currentUser.set(null);
    localStorage.removeItem('currentUser');
  }

  logout(): void {
    this.clearSession();
    this.router.navigate(['/login']);
  }

  private loadFromStorage(): UserWithToken | null {
    const stored = localStorage.getItem('currentUser');
    if (stored) {
      try {
        return JSON.parse(stored) as UserWithToken;
      } catch {
        return null;
      }
    }
    return null;
  }
}
