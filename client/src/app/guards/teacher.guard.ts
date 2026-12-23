import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * 教师角色路由守卫
 * - 未登录 → 重定向到登录页
 * - 已登录但非教师 → 重定向到作业列表
 *
 * 使用函数式守卫（Angular 19 推荐）
 */
export const teacherGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isLoggedIn()) {
    router.navigate(['/login']);
    return false;
  }

  if (!auth.isTeacher()) {
    router.navigate(['/assignments']);
    return false;
  }

  return true;
};
