import { describe, expect, it } from 'vitest';
import { guestView, logEntry, memberView, personal } from '../../../../state/testing/guildFixtures';
import {
  activityText, formatDuration, joinBlock, logLine, msUntil, newRequestId, tabNeedsAttention, tabOfRoute, unlockProgress,
} from './logic';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

describe('unlockProgress', () => {
  const ids = ['z1s1', 'z1s2', 'z1s3', 'z1s4', 'z2s1'];
  it('x = số màn đã qua trong y màn đầu, y = vị trí màn mở khoá', () => {
    expect(unlockProgress(ids, () => 0, 'z1s4')).toEqual({ x: 0, y: 4 });
    expect(unlockProgress(ids, (id) => (id === 'z1s1' || id === 'z1s2' ? 1 : 0), 'z1s4')).toEqual({ x: 2, y: 4 });
    expect(unlockProgress(ids, () => 1, 'z1s4')).toEqual({ x: 4, y: 4 });
    expect(unlockProgress(ids, () => 1, 'khong_co')).toEqual({ x: 5, y: 5 });
  });
});

describe('msUntil / formatDuration', () => {
  it('msUntil không âm, 0 khi mốc đã qua hoặc rỗng', () => {
    expect(msUntil('2026-12-01T10:00:00.000Z', Date.parse('2026-12-01T09:00:00.000Z'))).toBe(HOUR);
    expect(msUntil('2026-12-01T10:00:00.000Z', Date.parse('2026-12-01T11:00:00.000Z'))).toBe(0);
    expect(msUntil(null, 0)).toBe(0);
    expect(msUntil('rác', 0)).toBe(0);
  });

  it('thời lượng theo ngày / giờ phút / phút, làm tròn lên', () => {
    expect(formatDuration(0)).toBe('1 phút');
    expect(formatDuration(30_000)).toBe('1 phút');
    expect(formatDuration(59 * MIN)).toBe('59 phút');
    expect(formatDuration(HOUR)).toBe('1 giờ 0 phút');
    expect(formatDuration(2 * HOUR + 5 * MIN)).toBe('2 giờ 5 phút');
    expect(formatDuration(DAY)).toBe('1 ngày 0 giờ');
    expect(formatDuration(2 * DAY + 3 * HOUR)).toBe('2 ngày 3 giờ');
  });
});

describe('activityText', () => {
  const now = Date.parse('2026-12-10T12:00:00.000Z');
  const ago = (ms: number): string => new Date(now - ms).toISOString();
  it('vừa xong / phút / giờ / ngày', () => {
    expect(activityText(ago(30_000), now)).toBe('Vừa xong');
    expect(activityText(ago(5 * MIN), now)).toBe('5 phút trước');
    expect(activityText(ago(3 * HOUR), now)).toBe('3 giờ trước');
    expect(activityText(ago(2 * DAY), now)).toBe('2 ngày trước');
  });
});

describe('tabNeedsAttention / tabOfRoute', () => {
  it('Nhiệm vụ: có nhiệm vụ chờ nhận; Boss: còn lượt hoặc có thưởng chờ nhận; khách không có chấm', () => {
    expect(tabNeedsAttention('quests', guestView())).toBe(false);
    expect(tabNeedsAttention('boss', null)).toBe(false);
    const idle = memberView({ personal: personal({ today: { stageWins: 0, arenaWins: 0, challengeClears: 0, donationTier: null, raidsUsed: 3, raidsMax: 3 } }) });
    expect(tabNeedsAttention('quests', idle)).toBe(false);
    expect(tabNeedsAttention('boss', idle)).toBe(false);
    expect(tabNeedsAttention('boss', memberView())).toBe(true);
    const ready = memberView({ personal: personal({ quests: [{ questId: 'q_raid', progress: 1, target: 1, claimed: false }] }) });
    expect(tabNeedsAttention('quests', ready)).toBe(true);
    expect(tabNeedsAttention('hall', ready)).toBe(false);
  });
  it('tab mặc định là hall', () => {
    expect(tabOfRoute(undefined)).toBe('hall');
    expect(tabOfRoute('shop')).toBe('shop');
  });
});

describe('joinBlock', () => {
  const entry = { open: true, memberCount: 3, capacity: 15 };
  const now = Date.parse('2026-12-01T10:00:00.000Z');
  it('thứ tự: hạn chờ → đóng cửa → đủ người; còn lại null', () => {
    expect(joinBlock(entry, null, now)).toBeNull();
    expect(joinBlock({ ...entry, open: false }, null, now)).toBe('closed');
    expect(joinBlock({ ...entry, memberCount: 15 }, null, now)).toBe('full');
    expect(joinBlock({ ...entry, open: false }, '2026-12-01T12:00:00.000Z', now)).toBe('cooldown');
    expect(joinBlock(entry, '2026-12-01T09:00:00.000Z', now)).toBeNull();
  });
});

describe('logLine', () => {
  const boss = (id: string): string => (id === 'gb_ham_sat' ? 'Pháo Đài Hàm Sắt' : id);
  it('chèn tên bằng tham số (chuỗi thuần, không HTML)', () => {
    expect(logLine(logEntry(1, { kind: 'kicked', actorName: 'A', targetName: 'B', params: {} }), boss)).toBe('A mời B rời bang.');
    expect(logLine(logEntry(2, { params: { tier: 'medium' } }), boss)).toBe('bao_cat góp Hòm vừa cho quỹ bang.');
    expect(logLine(logEntry(3, { kind: 'levelUp', actorName: null, params: { level: 3 } }), boss)).toBe('Bang lên cấp 3!');
    expect(logLine(logEntry(4, { kind: 'bossDefeated', actorName: 'X', params: { bossId: 'gb_ham_sat', tier: 1 } }), boss)).toBe(
      'Pháo Đài Hàm Sắt bậc 1 gục — đòn cuối của X.',
    );
    expect(logLine(logEntry(5, { kind: 'joined', actorName: '<b>x</b>', params: {} }), boss)).toBe('<b>x</b> gia nhập bang.');
  });
});

describe('newRequestId', () => {
  it('UUID v4, mỗi lần một giá trị', () => {
    const a = newRequestId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newRequestId()).not.toBe(a);
  });
});
