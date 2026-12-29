import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/** 防止页面并发多个请求同时 401 时重复跳转登录页 */
let redirectingToLogin = false;

/**
 * HTTP 拦截器 - 自动附加 JWT Token，并在令牌失效时清理会话
 * 所有 /api 请求自动携带 Authorization: Bearer <token>；
 * 若后端返回 401（认证令牌无效或已过期），清除本地登录态并跳回登录页提示重新登录。
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // 拦截器函数同步执行时处于注入上下文，需在此取得依赖；catchError 回调是异步阶段，不能再 inject()
  const auth = inject(AuthService);
  const router = inject(Router);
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

  // 没有 token 或不是 API 请求：原样放行
  if (!token || !req.url.startsWith('/api')) {
    return next(req);
  }

  const authReq = req.clone({
    setHeaders: { Authorization: `Bearer ${token}` },
  });

  // 登录/注册接口的 401 属于业务错误（如密码错误），交给组件展示，不做自动登出
  const isAuthEndpoint = req.url.startsWith('/api/auth/');

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !isAuthEndpoint && !redirectingToLogin) {
        redirectingToLogin = true;
        auth.clearSession();
        router
          .navigate(['/login'], { queryParams: { expired: '1' }, replaceUrl: true })
          .finally(() => {
            redirectingToLogin = false;
          });
      }
      return throwError(() => err);
    }),
  );
};