import { describe, expect, it } from 'vitest';
import type { FactionId, OnboardingStep } from '../../../../contracts/profile';
import {
  FACTION_INITIAL,
  canSkipIntro,
  clampPage,
  dialogKeys,
  factionReducer,
  introView,
  progressIndex,
  pickStartStageId,
} from './logic';
import type { FactionAction, FactionState } from './logic';

function prof(onboarding: OnboardingStep, faction: FactionId | null = null, tutorial = 'battle') {
  return { onboarding, faction, tutorial };
}
const fresh = { campaignProgress: { cleared: 0 } };
const old = { campaignProgress: { cleared: 3 } };

describe('introView', () => {
  it('common: Lão Đăng, hồ sơ mới', () => {
    expect(introView(prof('common'), fresh, null)).toEqual({ step: 'common', mentorId: 'mentor_common', returning: false });
  });
  it('faction: vẫn Lão Đăng vì chưa có phe, cả hồ sơ cũ', () => {
    expect(introView(prof('faction'), old, null)).toMatchObject({ step: 'faction', mentorId: 'mentor_common', returning: true });
    expect(introView(prof('faction'), fresh, null)).toMatchObject({ step: 'faction', returning: false });
  });
  it('mentor: người của phe đã lưu; mới/cũ', () => {
    expect(introView(prof('mentor', 'marine'), fresh, null)).toMatchObject({
      step: 'mentor',
      mentorId: 'mentor_marine',
      returning: false,
    });
    expect(introView(prof('mentor', 'pirate', 'done'), old, null)).toMatchObject({
      step: 'mentor',
      mentorId: 'mentor_pirate',
      returning: true,
    });
  });
  it('done: trận dở → battle', () => {
    expect(introView(prof('done', 'marine'), old, 'b1').leaveTo).toBe('battle');
    expect(introView(prof('done', 'marine'), fresh, 'b1').leaveTo).toBe('battle');
  });
  it('done: hồ sơ mới chưa đánh → bố trí màn bắt đầu (tránh vòng lặp với App)', () => {
    expect(introView(prof('done', 'pirate', 'battle'), fresh, null)).toMatchObject({ step: 'leave', leaveTo: 'start' });
  });
  it('done: còn lại → tàu', () => {
    expect(introView(prof('done', 'pirate', 'done'), fresh, null).leaveTo).toBe('hub');
    expect(introView(prof('done', 'pirate', 'levelUp'), old, null).leaveTo).toBe('hub');
    expect(introView(prof('done', 'pirate', 'battle'), old, null).leaveTo).toBe('hub');
  });
  it('hồ sơ thiếu mốc/phe: coi là chưa chọn, giữ tiến độ', () => {
    const p = { tutorial: 'done' } as unknown as Parameters<typeof introView>[0];
    expect(introView(p, old, null)).toMatchObject({ step: 'faction', mentorId: 'mentor_common', returning: true });
  });
  it('bỏ qua hướng dẫn: chỉ ở common/mentor của hồ sơ mới', () => {
    expect(canSkipIntro(introView(prof('common'), fresh, null), 'battle')).toBe(true);
    expect(canSkipIntro(introView(prof('mentor', 'marine'), fresh, null), 'battle')).toBe(true);
    expect(canSkipIntro(introView(prof('faction'), fresh, null), 'battle')).toBe(false);
    expect(canSkipIntro(introView(prof('mentor', 'marine'), old, null), 'battle')).toBe(false);
    expect(canSkipIntro(introView(prof('common'), fresh, null), 'done')).toBe(false);
  });
});

describe('dialogKeys / clampPage / pickStartStageId', () => {
  it('liệt kê trang liên tiếp từ 1, dừng ở chỗ hụt', () => {
    const have = new Set(['a.1', 'a.2', 'a.4']);
    expect(dialogKeys('a', (k) => have.has(k))).toEqual(['a.1', 'a.2']);
    expect(dialogKeys('b', () => false)).toEqual([]);
  });
  it('kẹp trang', () => {
    expect(clampPage(5, 4)).toBe(3);
    expect(clampPage(-1, 4)).toBe(0);
    expect(clampPage(2, 0)).toBe(0);
  });
  it('màn bắt đầu', () => {
    expect(pickStartStageId('z1s2', [{ id: 'z1s1' }])).toBe('z1s2');
    expect(pickStartStageId(null, [{ id: 'z1s1' }])).toBe('z1s1');
    expect(pickStartStageId(undefined, [])).toBeNull();
  });
});

function run(actions: FactionAction[], from: FactionState = FACTION_INITIAL): FactionState {
  return actions.reduce(factionReducer, from);
}

describe('factionReducer', () => {
  it('không gửi khi chưa xem trước', () => {
    expect(run([{ type: 'submit' }])).toEqual(FACTION_INITIAL);
  });
  it('xem trước → đổi thẻ → huỷ', () => {
    expect(run([{ type: 'preview', id: 'marine' }]).preview).toBe('marine');
    expect(run([{ type: 'preview', id: 'marine' }, { type: 'preview', id: 'pirate' }]).preview).toBe('pirate');
    expect(run([{ type: 'preview', id: 'marine' }, { type: 'cancel' }])).toEqual(FACTION_INITIAL);
  });
  it('gửi → lỗi giữ nguyên xem trước → huỷ xoá lỗi', () => {
    const failed = run([{ type: 'preview', id: 'pirate' }, { type: 'submit' }, { type: 'failed', code: 'network' }]);
    expect(failed).toEqual({ preview: 'pirate', status: 'error', errorCode: 'network' });
    expect(factionReducer(failed, { type: 'cancel' })).toEqual(FACTION_INITIAL);
  });
  it('xem trước → gửi → lỗi → thử lại → thành công', () => {
    const s = run([
      { type: 'preview', id: 'marine' },
      { type: 'submit' },
      { type: 'failed', code: 'saveFailed' },
      { type: 'submit' },
    ]);
    expect(s).toEqual({ preview: 'marine', status: 'sending', errorCode: null });
    expect(factionReducer(s, { type: 'succeeded' })).toMatchObject({ preview: 'marine', status: 'idle', errorCode: null });
  });
  it('đang gửi bỏ qua preview/cancel/submit', () => {
    const sending = run([{ type: 'preview', id: 'marine' }, { type: 'submit' }]);
    expect(factionReducer(sending, { type: 'preview', id: 'pirate' })).toBe(sending);
    expect(factionReducer(sending, { type: 'cancel' })).toBe(sending);
    expect(factionReducer(sending, { type: 'submit' })).toBe(sending);
  });
  it('failed/succeeded ngoài lúc gửi bị bỏ qua', () => {
    const s = run([{ type: 'preview', id: 'marine' }]);
    expect(factionReducer(s, { type: 'failed', code: 'network' })).toBe(s);
    expect(factionReducer(s, { type: 'succeeded' })).toBe(s);
  });
  it('người nói không phụ thuộc xem trước', () => {
    const p = prof('faction');
    const before = introView(p, fresh, null).mentorId;
    run([{ type: 'preview', id: 'pirate' }]);
    expect(introView(p, fresh, null).mentorId).toBe(before);
    expect(before).toBe('mentor_common');
  });
});

describe('progressIndex', () => {
  it('ba mốc theo bước đã lưu, rời màn thì -1', () => {
    expect(progressIndex('common')).toBe(0);
    expect(progressIndex('faction')).toBe(1);
    expect(progressIndex('mentor')).toBe(2);
    expect(progressIndex('leave')).toBe(-1);
  });
});
