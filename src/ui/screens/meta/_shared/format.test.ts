import { describe, expect, it } from 'vitest';
import type { BattleStats, SideBattleStats } from '../../../../contracts/battle';
import {
  formatNumber,
  formatSigned,
  isEmptyReward,
  mostUsedHero,
  percentOf,
  rewardParts,
  sideStatRows,
  sumGranted,
  winRate,
} from './format';
import { ALL_SLOTS, colOf, displayRows, isSlot, rowOf, slotAt } from './grid';

function side(partial: Partial<SideBattleStats>): SideBattleStats {
  return {
    damageDealt: 0,
    damageTaken: 0,
    healingDone: 0,
    shieldGiven: 0,
    shieldAbsorbed: 0,
    energyGained: 0,
    energySpent: 0,
    energyWasted: 0,
    skillsUsed: 0,
    basicsUsed: 0,
    unitsLost: 0,
    fizzles: 0,
    statusesApplied: {},
    ...partial,
  };
}

describe('định dạng số', () => {
  it('ngăn hàng nghìn bằng dấu chấm', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1000)).toBe('1.000');
    expect(formatNumber(1234567)).toBe('1.234.567');
    expect(formatNumber(-4200)).toBe('−4.200');
    expect(formatNumber(12.6)).toBe('13');
    expect(formatNumber(Number.NaN)).toBe('0');
  });

  it('số có dấu luôn hiện dấu', () => {
    expect(formatSigned(25)).toBe('+25');
    expect(formatSigned(-15)).toBe('−15');
    expect(formatSigned(0)).toBe('±0');
    expect(formatSigned(1500)).toBe('+1.500');
  });

  it('phần trăm kẹp trong 0..100 và an toàn khi tổng bằng 0', () => {
    expect(percentOf(3, 12)).toBe(25);
    expect(percentOf(5, 0)).toBe(0);
    expect(percentOf(20, 10)).toBe(100);
    expect(percentOf(-1, 10)).toBe(0);
    expect(winRate(3, 1, 0)).toBe(75);
    expect(winRate(0, 0, 0)).toBe(0);
  });
});

describe('định dạng thưởng', () => {
  it('tách thưởng thành từng dòng, bỏ dòng 0', () => {
    expect(rewardParts({ materials: 120, tokens: 0, unlockHeroes: ['canh_vit'] })).toEqual([
      { kind: 'materials', amount: 120 },
      { kind: 'hero', heroId: 'canh_vit' },
    ]);
    expect(rewardParts({ materials: 0, tokens: 2, unlockHeroes: [] })).toEqual([{ kind: 'tokens', amount: 2 }]);
  });

  it('thưởng rỗng / thiếu', () => {
    expect(rewardParts(null)).toEqual([]);
    expect(rewardParts(undefined)).toEqual([]);
    expect(isEmptyReward({ materials: 0, tokens: 0, unlockHeroes: [] })).toBe(true);
    expect(isEmptyReward({ materials: 1, tokens: 0, unlockHeroes: [] })).toBe(false);
  });

  it('cộng dồn các dòng đã cấp, nhân vật không trùng', () => {
    const total = sumGranted([
      { txId: 'stage:z1s1:first', kind: 'firstClear', reward: { materials: 100, tokens: 1, unlockHeroes: ['canh_vit'] } },
      { txId: 'run:r2:replay', kind: 'replay', reward: { materials: 30, tokens: 0, unlockHeroes: ['canh_vit'] } },
    ]);
    expect(total).toEqual({ materials: 130, tokens: 1, unlockHeroes: ['canh_vit'] });
    expect(sumGranted([])).toEqual({ materials: 0, tokens: 0, unlockHeroes: [] });
  });
});

describe('số liệu trận', () => {
  it('lấy năm số liệu chính của hai phe theo thứ tự cố định', () => {
    const stats: BattleStats = {
      sides: {
        ally: side({ damageDealt: 900, healingDone: 120, shieldGiven: 60, energyWasted: 2, unitsLost: 1 }),
        enemy: side({ damageDealt: 400, unitsLost: 4 }),
      },
      units: {},
    };
    expect(sideStatRows(stats)).toEqual([
      { key: 'damageDealt', ally: 900, enemy: 400 },
      { key: 'healingDone', ally: 120, enemy: 0 },
      { key: 'shieldGiven', ally: 60, enemy: 0 },
      { key: 'energyWasted', ally: 2, enemy: 0 },
      { key: 'unitsLost', ally: 1, enemy: 4 },
    ]);
  });

  it('thiếu dữ liệu thì mọi số là 0', () => {
    expect(sideStatRows(null).every((row) => row.ally === 0 && row.enemy === 0)).toBe(true);
    expect(sideStatRows(undefined)).toHaveLength(5);
  });

  it('nhân vật ra trận nhiều nhất; hoà thì theo thứ tự danh sách nhân vật', () => {
    expect(mostUsedHero({ tia_noi: 4, de_chan: 7, va_mach: 2 })).toEqual({ heroId: 'de_chan', count: 7 });
    expect(mostUsedHero({ va_mach: 3, tia_noi: 3 })).toEqual({ heroId: 'tia_noi', count: 3 });
    expect(mostUsedHero({})).toBeNull();
    expect(mostUsedHero(null)).toBeNull();
  });
});

describe('hình học lưới', () => {
  it('hàng và cột của từng ô', () => {
    expect(ALL_SLOTS.map(rowOf)).toEqual(['front', 'front', 'front', 'back', 'back', 'back']);
    expect(ALL_SLOTS.map(colOf)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(slotAt('back', 2)).toBe(5);
    expect(slotAt('front', 1)).toBe(1);
    expect(isSlot(5)).toBe(true);
    expect(isSlot(6)).toBe(false);
    expect(isSlot(1.5)).toBe(false);
  });

  it('phe ta vẽ tuyến trước ở trên, phe địch vẽ tuyến sau ở trên', () => {
    expect(displayRows('ally')).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
    expect(displayRows('enemy')).toEqual([
      [3, 4, 5],
      [0, 1, 2],
    ]);
  });
});
