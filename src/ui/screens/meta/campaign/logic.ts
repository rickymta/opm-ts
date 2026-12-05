/** Logic thuần của màn bản đồ chiến dịch — chỉ ĐỌC `derived` của server, không tự suy luật mở khoá. */
import type { Slot } from '../../../../contracts/battle';
import type { EnemyDef } from '../../../../contracts/content';
import type { IconName } from '../_shared/platform';
import type { MiniGridUnit } from '../_shared/ui';

export type StageNodeState = 'locked' | 'open' | 'cleared';
export type ZoneState = 'locked' | 'open' | 'secured';

/** Dạng lỏng (id là string) để test dựng dữ liệu nhỏ; kiểu thật của hợp đồng đều khớp. */
export interface DerivedLite {
  unlockedStageIds: readonly string[];
  unlockedZoneIds: readonly string[];
}
export interface ProfileLite {
  stages: Readonly<Partial<Record<string, { clears: number; bestRounds: number }>>>;
}
export interface ZoneLite {
  id: string;
  stageIds: readonly string[];
}
export interface WaveLite {
  enemyId: string;
  slot: Slot;
  level: number;
}
type EnemyLite = Pick<EnemyDef, 'isBoss'> & { id: string };

export function stageClears(stageId: string, profile: ProfileLite): number {
  return profile.stages[stageId]?.clears ?? 0;
}

export function stageNodeState(stageId: string, derived: DerivedLite, profile: ProfileLite): StageNodeState {
  if (stageClears(stageId, profile) > 0) return 'cleared';
  return derived.unlockedStageIds.includes(stageId) ? 'open' : 'locked';
}

export function zoneState(zone: ZoneLite, derived: DerivedLite, profile: ProfileLite): ZoneState {
  if (!derived.unlockedZoneIds.includes(zone.id)) return 'locked';
  const allCleared = zone.stageIds.length > 0 && zone.stageIds.every((id) => stageClears(id, profile) > 0);
  return allCleared ? 'secured' : 'open';
}

/** Đoạn nối sáng (liền, màu tín hiệu) khi nút TRƯỚC đã qua. */
export function linkLit(prevState: StageNodeState): boolean {
  return prevState === 'cleared';
}

export function waveUnits(wave: readonly WaveLite[], enemies: Readonly<Record<string, EnemyLite | undefined>>): MiniGridUnit[] {
  return wave.map((p) => ({
    slot: p.slot,
    defId: p.enemyId,
    level: p.level,
    boss: enemies[p.enemyId]?.isBoss ?? false,
  }));
}

/** Boss của màn: địch `isBoss` đầu tiên trong các đợt; không có thì boss khu. */
export function stageBoss<E extends EnemyLite>(
  stage: { waves: readonly (readonly WaveLite[])[] },
  zone: { bossId: string } | undefined,
  enemies: Readonly<Record<string, E | undefined>>,
): E | undefined {
  for (const wave of stage.waves) {
    for (const p of wave) {
      const e = enemies[p.enemyId];
      if (e?.isBoss) return e;
    }
  }
  return zone ? enemies[zone.bossId] : undefined;
}

export function nodeIcon(state: StageNodeState, isBoss: boolean): IconName {
  if (state === 'locked') return 'lock';
  if (state === 'cleared') return 'check';
  return isBoss ? 'skull' : 'flag';
}

export function zoneIcon(state: ZoneState): IconName {
  return state === 'locked' ? 'lock' : state === 'secured' ? 'check' : 'signal';
}

export interface ZoneCount {
  cleared: number;
  total: number;
}

/** Số màn đã qua / tổng của một khu (cách đếm như màn Tàu). */
export function zoneCount(zone: ZoneLite, profile: ProfileLite): ZoneCount {
  return {
    cleared: zone.stageIds.filter((id) => stageClears(id, profile) > 0).length,
    total: zone.stageIds.length,
  };
}

export type TeamCheckStatus = 'empty' | 'ok' | 'below';

export interface TeamLevelCheck {
  /** Số nhân vật trong đội có cấp (có trong kho). */
  count: number;
  max: number;
  /** Trung bình làm tròn 1 chữ số thập phân. */
  avg: number;
  status: TeamCheckStatus;
}

/**
 * So cấp đội chiến dịch với cấp đề xuất của màn — CHỈ để thông tin. Chỉ tính ô có nhân vật
 * và có cấp trong kho; "thấp hơn đề xuất" = cấp TRUNG BÌNH nhỏ hơn cấp đề xuất (chưa làm tròn).
 */
export function teamLevelCheck(
  slots: readonly (string | null | undefined)[],
  roster: Readonly<Partial<Record<string, { level: number } | undefined>>>,
  recommended: number,
): TeamLevelCheck {
  const levels: number[] = [];
  for (const heroId of slots) {
    const level = heroId ? roster[heroId]?.level : undefined;
    if (typeof level === 'number') levels.push(level);
  }
  if (levels.length === 0) return { count: 0, max: 0, avg: 0, status: 'empty' };
  const sum = levels.reduce((a, b) => a + b, 0);
  const mean = sum / levels.length;
  return {
    count: levels.length,
    max: Math.max(...levels),
    avg: Math.round(mean * 10) / 10,
    status: mean < recommended ? 'below' : 'ok',
  };
}

/** Số thập phân kiểu Việt (dấu phẩy): 3.5 → "3,5"; số nguyên giữ nguyên. */
export function formatDecimal(value: number): string {
  return String(value).replace('.', ',');
}
