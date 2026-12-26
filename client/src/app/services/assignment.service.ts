import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type {
  Assignment,
  CreateAssignmentDto,
  UpdateAssignmentDto,
  AssignmentStatus,
  ApiError,
} from '../models';

/** 请求状态：idle（未发起）/ loading / success / empty（请求成功但列表为空）/ error */
export type RequestState = 'idle' | 'loading' | 'success' | 'empty' | 'error';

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
        // 请求成功但无数据 → empty 状态；有数据 → success 状态
        this._state.set(data.length > 0 ? 'success' : 'empty');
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
