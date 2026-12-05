import { describe, expect, it } from 'vitest';
import {
  linkLit,
  nodeIcon,
  stageBoss,
  formatDecimal,
  stageNodeState,
  teamLevelCheck,
  waveUnits,
  zoneCount,
  zoneIcon,
  zoneState,
} from './logic';
import type { WaveLite } from './logic';

const zone1 = { id: 'z1', stageIds: ['z1s1', 'z1s2'], bossId: 'boss1' };
const zone2 = { id: 'z2', stageIds: ['z2s1', 'z2s2'], bossId: 'boss2' };

const fresh = { unlockedStageIds: ['z1s1'], unlockedZoneIds: ['z1'] };
const mid = { unlockedStageIds: ['z1s1', 'z1s2', 'z2s1'], unlockedZoneIds: ['z1', 'z2'] };
const done = { unlockedStageIds: ['z1s1', 'z1s2', 'z2s1', 'z2s2'], unlockedZoneIds: ['z1', 'z2'] };

const none = { stages: {} };
const cleared = (...ids: string[]) => ({
  stages: Object.fromEntries(ids.map((id) => [id, { clears: 1, bestRounds: 5 }])),
});

describe('stageNodeState', () => {
  it('hồ sơ mới: chỉ màn đầu mở', () => {
    expect(stageNodeState('z1s1', fresh, none)).toBe('open');
    expect(stageNodeState('z1s2', fresh, none)).toBe('locked');
    expect(stageNodeState('z2s1', fresh, none)).toBe('locked');
  });
  it('giữa chừng', () => {
    const p = cleared('z1s1', 'z1s2');
    expect(stageNodeState('z1s1', mid, p)).toBe('cleared');
    expect(stageNodeState('z2s1', mid, p)).toBe('open');
    expect(stageNodeState('z2s2', mid, p)).toBe('locked');
  });
  it('hoàn tất', () => {
    const p = cleared('z1s1', 'z1s2', 'z2s1', 'z2s2');
    for (const id of ['z1s1', 'z1s2', 'z2s1', 'z2s2']) expect(stageNodeState(id, done, p)).toBe('cleared');
  });
  it('đã qua nhưng vắng trong unlockedStageIds vẫn là cleared', () => {
    expect(stageNodeState('z1s2', fresh, cleared('z1s2'))).toBe('cleared');
  });
  it('clears = 0 không tính là đã qua', () => {
    expect(stageNodeState('z1s1', fresh, { stages: { z1s1: { clears: 0, bestRounds: 0 } } })).toBe('open');
  });
});

describe('zoneState', () => {
  it('khoá khi không có trong unlockedZoneIds', () => {
    expect(zoneState(zone2, fresh, none)).toBe('locked');
  });
  it('mở khi chưa qua hết', () => {
    expect(zoneState(zone1, fresh, none)).toBe('open');
    expect(zoneState(zone1, mid, cleared('z1s1'))).toBe('open');
  });
  it('thu hồi khi mọi màn đã qua', () => {
    expect(zoneState(zone1, mid, cleared('z1s1', 'z1s2'))).toBe('secured');
  });
});

describe('linkLit / icon', () => {
  it('đoạn nối chỉ sáng khi nút trước đã qua', () => {
    expect(linkLit('cleared')).toBe(true);
    expect(linkLit('open')).toBe(false);
    expect(linkLit('locked')).toBe(false);
  });
  it('biểu tượng', () => {
    expect(nodeIcon('locked', true)).toBe('lock');
    expect(nodeIcon('open', false)).toBe('flag');
    expect(nodeIcon('open', true)).toBe('skull');
    expect(nodeIcon('cleared', true)).toBe('check');
    expect(zoneIcon('locked')).toBe('lock');
    expect(zoneIcon('open')).toBe('signal');
    expect(zoneIcon('secured')).toBe('check');
  });
});

function enemy(id: string, isBoss: boolean | null): { id: string; isBoss: boolean | null } {
  return { id, isBoss };
}

describe('waveUnits / stageBoss', () => {
  const enemies: Record<string, { id: string; isBoss: boolean | null }> = {
    e1: enemy('e1', null),
    boss1: enemy('boss1', true),
    boss2: enemy('boss2', true),
  };
  it('waveUnits gắn cờ boss', () => {
    expect(
      waveUnits(
        [
          { enemyId: 'e1', slot: 0, level: 3 },
          { enemyId: 'boss1', slot: 4, level: 5 },
          { enemyId: 'zz', slot: 2, level: 1 },
        ],
        enemies,
      ),
    ).toEqual([
      { slot: 0, defId: 'e1', level: 3, boss: false },
      { slot: 4, defId: 'boss1', level: 5, boss: true },
      { slot: 2, defId: 'zz', level: 1, boss: false },
    ]);
  });
  it('stageBoss ưu tiên địch isBoss trong các đợt', () => {
    const stage: { waves: WaveLite[][] } = {
      waves: [[{ enemyId: 'e1', slot: 0, level: 1 }], [{ enemyId: 'boss1', slot: 1, level: 1 }]],
    };
    expect(stageBoss(stage, { bossId: 'boss2' }, enemies)?.id).toBe('boss1');
  });
  it('không có boss trong đợt → boss khu', () => {
    const stage: { waves: WaveLite[][] } = { waves: [[{ enemyId: 'e1', slot: 0, level: 1 }]] };
    expect(stageBoss(stage, { bossId: 'boss2' }, enemies)?.id).toBe('boss2');
    expect(stageBoss(stage, undefined, enemies)).toBeUndefined();
  });
});

describe('zoneCount', () => {
  it('đếm màn đã qua / tổng', () => {
    expect(zoneCount(zone1, cleared('z1s1'))).toEqual({ cleared: 1, total: 2 });
    expect(zoneCount(zone2, none)).toEqual({ cleared: 0, total: 2 });
  });
});

describe('teamLevelCheck', () => {
  const roster = { a: { level: 5 }, b: { level: 2 }, c: { level: 3 } };
  it('đội trống → empty', () => {
    expect(teamLevelCheck([null, null, null, null, null, null], roster, 3)).toEqual({
      count: 0,
      max: 0,
      avg: 0,
      status: 'empty',
    });
  });
  it('ô có id nhưng không có trong kho bị bỏ qua', () => {
    expect(teamLevelCheck(['zz', null], roster, 3).status).toBe('empty');
  });
  it('cao nhất, trung bình làm tròn 1 chữ số, đạt đề xuất', () => {
    const r = teamLevelCheck(['a', 'b', 'c', null, null, null], roster, 3);
    expect(r).toEqual({ count: 3, max: 5, avg: 3.3, status: 'ok' });
  });
  it('trung bình thấp hơn đề xuất → below (so trước khi làm tròn)', () => {
    expect(teamLevelCheck(['a', 'b', null], roster, 4).status).toBe('below');
    expect(teamLevelCheck(['a', 'b', 'c'], roster, 3.5).status).toBe('below');
  });
  it('bằng đề xuất → ok', () => {
    expect(teamLevelCheck(['a', 'b'], roster, 3.5).status).toBe('ok');
  });
});

describe('formatDecimal', () => {
  it('dùng dấu phẩy', () => {
    expect(formatDecimal(3.5)).toBe('3,5');
    expect(formatDecimal(4)).toBe('4');
  });
});
