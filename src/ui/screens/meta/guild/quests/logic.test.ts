import { describe, expect, it } from 'vitest';
import { questFill, questGoTarget, questTotals } from './logic';

const def = { contribution: 20, guildXp: 30 };

describe('questGoTarget', () => {
  it('mỗi bộ đếm có một đích riêng', () => {
    expect(questGoTarget('stageWins')).toEqual({ name: 'campaign' });
    expect(questGoTarget('arenaWins')).toEqual({ name: 'arena' });
    expect(questGoTarget('challengeClears')).toEqual({ name: 'contracts' });
    expect(questGoTarget('donations')).toEqual({ name: 'guild', tab: 'hall' });
    expect(questGoTarget('raids')).toEqual({ name: 'guild', tab: 'boss' });
  });
});

describe('questTotals', () => {
  it('đếm đã nhận, chờ nhận và thưởng đang chờ', () => {
    const totals = questTotals([
      { state: 'claimed', def },
      { state: 'claimable', def },
      { state: 'claimable', def: { contribution: 10, guildXp: 20 } },
      { state: 'progress', def },
    ]);
    expect(totals).toMatchObject({ total: 4, claimed: 1, claimable: 2, pendingCh: 30, pendingXp: 50, allDone: false });
  });
  it('allDone chỉ khi cả bộ đã nhận', () => {
    expect(questTotals([{ state: 'claimed', def }, { state: 'claimed', def }]).allDone).toBe(true);
    expect(questTotals([]).allDone).toBe(false);
  });
});

describe('questFill', () => {
  it('kẹp trong 0–1 và an toàn khi target = 0', () => {
    expect(questFill(1, 3)).toBeCloseTo(1 / 3);
    expect(questFill(5, 3)).toBe(1);
    expect(questFill(-1, 3)).toBe(0);
    expect(questFill(1, 0)).toBe(0);
  });
});
