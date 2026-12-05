import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, createLoginDraftStore } from './loginDraft';

describe('loginDraft', () => {
  it('giữ chữ đã gõ qua lần dựng lại (người đăng ký mới nghe vẫn thấy cùng bản nháp)', () => {
    const store = createLoginDraftStore();
    store.set({ username: 'abc', password: 'secretpw1', mode: 'register', showPassword: true });
    let seen = 0;
    const off = store.subscribe(() => { seen += 1; });
    off(); // mô phỏng unmount
    const off2 = store.subscribe(() => { seen += 1; }); // mount lại
    expect(store.get()).toMatchObject({ username: 'abc', password: 'secretpw1', mode: 'register', showPassword: true });
    store.set({ username: 'abcd' });
    expect(seen).toBe(1);
    off2();
  });

  it('xoá sạch (cả mật khẩu và showPassword) khi auth thành authenticated', () => {
    const store = createLoginDraftStore();
    store.set({ username: 'u', password: 'p', showPassword: true });
    store.onAuthStatus('authenticated');
    expect(store.get()).toEqual(EMPTY_DRAFT);
  });

  it('xoá khi rời authenticated (đăng xuất / hết phiên) nhưng không xoá khi anonymous → authenticating', () => {
    const store = createLoginDraftStore();
    store.onAuthStatus('anonymous');
    store.set({ username: 'u', password: 'p' });
    store.onAuthStatus('authenticating');
    expect(store.get().password).toBe('p');
    store.onAuthStatus('authenticated');
    store.set({ password: 'later' });
    store.onAuthStatus('anonymous');
    expect(store.get()).toEqual(EMPTY_DRAFT);
  });

  it('đồng hồ khoá suy ra từ mốc hết hạn và tiếp tục qua lần dựng lại', () => {
    const store = createLoginDraftStore();
    store.startCooldown(3, 1000);
    expect(store.cooldownRemaining(1000)).toBe(3);
    expect(store.cooldownRemaining(2200)).toBe(2);
    expect(store.cooldownRemaining(4000)).toBe(0);
    expect(store.cooldownRemaining(9000)).toBe(0);
    store.startCooldown(3, 9000); // phản hồi giới hạn mới → khoá mới
    expect(store.cooldownRemaining(9000)).toBe(3);
  });

  it('reset xoá cả khoá', () => {
    const store = createLoginDraftStore();
    store.startCooldown(3, Date.now());
    store.reset();
    expect(store.cooldownRemaining()).toBe(0);
  });
});
