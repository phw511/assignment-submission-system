import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type {
  Assignment,
  AssignmentSort,
  CreateAssignmentDto,
  UpdateAssignmentDto,
  AssignmentStatus,
  PaginatedResponse,
} from '../models';

/** 请求状态：idle（未发起）/ loading / success / empty（请求成功但列表为空）/ error */
export type RequestState = 'idle' | 'loading' | 'success' | 'empty' | 'error';

export interface LoadOptions {
  page?: number;
  keyword?: string;
  sort?: AssignmentSort;
  pageSize?: number;
  status?: AssignmentStatus;
}

@Injectable({ providedIn: 'root' })
export class AssignmentService {
  private apiUrl = '/api/assignments';

  // 四种请求状态
  private _state = signal<RequestState>('idle');
  private _assignments = signal<Assignment[]>([]);
  private _error = signal<string | null>(null);

  // 分页 / 排序 / 关键词（与后端查询参数一一对应）
  private _total = signal(0);
  private _page = signal(1);
  private _pageSize = signal(10);
  private _sort = signal<AssignmentSort>('created_desc');
  private _keyword = signal('');

  readonly state = this._state.asReadonly();
  readonly assignments = this._assignments.asReadonly();
  readonly error = this._error.asReadonly();
  readonly total = this._total.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly sort = this._sort.asReadonly();
  readonly keyword = this._keyword.asReadonly();
  readonly loading = signal(false);

  /** 总页数：computed 派生，total 或 pageSize 变化时自动更新 */
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this._total() / this._pageSize())),
  );

  /** 请求序号：只接收最后一次请求的响应，避免快速输入/翻页时旧响应覆盖新结果 */
  private requestSeq = 0;

  constructor(private http: HttpClient) {}

  /**
   * 加载作业列表（服务端分页 + 排序 + 关键词检索）
   * 不传的选项沿用当前状态；返回 { data, total, page, pageSize }
   */
  load(options: LoadOptions = {}): void {
    const page = options.page ?? this._page();
    const keyword = options.keyword ?? this._keyword();
    const sort = options.sort ?? this._sort();
    const pageSize = options.pageSize ?? this._pageSize();

    this._page.set(page);
    this._keyword.set(keyword);
    this._sort.set(sort);
    this._pageSize.set(pageSize);

    this._state.set('loading');
    this._error.set(null);

    const params: Record<string, string | number> = { page, pageSize, sort };
    const trimmed = keyword.trim();
    if (trimmed) params['keyword'] = trimmed;
    if (options.status) params['status'] = options.status;

    const seq = ++this.requestSeq;
    this.http.get<PaginatedResponse<Assignment>>(this.apiUrl, { params }).subscribe({
      next: (res) => {
        if (seq !== this.requestSeq) return;
        this._assignments.set(res.data);
        this._total.set(res.total);
        this._page.set(res.page);
        this._pageSize.set(res.pageSize);
        // 关键词无命中 → success 状态（total 为 0），由模板 @empty 渲染「未找到匹配的作业」；
        // 未带关键词且总数为 0 → empty 状态，渲染「暂无作业」。
        this._state.set(res.total > 0 || trimmed.length > 0 ? 'success' : 'empty');
      },
      error: (err) => {
        if (seq !== this.requestSeq) return;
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

  /** 清空状态（回到默认分页与排序） */
  reset() {
    this.requestSeq++;
    this._state.set('idle');
    this._assignments.set([]);
    this._error.set(null);
    this._total.set(0);
    this._page.set(1);
    this._pageSize.set(10);
    this._sort.set('created_desc');
    this._keyword.set('');
  }
}