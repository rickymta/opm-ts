/** Kiểm tra sơ bộ phía client cho form đăng nhập/đăng ký (server vẫn là nơi quyết định). */
export type AuthMode = 'login' | 'register';
export type CredentialIssue = 'fieldRequired' | 'usernameInvalid' | 'passwordTooShort';

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
export const PASSWORD_MIN_LENGTH = 8;

export function validateCredentials(mode: AuthMode, username: string, password: string): CredentialIssue | null {
  if (username.length === 0 || password.length === 0) return 'fieldRequired';
  if (mode === 'register') {
    if (!USERNAME_PATTERN.test(username)) return 'usernameInvalid';
    if (password.length < PASSWORD_MIN_LENGTH) return 'passwordTooShort';
  }
  return null;
}

export type FieldName = 'username' | 'password';

/** Trường nhận focus theo mã lỗi (cục bộ hoặc từ máy chủ). */
export function focusFieldFor(code: string): FieldName | null {
  if (code === 'usernameInvalid' || code === 'usernameTaken') return 'username';
  if (code === 'passwordTooShort' || code === 'invalidCredentials') return 'password';
  return null;
}

/** Mã lỗi cho phép nút "Thử lại" trong vùng lỗi của form. */
export function canRetry(code: string | null | undefined): boolean {
  return code === 'network' || code === 'internal' || code === 'saveFailed';
}

/** Số giây khoá nút gửi sau lỗi `rateLimited`. */
export const RATE_LIMIT_LOCK_SECONDS = 3;

/** Lỗi này có khoá nút gửi tạm thời không. */
export function locksSubmit(code: string | null | undefined): boolean {
  return code === 'rateLimited';
}
