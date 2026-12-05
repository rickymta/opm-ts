import type { LocaleId } from '../_shared/platform';

/** Máy trạng thái hộp xác nhận hai bước cho "Đặt lại hồ sơ". */
export type ResetStep = 0 | 1 | 2;
export type ResetAction = 'open' | 'confirm' | 'cancel' | 'finish';

export interface ResetTransition {
  step: ResetStep;
  /** true chỉ khi vừa xác nhận ở bước 2 → được phép gọi lệnh reset. */
  execute: boolean;
}

/**
 * `busy` = lệnh reset đang chạy: giữ nguyên bước, không huỷ, không gửi lại.
 * `finish` = lệnh đã có kết quả → đóng hộp.
 */
export function resetStep(step: ResetStep, action: ResetAction, busy = false): ResetTransition {
  if (action === 'finish') return { step: 0, execute: false };
  if (busy) return { step, execute: false };
  if (action === 'cancel') return { step: 0, execute: false };
  if (action === 'open') return { step: step === 0 ? 1 : step, execute: false };
  // confirm
  if (step === 1) return { step: 2, execute: false };
  if (step === 2) return { step: 2, execute: true };
  return { step: 0, execute: false };
}

/** Tốc độ trận hợp lệ (đọc từ select). */
export function parseBattleSpeed(value: string): 'normal' | 'fast' {
  return value === 'fast' ? 'fast' : 'normal';
}

export function parseReducedMotion(value: string): 'system' | 'on' | 'off' {
  return value === 'on' || value === 'off' ? value : 'system';
}

/** Âm lượng 0..1 ↔ phần trăm 0..100. */
export function volumeToPercent(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.max(0, Math.min(100, Math.round(volume * 100)));
}

/**
 * Bảng tên ngôn ngữ. Kiểu `Record<LocaleId, …>` buộc bổ sung khi `LocaleId` có thêm mã
 * → danh sách luôn khớp năng lực thật của `src/i18n`.
 */
export const LOCALE_NAME_KEYS: Record<LocaleId, string> = { vi: 'settings.language.name.vi' };

export function availableLocales(): LocaleId[] {
  return Object.keys(LOCALE_NAME_KEYS) as LocaleId[];
}

export interface LocaleOption {
  id: LocaleId;
  nameKey: string;
}

export function localeOptions(): LocaleOption[] {
  return availableLocales().map((id) => ({ id, nameKey: LOCALE_NAME_KEYS[id] }));
}

/** Chỉ đổi được khi có từ hai ngôn ngữ trở lên. */
export function canChangeLocale(): boolean {
  return availableLocales().length > 1;
}

/** Chuỗi từ select → mã hợp lệ, hoặc null. */
export function parseLocale(value: string): LocaleId | null {
  return availableLocales().find((id) => id === value) ?? null;
}
