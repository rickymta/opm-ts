import { describe, expect, it } from 'vitest';
import { bossReplaced, hpFraction, isHpLow, raidBlock, splitEscorts, teamUnits } from './logic';

describe('hpFraction / isHpLow', () => {
  it('kẹp 0–1 và an toàn khi max = 0', () => {
    expect(hpFraction(30, 60)).toBe(0.5);
    expect(hpFraction(-5, 60)).toBe(0);
    expect(hpFraction(90, 60)).toBe(1);
    expect(hpFraction(1, 0)).toBe(0);
  });
  it('dưới 25 % thì thấp (đúng 25 % chưa thấp)', () => {
    expect(isHpLow(14, 60)).toBe(true);
    expect(isHpLow(15, 60)).toBe(false);
    expect(isHpLow(0, 0)).toBe(false);
  });
});

describe('raidBlock', () => {
  it('hết lượt ưu tiên hơn chưa có đội', () => {
    expect(raidBlock(0, 0)).toBe('noRaids');
    expect(raidBlock(2, 0)).toBe('needTeam');
    expect(raidBlock(2, 3)).toBeNull();
  });
});

describe('teamUnits', () => {
  it('giữ slot theo vị trí mảng, bỏ ô trống và thuỷ thủ lạ', () => {
    const units = teamUnits(['luffy', null, 'zoro', 'ghost', null, null], { luffy: { level: 5 }, zoro: { level: 7 } });
    expect(units).toEqual([{ slot: 0, defId: 'luffy', level: 5 }, { slot: 2, defId: 'zoro', level: 7 }]);
  });
});

describe('splitEscorts', () => {
  const e = (enemyId: string, slot: number) => ({ enemyId, slot });
  it('chia đôi theo slot, số lẻ dồn bên trái', () => {
    const r = splitEscorts([e('c', 5), e('a', 0), e('b', 2)]);
    expect(r.left.map((x) => x.enemyId)).toEqual(['a', 'b']);
    expect(r.right.map((x) => x.enemyId)).toEqual(['c']);
  });
  it('giới hạn mỗi bên', () => {
    const r = splitEscorts([e('a', 0), e('b', 1), e('c', 2), e('d', 3), e('e', 5)], 2);
    expect(r.left).toHaveLength(2);
    expect(r.right).toHaveLength(2);
  });
  it('không có hộ vệ', () => {
    expect(splitEscorts([])).toEqual({ left: [], right: [] });
  });
});

describe('bossReplaced', () => {
  it('chỉ đúng khi có id trước và id đổi', () => {
    expect(bossReplaced(null, 'x')).toBe(false);
    expect(bossReplaced('x', 'x')).toBe(false);
    expect(bossReplaced('x', 'y')).toBe(true);
  });
});
