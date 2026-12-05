import { describe, expect, it } from 'vitest';
import type { GuildLogEntry } from '../../../../../contracts/guild';
import { daysBack, formatClock, formatStamp, gameDayLabel, groupLogByDay } from './logic';

const entry = (id: number, at: string): GuildLogEntry => ({ id, kind: 'joined', at, actorName: 'a', targetName: null, params: {} });
// Hôm nay (ngày game 2026-12-01) bắt đầu 05:00 VN = 2026-11-30T22:00Z, hạn làm mới kế = 2026-12-01T22:00Z.
const RESET = '2026-12-01T22:00:00.000Z';

describe('định dạng giờ (giờ Việt Nam)', () => {
  it('HH:mm và HH:mm dd/MM', () => {
    expect(formatClock('2026-12-01T03:05:00.000Z')).toBe('10:05');
    expect(formatStamp('2026-12-01T20:30:00.000Z')).toBe('03:30 02/12');
    expect(formatClock('rác')).toBe('--:--');
  });
  it('nhãn ngày game lùi', () => {
    expect(gameDayLabel('2026-12-01', 0)).toBe('01/12');
    expect(gameDayLabel('2026-12-01', 1)).toBe('30/11');
    expect(gameDayLabel('2026-03-01', 1)).toBe('28/02');
  });
});

describe('daysBack', () => {
  it('ranh giới đúng 05:00 VN', () => {
    expect(daysBack('2026-11-30T22:00:00.000Z', RESET)).toBe(0);
    expect(daysBack('2026-11-30T21:59:59.000Z', RESET)).toBe(1);
    expect(daysBack('2026-12-01T10:00:00.000Z', RESET)).toBe(0);
    expect(daysBack('2026-11-29T21:59:00.000Z', RESET)).toBe(2);
    expect(daysBack('2027-01-01T00:00:00.000Z', RESET)).toBe(0);
  });
});

describe('groupLogByDay', () => {
  it('gom theo ngày game, mới nhất trước, bỏ trùng id', () => {
    const groups = groupLogByDay(
      [
        entry(1, '2026-11-29T21:00:00.000Z'),
        entry(4, '2026-12-01T05:00:00.000Z'),
        entry(3, '2026-11-30T23:00:00.000Z'),
        entry(2, '2026-11-30T10:00:00.000Z'),
        entry(4, '2026-12-01T05:00:00.000Z'),
      ],
      '2026-12-01',
      RESET,
    );
    expect(groups.map((g) => [g.back, g.date, g.entries.map((e) => e.id)])).toEqual([
      [0, '01/12', [4, 3]],
      [1, '30/11', [2]],
      [2, '29/11', [1]],
    ]);
  });
  it('rỗng → không nhóm', () => {
    expect(groupLogByDay([], '2026-12-01', RESET)).toEqual([]);
  });
});
