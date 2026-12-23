import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import type { LoginDto, UserWithToken, User } from '../models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private apiUrl = '/api/auth';

  // Signals - 响应式状态管理
  private _currentUser = signal<UserWithToken | null>(this.loadFromStorage());
  private _loading = signal(false);
  private _error = signal<string | null>(null);

  // 只读 signal（供组件消费）
  readonly currentUser = this._currentUser.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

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
      next: (result) => {
        this._currentUser.set(result);
        localStorage.setItem('currentUser', JSON.stringify(result));
        this._loading.set(false);
        this.router.navigate(['/assignments']);
      },
      error: (err) => {
        this._error.set(err.error?.message ?? '登录失败');
        this._loading.set(false);
      },
    });
  }

  logout(): void {
    this._currentUser.set(null);
    localStorage.removeItem('currentUser');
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
