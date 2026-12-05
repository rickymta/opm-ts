import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '../../../../contracts/content';
import { journeyStats } from './logic';

describe('journeyStats', () => {
  it('thiếu stats → toàn 0, không có nhân vật yêu thích', () => {
    expect(journeyStats({})).toEqual({
      battles: 0, wins: 0, losses: 0, draws: 0, winRate: 0, totalRounds: 0, favorite: null,
    });
  });
  it('gom số liệu và tỷ lệ thắng', () => {
    const [a, b] = HERO_IDS;
    if (!a || !b) throw new Error('thiếu HERO_IDS');
    const r = journeyStats({
      stats: { battles: 10, wins: 6, losses: 3, draws: 1, totalRounds: 55, heroUsage: { [a]: 2, [b]: 7 } },
    });
    expect(r.winRate).toBe(60);
    expect(r.totalRounds).toBe(55);
    expect(r.favorite).toEqual({ heroId: b, count: 7 });
  });
  it('chưa có lượt ra trận → favorite null', () => {
    const r = journeyStats({ stats: { battles: 1, wins: 1, losses: 0, draws: 0, totalRounds: 3, heroUsage: {} } });
    expect(r.favorite).toBeNull();
    expect(r.winRate).toBe(100);
  });
});
