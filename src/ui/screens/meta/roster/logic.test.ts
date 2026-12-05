import { describe, expect, it } from 'vitest';
import type { ContractDef, StageDef } from '../../../../contracts/content';
import {
  DEFAULT_FILTER, availableRoles, bestFarmStage, compareRows, deserializeFilter, filterHeroes, formationSlotOf,
  isFilterActive, levelUpView, normalizeText, serializeFilter, skillMeta, splitRoster, statRows, unlockSourceView,
} from './logic';
import type { RosterFilter } from './logic';

describe('splitRoster', () => {
  it('chia đã có / chưa có, giữ thứ tự', () => {
    const heroes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const r = splitRoster(heroes, { d: { level: 2 }, b: { level: 1 } });
    expect(r.owned.map((h) => h.id)).toEqual(['b', 'd']);
    expect(r.missing.map((h) => h.id)).toEqual(['a', 'c']);
  });
  it('roster rỗng', () => {
    expect(splitRoster([{ id: 'a' }], {})).toEqual({ owned: [], missing: [{ id: 'a' }] });
  });
});

describe('unlockSourceView', () => {
  const stage = { id: 'z1s2' } as StageDef;
  const contract = { id: 'c1', costTokens: 3 } as ContractDef;
  const content = { stages: { z1s2: stage }, contracts: { c1: contract } };
  it('starter', () => {
    expect(unlockSourceView({ unlock: { type: 'starter' } }, content)).toEqual({ kind: 'starter' });
  });
  it('stageReward có và thiếu màn', () => {
    expect(unlockSourceView({ unlock: { type: 'stageReward', stageId: 'z1s2' } }, content)).toEqual({
      kind: 'stageReward',
      stageId: 'z1s2',
      stage,
    });
    expect(unlockSourceView({ unlock: { type: 'stageReward', stageId: 'z1s3' } }, content)).toEqual({
      kind: 'stageReward',
      stageId: 'z1s3',
      stage: null,
    });
  });
  it('contract có và thiếu', () => {
    expect(unlockSourceView({ unlock: { type: 'contract', contractId: 'c1' } }, content)).toEqual({
      kind: 'contract',
      contractId: 'c1',
      contract,
      cost: 3,
    });
    expect(unlockSourceView({ unlock: { type: 'contract', contractId: 'zz' } }, content)).toEqual({
      kind: 'contract',
      contractId: 'zz',
      contract: null,
      cost: null,
    });
  });
});

describe('statRows', () => {
  const cur = { hp: 100, atk: 10, def: 5, spd: 8 };
  const next = { hp: 112, atk: 11, def: 6, spd: 8 };
  it('tính chênh lệch', () => {
    const rows = statRows(cur, next);
    expect(rows.map((r) => r.stat)).toEqual(['hp', 'atk', 'def', 'spd']);
    expect(rows[0]).toEqual({ stat: 'hp', value: 100, next: 112, delta: 12 });
    expect(rows[3]?.delta).toBe(0);
  });
  it('thiếu cấp kế', () => {
    expect(statRows(cur, undefined)[0]).toEqual({ stat: 'hp', value: 100, next: null, delta: null });
  });
  it('thiếu cả hai (ngoài bảng)', () => {
    expect(statRows(undefined, undefined).every((r) => r.value === null && r.delta === null)).toBe(true);
  });
  it('thiếu cấp hiện tại nhưng có cấp kế', () => {
    expect(statRows(undefined, next)[0]).toEqual({ stat: 'hp', value: null, next: 112, delta: null });
  });
});

describe('levelUpView', () => {
  it('nâng được', () => {
    expect(levelUpView({ cost: 50, ok: true, reason: null }, 80, 2, 10)).toEqual({
      canLevel: true,
      cost: 50,
      reason: null,
      short: 0,
    });
  });
  it('thiếu vật liệu', () => {
    expect(levelUpView({ cost: 50, ok: false, reason: 'notEnoughMaterials' }, 20, 2, 10)).toEqual({
      canLevel: false,
      cost: 50,
      reason: 'notEnoughMaterials',
      short: 30,
    });
  });
  it('thiếu vật liệu nhưng số liệu client lệch không âm', () => {
    expect(levelUpView({ cost: 50, ok: false, reason: 'notEnoughMaterials' }, 90, 2, 10).short).toBe(0);
  });
  it('đã tối đa', () => {
    expect(levelUpView({ cost: null, ok: false, reason: 'maxLevel' }, 999, 10, 10)).toEqual({
      canLevel: false,
      cost: null,
      reason: 'maxLevel',
      short: 0,
    });
  });
  it('info vắng mặt', () => {
    expect(levelUpView(undefined, 5, 3, 10)).toEqual({ canLevel: false, cost: null, reason: null, short: 0 });
    expect(levelUpView(null, 5, 10, 10).reason).toBe('maxLevel');
  });
});

