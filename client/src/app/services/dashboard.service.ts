import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { DashboardStats } from '../models';

export type DashboardState = 'idle' | 'loading' | 'success' | 'error';

/** 数据概览服务：加载 GET /api/dashboard/stats（后端按当前登录角色返回不同口径） */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);
  private apiUrl = '/api/dashboard/stats';

  private _state = signal<DashboardState>('idle');
  private _stats = signal<DashboardStats | null>(null);
  private _error = signal<string | null>(null);

  readonly state = this._state.asReadonly();
  readonly stats = this._stats.asReadonly();
  readonly error = this._error.asReadonly();

  load(): void {
    this._state.set('loading');
    this._error.set(null);
    this.http.get<DashboardStats>(this.apiUrl).subscribe({
      next: (stats) => {
        this._stats.set(stats);
        this._state.set('success');
      },
      error: (err) => {
        this._error.set(err.error?.message ?? '加载失败');
        this._state.set('error');
      },
    });
  }
}