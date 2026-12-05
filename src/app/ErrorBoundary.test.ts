import { describe, expect, it } from 'vitest';
import { shouldResetBoundary } from './ErrorBoundary';

describe('shouldResetBoundary', () => {
  it('chỉ đặt lại khi đang lỗi VÀ khoá đổi', () => {
    expect(shouldResetBoundary(true, '#/roster', '#/')).toBe(true);
    expect(shouldResetBoundary(true, '#/roster', '#/roster')).toBe(false);
    expect(shouldResetBoundary(false, '#/roster', '#/')).toBe(false);
  });
});
