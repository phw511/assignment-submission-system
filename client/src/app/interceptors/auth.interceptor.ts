import { HttpInterceptorFn } from '@angular/common/http';

/**
 * HTTP 拦截器 - 自动附加 JWT Token
 * 所有 /api 请求自动携带 Authorization: Bearer <token>
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // 从 localStorage 读取 token
  const stored = localStorage.getItem('currentUser');
  let token: string | null = null;

  if (stored) {
    try {
      token = (JSON.parse(stored) as { token?: string }).token ?? null;
    } catch {
      token = null;
    }
  }

  // 如果有 token 且是 API 请求，附加到 header
  if (token && req.url.startsWith('/api')) {
    const authReq = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    });
    return next(authReq);
  }

  return next(req);
};
