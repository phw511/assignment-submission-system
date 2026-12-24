import { Component, computed, inject, signal, type WritableSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import type { UserRole } from '../../models';

/**
 * 注册页
 *
 * 与登录页保持同一套信号式写法：表单字段用 signal 承载，校验结果用 computed 派生。
 * 服务端错误按状态码分状态展示（400 参数校验 / 409 用户名冲突 / 403 邀请码错误），
 * 与第五章实践 6 的「表单分状态错误处理」保持一致。
 */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="register-page" aria-labelledby="register-title"
      style="max-width: 420px; margin: var(--space-2xl) auto;">
      <div class="card" style="padding: var(--space-xl); box-shadow: var(--shadow-lg);">

        <div class="text-center mb-0" style="margin-bottom: var(--space-xl);">
          <div style="font-size: 2.5rem; margin-bottom: var(--space-sm);" aria-hidden="true">&#128221;</div>
          <h1 id="register-title" style="font-size: 1.4rem; font-weight: 700;">注册账号</h1>
          <p class="text-muted text-sm" style="margin-top: var(--space-xs);">
            学生可直接注册；教师账号需邀请码
          </p>
        </div>

        @if (auth.registerError(); as err) {
          <div class="error-box" role="alert" aria-live="assertive">
            <span class="error-box-icon" aria-hidden="true">&#9888;</span>
            <span>
              <span class="font-bold">{{ err.message }}</span>
              <span class="text-sm" style="display: block; margin-top: var(--space-xs);">
                {{ err.hint }}
              </span>
              <span class="text-sm text-muted" style="display: block; margin-top: var(--space-xs);">
                错误码：{{ err.status }} {{ err.code }}
              </span>
            </span>
          </div>
        }

        <form (ngSubmit)="onSubmit()" novalidate>
          <div class="form-group">
            <label class="form-label" for="reg-username">
              用户名 <span class="required" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              id="reg-username"
              name="username"
              class="form-control"
              autocomplete="username"
              [ngModel]="username()" (ngModelChange)="onFieldChange(username, $event)"
              placeholder="3-50 位，登录时使用"
              required
              minlength="3"
              maxlength="50"
              [attr.aria-invalid]="showError(usernameError())"
              [attr.aria-describedby]="showError(usernameError()) ? 'reg-username-error' : null"
            />
            @if (showError(usernameError())) {
              <p id="reg-username-error" class="field-error">{{ usernameError() }}</p>
            }
          </div>

          <div class="form-group">
            <label class="form-label" for="reg-name">
              姓名 <span class="required" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              id="reg-name"
              name="name"
              class="form-control"
              autocomplete="name"
              [ngModel]="name()" (ngModelChange)="onFieldChange(name, $event)"
              placeholder="真实姓名，便于教师核对"
              required
              maxlength="50"
              [attr.aria-invalid]="showError(nameError())"
              [attr.aria-describedby]="showError(nameError()) ? 'reg-name-error' : null"
            />
            @if (showError(nameError())) {
              <p id="reg-name-error" class="field-error">{{ nameError() }}</p>
            }
          </div>

          <div class="form-group">
            <label class="form-label" for="reg-password">
              密码 <span class="required" aria-hidden="true">*</span>
            </label>
            <input
              type="password"
              id="reg-password"
              name="password"
              class="form-control"
              autocomplete="new-password"
              [ngModel]="password()" (ngModelChange)="onFieldChange(password, $event)"
              placeholder="至少 6 位"
              required
              minlength="6"
              maxlength="100"
              [attr.aria-invalid]="showError(passwordError())"
              [attr.aria-describedby]="showError(passwordError()) ? 'reg-password-error' : null"
            />
            @if (showError(passwordError())) {
              <p id="reg-password-error" class="field-error">{{ passwordError() }}</p>
            }
          </div>

          <fieldset class="form-group" style="border: 0; padding: 0; margin: 0 0 var(--space-lg);">
            <legend class="form-label" style="padding: 0;">角色</legend>
            <div style="display: flex; gap: var(--space-lg); margin-top: var(--space-sm);">
              <label style="display: flex; align-items: center; gap: var(--space-xs); cursor: pointer;">
                <input
                  type="radio"
                  name="role"
                  value="student"
                  [checked]="role() === 'student'"
                  (change)="selectRole('student')"
                />
                <span>学生</span>
              </label>
              <label style="display: flex; align-items: center; gap: var(--space-xs); cursor: pointer;">
                <input
                  type="radio"
                  name="role"
                  value="teacher"
                  [checked]="role() === 'teacher'"
                  (change)="selectRole('teacher')"
                />
                <span>教师</span>
              </label>
            </div>
          </fieldset>

          @if (role() === 'teacher') {
            <div class="form-group">
              <label class="form-label" for="reg-invite">
                教师邀请码 <span class="required" aria-hidden="true">*</span>
              </label>
              <input
                type="text"
                id="reg-invite"
                name="inviteCode"
                class="form-control"
                autocomplete="off"
                [ngModel]="inviteCode()" (ngModelChange)="onFieldChange(inviteCode, $event)"
                placeholder="向任课教师索取"
                [attr.aria-invalid]="showError(inviteError())"
                [attr.aria-describedby]="showError(inviteError()) ? 'reg-invite-error' : null"
              />
              @if (showError(inviteError())) {
                <p id="reg-invite-error" class="field-error">{{ inviteError() }}</p>
              }
            </div>
          }

          <button
            type="submit"
            class="btn btn-primary btn-block"
            [disabled]="auth.loading()"
          >
            @if (auth.loading()) {
              <span class="state-icon" style="font-size: 1rem; animation: spin 0.8s linear infinite; display: inline-block;" aria-hidden="true">&#9696;</span>
            }
            {{ auth.loading() ? '注册中...' : '注册并登录' }}
          </button>
        </form>

        <p class="text-center text-sm text-muted" style="margin-top: var(--space-lg);">
          已有账号？<a routerLink="/login">返回登录</a>
        </p>
      </div>
    </section>
  `,
  styles: [`
    .field-error {
      color: var(--color-danger, #c62828);
      font-size: 0.8rem;
      margin-top: var(--space-xs);
    }
  `],
})
export class RegisterComponent {
  auth = inject(AuthService);

  username = signal('');
  name = signal('');
  password = signal('');
  role = signal<UserRole>('student');
  inviteCode = signal('');
  /** 是否已尝试提交过：只有提交过才展示字段级错误，避免用户刚聚焦就报红 */
  submitted = signal(false);

  usernameError = computed(() => {
    const v = this.username().trim();
    if (!v) return '请输入用户名';
    if (v.length < 3) return '用户名至少 3 个字符';
    if (v.length > 50) return '用户名最多 50 个字符';
    return null;
  });

  nameError = computed(() => {
    const v = this.name().trim();
    if (!v) return '请输入姓名';
    if (v.length > 50) return '姓名最多 50 个字符';
    return null;
  });

  passwordError = computed(() => {
    const v = this.password();
    if (!v) return '请输入密码';
    if (v.length < 6) return '密码至少 6 位';
    if (v.length > 100) return '密码最多 100 位';
    return null;
  });

  inviteError = computed(() => {
    if (this.role() !== 'teacher') return null;
    return this.inviteCode().trim() ? null : '教师注册需填写邀请码';
  });

  canSubmit = computed(
    () => !this.usernameError() && !this.nameError() && !this.passwordError() && !this.inviteError(),
  );

  /** 提交过且存在错误时才展示，避免输入过程中的噪声提示 */
  showError(message: string | null): boolean {
    return this.submitted() && message !== null;
  }

  /** 输入变化：写入对应 signal，并复位「已尝试提交」标记 */
  onFieldChange(target: WritableSignal<string>, value: string) {
    target.set(value);
    this.submitted.set(false);
  }

  selectRole(role: UserRole) {
    this.role.set(role);
    this.submitted.set(false);
    if (role === 'student') {
      this.inviteCode.set('');
    }
  }

  onSubmit() {
    this.submitted.set(true);
    if (!this.canSubmit() || this.auth.loading()) {
      return;
    }

    this.auth.register({
      username: this.username().trim(),
      name: this.name().trim(),
      password: this.password(),
      role: this.role(),
      ...(this.role() === 'teacher' ? { invite_code: this.inviteCode().trim() } : {}),
    });
  }
}