describe('skillMeta', () => {
  const single = { side: 'enemy', shape: 'single', pierce: false } as const;
  it('basic: tạo điện, không hồi chiêu', () => {
    expect(skillMeta({ kind: 'basic', cost: 0, energyGain: 1, cooldown: 0, targeting: single })).toEqual({
      energy: { kind: 'gain', amount: 1 },
      cooldown: null,
      shape: 'single',
      pierce: false,
    });
  });
  it('active: tốn điện, hồi chiêu, xuyên', () => {
    expect(
      skillMeta({
        kind: 'active',
        cost: 3,
        energyGain: 0,
        cooldown: 2,
        targeting: { side: 'enemy', shape: 'row', pierce: true },
      }),
    ).toEqual({ energy: { kind: 'cost', amount: 3 }, cooldown: 2, shape: 'row', pierce: true });
  });
  it('active không hồi chiêu', () => {
    expect(
      skillMeta({ kind: 'active', cost: 2, energyGain: 0, cooldown: 0, targeting: { side: 'ally', shape: 'all', pierce: false } })
        .cooldown,
    ).toBe(0);
  });
  it('pierce chỉ tính với địch đơn/hàng', () => {
    expect(
      skillMeta({ kind: 'active', cost: 2, energyGain: 0, cooldown: 0, targeting: { side: 'enemy', shape: 'column', pierce: true } })
        .pierce,
    ).toBe(false);
  });
  it('passive: không điện, không đích', () => {
    expect(skillMeta({ kind: 'passive', cost: 0, energyGain: 0, cooldown: 0, targeting: null })).toEqual({
      energy: null,
      cooldown: null,
      shape: null,
      pierce: false,
    });
  });
});

describe('formationSlotOf', () => {
  it('tìm slot', () => {
    expect(formationSlotOf(['a', null, 'b', null, null, 'c'], 'c')).toBe(5);
    expect(formationSlotOf(['a', null, 'b', null, null, 'c'], 'a')).toBe(0);
  });
  it('không có', () => {
    expect(formationSlotOf([null, null, null, null, null, null], 'a')).toBeNull();
  });
});

describe('normalizeText', () => {
  it('bỏ dấu, đ → d, chữ thường', () => {
    expect(normalizeText('  Đứng  Mũi Chịu Sào ')).toBe('dung mui chiu sao');
    expect(normalizeText('Lưỡi Triều')).toBe('luoi trieu');
  });
});

describe('filterHeroes', () => {
  const heroes = [
    { id: 'a', nameKey: 'n.a', titleKey: 't.a', role: 'tank' as const, recommendedRow: 'front' as const },
    { id: 'b', nameKey: 'n.b', titleKey: 't.b', role: 'healer' as const, recommendedRow: 'back' as const },
    { id: 'c', nameKey: 'n.c', titleKey: 't.c', role: 'tank' as const, recommendedRow: 'back' as const },
  ];
  const texts: Record<string, string> = {
    'n.a': 'Trụ Buồm', 't.a': 'Thuỷ thủ trưởng',
    'n.b': 'Lang Rong', 't.b': 'Thầy thuốc',
    'n.c': 'Mỏ Neo', 't.c': 'Người giữ neo',
  };
  const ctx = { text: (k: string) => texts[k] ?? k, canLevel: (id: string) => id === 'c' };
  const ids = (f: Partial<RosterFilter>): string[] =>
    filterHeroes(heroes, { ...DEFAULT_FILTER, ...f }, ctx).map((h) => h.id);

  it('mặc định giữ tất cả', () => expect(ids({})).toEqual(['a', 'b', 'c']));
  it('tìm không dấu theo tên', () => expect(ids({ query: 'tru buom' })).toEqual(['a']));
  it('tìm theo danh hiệu, không phân biệt hoa thường', () => expect(ids({ query: 'THAY THUOC' })).toEqual(['b']));
  it('đ khớp d', () => expect(ids({ query: 'đ' })).toEqual([]));
  it('lọc vai trò', () => expect(ids({ role: 'tank' })).toEqual(['a', 'c']));
  it('lọc tuyến', () => expect(ids({ row: 'back' })).toEqual(['b', 'c']));
  it('kết hợp vai trò + tuyến + nâng cấp được', () => {
    expect(ids({ role: 'tank', row: 'back', upgradable: true })).toEqual(['c']);
    expect(ids({ role: 'healer', upgradable: true })).toEqual([]);
  });
  it('kết hợp tìm + vai trò', () => expect(ids({ query: 'neo', role: 'tank' })).toEqual(['c']));
});

