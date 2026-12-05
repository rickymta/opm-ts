import type { FactionId, OnboardingStep } from '../../../../contracts/profile';
import type { ClientErrorCode } from '../_shared/platform';
import { mentorIdFor } from '../_shared/platform';
import type { MentorId } from '../_shared/platform';

/** Màn bắt đầu: màn kế tiếp server chỉ định, không có thì màn đầu của chiến dịch. */
export function pickStartStageId(
  nextStageId: string | null | undefined,
  stages: readonly { id: string }[],
): string | null {
  return nextStageId ?? stages[0]?.id ?? null;
}

export type IntroStep = 'common' | 'faction' | 'mentor' | 'leave';
/** Đích rời màn: trận dở / bố trí đội ở màn bắt đầu / tàu. */
export type LeaveTarget = 'battle' | 'start' | 'hub';

export interface IntroView {
  step: IntroStep;
  /** Người ĐANG NÓI — suy từ phe ĐÃ LƯU, không bao giờ từ lựa chọn xem trước. */
  mentorId: MentorId;
  /** Hồ sơ cũ có tiến độ (chỉ nghe lời chào ngắn của người hướng dẫn phe). */
  returning: boolean;
  leaveTo?: LeaveTarget;
}

interface IntroProfile {
  faction?: FactionId | null;
  onboarding?: OnboardingStep | null;
  tutorial: string;
}

/** Bước hiển thị = mốc `onboarding` đã lưu trên server; thiếu mốc → suy từ phe đã lưu. */
export function introView(
  profile: IntroProfile,
  derived: { campaignProgress: { cleared: number } },
  activeBattleId: string | null | undefined,
): IntroView {
  const cleared = derived.campaignProgress.cleared;
  const mentorId = mentorIdFor(profile);
  const returning = cleared > 0;
  const onboarding: OnboardingStep = profile.onboarding ?? (profile.faction ? 'done' : 'faction');
  switch (onboarding) {
    case 'common':
      return { step: 'common', mentorId, returning };
    case 'faction':
      return { step: 'faction', mentorId, returning };
    case 'mentor':
      return { step: 'mentor', mentorId, returning };
    case 'done': {
      let leaveTo: LeaveTarget = 'hub';
      if (activeBattleId != null) leaveTo = 'battle';
      else if (profile.tutorial === 'battle' && cleared === 0) leaveTo = 'start';
      return { step: 'leave', mentorId, returning, leaveTo };
    }
  }
}

/** Nút bỏ qua: chỉ ở bước common/mentor của hồ sơ mới còn hướng dẫn. */
export function canSkipIntro(view: IntroView, tutorial: string): boolean {
  return (view.step === 'common' || view.step === 'mentor') && !view.returning && tutorial !== 'done';
}

/** Khoá các trang hội thoại liên tiếp từ 1 (dừng ở khoá đầu tiên không có). */
export function dialogKeys(prefix: string, hasKey: (key: string) => boolean, max = 20): string[] {
  const keys: string[] = [];
  for (let n = 1; n <= max; n += 1) {
    const key = `${prefix}.${n}`;
    if (!hasKey(key)) break;
    keys.push(key);
  }
  return keys;
}

/** Trang hợp lệ trong [0, total-1]. */
export function clampPage(page: number, total: number): number {
  return Math.max(0, Math.min(page, Math.max(0, total - 1)));
}

export interface FactionState {
  preview: FactionId | null;
  status: 'idle' | 'sending' | 'error';
  errorCode: ClientErrorCode | null;
}

export type FactionAction =
  | { type: 'preview'; id: FactionId }
  | { type: 'cancel' }
  | { type: 'submit' }
  | { type: 'failed'; code: ClientErrorCode }
  | { type: 'succeeded' };

export const FACTION_INITIAL: FactionState = { preview: null, status: 'idle', errorCode: null };

/**
 * Máy trạng thái chọn phe. Không gửi khi chưa xem trước; đang gửi thì preview/cancel/submit bị bỏ qua;
 * thất bại giữ nguyên lựa chọn đang xem trước; huỷ xoá lỗi; thử lại = `submit` khi đang `error`.
 */
export function factionReducer(state: FactionState, action: FactionAction): FactionState {
  switch (action.type) {
    case 'preview':
      if (state.status === 'sending') return state;
      return { preview: action.id, status: 'idle', errorCode: null };
    case 'cancel':
      if (state.status === 'sending') return state;
      return FACTION_INITIAL;
    case 'submit':
      if (state.status === 'sending' || state.preview === null) return state;
      return { preview: state.preview, status: 'sending', errorCode: null };
    case 'failed':
      if (state.status !== 'sending') return state;
      return { preview: state.preview, status: 'error', errorCode: action.code };
    case 'succeeded':
      if (state.status !== 'sending') return state;
      return { preview: state.preview, status: 'idle', errorCode: null };
  }
}

/** Vị trí mốc tiến trình (0 giới thiệu, 1 chọn phe, 2 người dẫn phe); -1 khi đang rời màn. */
export function progressIndex(step: IntroStep): number {
  switch (step) {
    case 'common':
      return 0;
    case 'faction':
      return 1;
    case 'mentor':
      return 2;
    case 'leave':
      return -1;
  }
}
