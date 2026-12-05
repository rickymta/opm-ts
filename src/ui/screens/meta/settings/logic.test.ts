import { describe, expect, it } from 'vitest';
import {
  LOCALE_NAME_KEYS,
  availableLocales,
  canChangeLocale,
  localeOptions,
  parseLocale,
  parseBattleSpeed, parseReducedMotion, resetStep, volumeToPercent,
} from './logic';
import type { ResetAction, ResetStep } from './logic';

describe('resetStep', () => {
  it('mở → bước 1, chưa chạy lệnh', () => {
    expect(resetStep(0, 'open')).toEqual({ step: 1, execute: false });
  });
  it('xác nhận bước 1 → bước 2, chưa chạy lệnh', () => {
    expect(resetStep(1, 'confirm')).toEqual({ step: 2, execute: false });
  });
  it('chỉ bước 2 xác nhận mới chạy lệnh và GIỮ bước 2', () => {
    expect(resetStep(2, 'confirm')).toEqual({ step: 2, execute: true });
  });
  it('đang busy: giữ bước, không huỷ, không gửi lại', () => {
    expect(resetStep(2, 'cancel', true)).toEqual({ step: 2, execute: false });
    expect(resetStep(2, 'confirm', true)).toEqual({ step: 2, execute: false });
  });
  it('finish đóng hộp', () => {
    expect(resetStep(2, 'finish', true)).toEqual({ step: 0, execute: false });
  });
  it('xác nhận khi đang đóng không làm gì', () => {
    expect(resetStep(0, 'confirm')).toEqual({ step: 0, execute: false });
  });
  it('huỷ ở bất kỳ bước nào về 0', () => {
    for (const s of [0, 1, 2] as ResetStep[]) expect(resetStep(s, 'cancel')).toEqual({ step: 0, execute: false });
  });
  it('không đường nào tới execute nếu chưa qua cả hai lần xác nhận', () => {
    const actions: ResetAction[] = ['open', 'confirm', 'cancel', 'finish'];
    const walk = (step: ResetStep, confirms: number, depth: number): void => {
      if (depth === 0) return;
      for (const a of actions) {
        const r = resetStep(step, a);
        const c = a === 'confirm' && step !== 0 ? confirms + 1 : confirms;
        if (r.execute) expect(c).toBeGreaterThanOrEqual(2);
        walk(r.step, a === 'cancel' || a === 'finish' ? 0 : c, depth - 1);
      }
    };
    walk(0, 0, 6);
  });
});

describe('parse + volume', () => {
  it('parseBattleSpeed', () => {
    expect(parseBattleSpeed('fast')).toBe('fast');
    expect(parseBattleSpeed('x')).toBe('normal');
  });
  it('parseReducedMotion', () => {
    expect(parseReducedMotion('on')).toBe('on');
    expect(parseReducedMotion('off')).toBe('off');
    expect(parseReducedMotion('zzz')).toBe('system');
  });
  it('volumeToPercent', () => {
    expect(volumeToPercent(0.5)).toBe(50);
    expect(volumeToPercent(1.4)).toBe(100);
    expect(volumeToPercent(-1)).toBe(0);
    expect(volumeToPercent(Number.NaN)).toBe(0);
  });
});

describe('ngôn ngữ', () => {
  it('availableLocales = các khoá của bảng tên', () => {
    expect(availableLocales()).toEqual(Object.keys(LOCALE_NAME_KEYS));
    expect(availableLocales()).toContain('vi');
  });
  it('localeOptions kèm khoá tên', () => {
    expect(localeOptions()).toEqual([{ id: 'vi', nameKey: 'settings.language.name.vi' }]);
  });
  it('chỉ một ngôn ngữ → không đổi được', () => {
    expect(canChangeLocale()).toBe(availableLocales().length > 1);
  });
  it('parseLocale', () => {
    expect(parseLocale('vi')).toBe('vi');
    expect(parseLocale('xx')).toBeNull();
  });
});
