import { describe, expect, it } from 'vitest';
import { RATE_LIMIT_LOCK_SECONDS, canRetry, focusFieldFor, locksSubmit, validateCredentials } from './logic';

describe('validateCredentials', () => {
  it('thiếu trường → fieldRequired ở cả hai chế độ', () => {
    for (const mode of ['login', 'register'] as const) {
      expect(validateCredentials(mode, '', '')).toBe('fieldRequired');
      expect(validateCredentials(mode, 'abc', '')).toBe('fieldRequired');
      expect(validateCredentials(mode, '', 'matkhau123')).toBe('fieldRequired');
    }
  });
  it('đăng nhập không kiểm định dạng', () => {
    expect(validateCredentials('login', 'a', 'b')).toBeNull();
    expect(validateCredentials('login', 'tên có dấu', '1')).toBeNull();
  });
  it('đăng ký: độ dài username biên 3 và 20', () => {
    expect(validateCredentials('register', 'ab', 'matkhau123')).toBe('usernameInvalid');
    expect(validateCredentials('register', 'abc', 'matkhau123')).toBeNull();
    expect(validateCredentials('register', 'a'.repeat(20), 'matkhau123')).toBeNull();
    expect(validateCredentials('register', 'a'.repeat(21), 'matkhau123')).toBe('usernameInvalid');
  });
  it('đăng ký: ký tự có dấu, khoảng trắng, ký tự đặc biệt không hợp lệ', () => {
    expect(validateCredentials('register', 'quân123', 'matkhau123')).toBe('usernameInvalid');
    expect(validateCredentials('register', 'ab cd', 'matkhau123')).toBe('usernameInvalid');
    expect(validateCredentials('register', ' abc', 'matkhau123')).toBe('usernameInvalid');
    expect(validateCredentials('register', 'ab-cd', 'matkhau123')).toBe('usernameInvalid');
    expect(validateCredentials('register', 'Ab_09', 'matkhau123')).toBeNull();
  });
  it('đăng ký: mật khẩu biên 8', () => {
    expect(validateCredentials('register', 'abc', '1234567')).toBe('passwordTooShort');
    expect(validateCredentials('register', 'abc', '12345678')).toBeNull();
    expect(validateCredentials('register', 'abc', '       a')).toBeNull();
  });
  it('username sai được báo trước mật khẩu ngắn', () => {
    expect(validateCredentials('register', 'a!', '1')).toBe('usernameInvalid');
  });
});

describe('focusFieldFor', () => {
  it('lỗi tên → username', () => {
    expect(focusFieldFor('usernameInvalid')).toBe('username');
    expect(focusFieldFor('usernameTaken')).toBe('username');
  });
  it('lỗi mật khẩu → password', () => {
    expect(focusFieldFor('passwordTooShort')).toBe('password');
    expect(focusFieldFor('invalidCredentials')).toBe('password');
  });
  it('mã khác → null', () => {
    expect(focusFieldFor('network')).toBeNull();
    expect(focusFieldFor('fieldRequired')).toBeNull();
  });
});

describe('canRetry', () => {
  it('network/internal/saveFailed thử lại được', () => {
    for (const code of ['network', 'internal', 'saveFailed']) expect(canRetry(code)).toBe(true);
  });
  it('mã khác và rỗng thì không', () => {
    for (const code of ['rateLimited', 'invalidCredentials', 'usernameTaken', '']) expect(canRetry(code)).toBe(false);
    expect(canRetry(null)).toBe(false);
    expect(canRetry(undefined)).toBe(false);
  });
});

describe('rateLimited', () => {
  it('khoá nút gửi 3 giây', () => {
    expect(RATE_LIMIT_LOCK_SECONDS).toBe(3);
    expect(locksSubmit('rateLimited')).toBe(true);
    expect(locksSubmit('network')).toBe(false);
    expect(locksSubmit(null)).toBe(false);
  });
});
