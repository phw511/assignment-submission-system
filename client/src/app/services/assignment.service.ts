import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type {
  Assignment,
  CreateAssignmentDto,
  UpdateAssignmentDto,
  AssignmentStatus,
  ApiError,
} from '../models';

type RequestState = 'idle' | 'loading' | 'success' | 'error';

@Injectable({ providedIn: 'root' })
export class AssignmentService {
  private apiUrl = '/api/assignments';

  // 四种请求状态
  private _state = signal<RequestState>('idle');
  private _assignments = signal<Assignment[]>([]);
  private _error = signal<string | null>(null);

  readonly state = this._state.asReadonly();
  readonly assignments = this._assignments.asReadonly();
  readonly error = this._error.asReadonly();
  readonly loading = signal(false);

  constructor(private http: HttpClient) {}

  /**
   * 加载作业列表
   * 支持四种 UI 状态：loading / success / empty / error
   */
  load(status?: AssignmentStatus): void {
    this._state.set('loading');
    this._error.set(null);

    const params = status ? { params: { status } } : {};
    this.http.get<Assignment[]>(this.apiUrl, params).subscribe({
      next: (data) => {
        this._assignments.set(data);
        this._state.set(data.length > 0 ? 'success' : 'success'); // empty 由组件判断
      },
      error: (err) => {
        this._error.set(err.error?.message ?? '加载失败');
        this._state.set('error');
      },
    });
  }

  getById(id: number) {
    return this.http.get<Assignment>(`${this.apiUrl}/${id}`);
  }

  create(dto: CreateAssignmentDto) {
    this.loading.set(true);
    return this.http.post<Assignment>(this.apiUrl, dto);
  }

  update(id: number, dto: UpdateAssignmentDto) {
    return this.http.put<Assignment>(`${this.apiUrl}/${id}`, dto);
  }

  delete(id: number) {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  /** 清空状态 */
  reset() {
    this._state.set('idle');
    this._assignments.set([]);
    this._error.set(null);
  }
}