describe('availableRoles', () => {
  it('theo thứ tự xuất hiện, không trùng', () => {
    expect(availableRoles([{ role: 'tank' }, { role: 'healer' }, { role: 'tank' }])).toEqual(['tank', 'healer']);
  });
});

describe('serialize/deserializeFilter', () => {
  it('vòng đi vòng về', () => {
    const f: RosterFilter = { query: 'neo', role: 'tank', row: 'front', upgradable: true };
    expect(deserializeFilter(serializeFilter(f))).toEqual(f);
  });
  it('dữ liệu hỏng → mặc định', () => {
    expect(deserializeFilter(null)).toEqual(DEFAULT_FILTER);
    expect(deserializeFilter('{không phải json')).toEqual(DEFAULT_FILTER);
    expect(deserializeFilter('[1,2]')).toEqual(DEFAULT_FILTER);
    expect(deserializeFilter('"x"')).toEqual(DEFAULT_FILTER);
  });
  it('trường sai kiểu/giá trị lạ → mặc định từng trường', () => {
    expect(deserializeFilter('{"query":5,"role":"ghost","row":"side","upgradable":"yes"}', ['tank'])).toEqual(
      DEFAULT_FILTER,
    );
    expect(deserializeFilter('{"role":"ghost"}', ['tank']).role).toBeNull();
  });
});

describe('isFilterActive', () => {
  it('nhận biết lọc', () => {
    expect(isFilterActive(DEFAULT_FILTER)).toBe(false);
    expect(isFilterActive({ ...DEFAULT_FILTER, query: ' ' })).toBe(false);
    expect(isFilterActive({ ...DEFAULT_FILTER, upgradable: true })).toBe(true);
  });
});

describe('compareRows', () => {
  it('tính chênh lệch và xu hướng', () => {
    const rows = compareRows({ hp: 100, atk: 10, def: 5, spd: 8 }, { hp: 120, atk: 10, def: 3, spd: 8 });
    expect(rows.map((r) => [r.stat, r.delta, r.trend])).toEqual([
      ['hp', 20, 'more'],
      ['atk', 0, 'equal'],
      ['def', -2, 'less'],
      ['spd', 0, 'equal'],
    ]);
  });
  it('thiếu dữ liệu → null', () => {
    const rows = compareRows({ hp: 1, atk: 1, def: 1, spd: 1 }, undefined);
    expect(rows.every((r) => r.delta === null && r.trend === null && r.b === null)).toBe(true);
  });
});

describe('bestFarmStage', () => {
  const stage = (id: string, materials: number) => ({ id, replayReward: { materials, tokens: 0, unlockHeroes: [] } });
  const stages = [stage('s1', 10), stage('s2', 30), stage('s3', 50)];
  it('chọn màn đã qua có thưởng cao nhất', () => {
    expect(bestFarmStage(stages, { stages: { s1: { clears: 1 }, s2: { clears: 2 } } })?.id).toBe('s2');
  });
  it('bỏ qua màn chưa qua; chưa qua màn nào → null', () => {
    expect(bestFarmStage(stages, { stages: { s3: { clears: 0 } } })).toBeNull();
  });
  it('thưởng 0 → null', () => {
    expect(bestFarmStage([stage('s1', 0)], { stages: { s1: { clears: 1 } } })).toBeNull();
  });
  it('hoà giữ màn đứng trước', () => {
    expect(bestFarmStage([stage('a', 5), stage('b', 5)], { stages: { a: { clears: 1 }, b: { clears: 1 } } })?.id).toBe('a');
  });
});
