import { afterEach, describe, expect, it } from 'vitest';
import type { ProfileView } from '../../../../contracts/api';
import { clearPreBattle, readPreBattle, rememberPreBattle } from './preBattle';

const view = {
  derived: {
    unlockedZoneIds: ['z1'],
    availableContractIds: ['c1'],
    unlockedChallengeIds: [],
    arenaUnlocked: false,
    nextStageId: 's2',
    ladder: [
      { id: 'b1', nameKey: 'x', isPlayer: false, rating: 10, rank: 1, wins: 0, losses: 0 },
      { id: 'player', nameKey: null, isPlayer: true, rating: 5, rank: 2, wins: 0, losses: 0 },
    ],
  },
} as unknown as ProfileView;

afterEach(() => clearPreBattle());

describe('preBattle', () => {
  it('lưu và đọc khi khớp', () => {
    rememberPreBattle(view, 'stage', 's2');
    expect(readPreBattle('stage', 's2')).toEqual({
      unlockedZoneIds: ['z1'],
      availableContractIds: ['c1'],
      unlockedChallengeIds: [],
      arenaUnlocked: false,
      nextStageId: 's2',
      rank: 2,
    });
  });
  it('không khớp mode/contentId → null', () => {
    rememberPreBattle(view, 'stage', 's2');
    expect(readPreBattle('arena', 's2')).toBeNull();
    expect(readPreBattle('stage', 's3')).toBeNull();
  });
  it('clear xoá bản chụp; chưa lưu → null', () => {
    expect(readPreBattle('stage', 's2')).toBeNull();
    rememberPreBattle(view, 'stage', 's2');
    clearPreBattle();
    expect(readPreBattle('stage', 's2')).toBeNull();
  });
  it('không có người chơi trong bảng → rank null; bản chụp là bản sao', () => {
    const v = { derived: { ...view.derived, ladder: [] } } as unknown as ProfileView;
    rememberPreBattle(v, 'arena', 'b1');
    expect(readPreBattle('arena', 'b1')?.rank).toBeNull();
  });
});

import { claimResultSound, resetResultSound } from './preBattle';

describe('claimResultSound', () => {
  it('chỉ cho phép một lần mỗi trận, trận mới được phát lại', () => {
    resetResultSound();
    expect(claimResultSound('b1')).toBe(true);
    expect(claimResultSound('b1')).toBe(false);
    expect(claimResultSound('b2')).toBe(true);
  });
});
