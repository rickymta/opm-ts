/**
 * Logic thuần (không React/DOM) của màn Đội và màn Chi tiết nhân vật. Chỉ suy ra dữ liệu để
 * hiển thị: quyền nâng cấp/chi phí luôn do server quyết (`derived.levelUp`).
 */
import type { SkillKind, Slot, Stats, TargetShape, TargetingDef, UnitRole } from '../../../../contracts/battle';
import type { ContractDef, HeroDef, StageDef } from '../../../../contracts/content';
import type { LevelUpInfo } from '../../../../contracts/api';

export const STAT_KEYS = ['hp', 'atk', 'def', 'spd'] as const;
export type StatKey = (typeof STAT_KEYS)[number];

// ── Chia danh sách ──────────────────────────────────────────────────────────────────
export function splitRoster<T extends { id: string }>(
  heroes: readonly T[],
  roster: Readonly<Partial<Record<string, { level: number } | undefined>>>,
): { owned: T[]; missing: T[] } {
  const owned: T[] = [];
  const missing: T[] = [];
  for (const hero of heroes) {
    if (roster[hero.id]) owned.push(hero);
    else missing.push(hero);
  }
  return { owned, missing };
}

// ── Nguồn mở ────────────────────────────────────────────────────────────────────────
export type UnlockSourceView =
  | { kind: 'starter' }
  | { kind: 'stageReward'; stageId: string; stage: StageDef | null }
  | { kind: 'contract'; contractId: string; contract: ContractDef | null; cost: number | null };

export function unlockSourceView(
  hero: Pick<HeroDef, 'unlock'>,
  content: {
    stages: Readonly<Record<string, StageDef | undefined>>;
    contracts: Readonly<Record<string, ContractDef | undefined>>;
  },
): UnlockSourceView {
  const unlock = hero.unlock;
  switch (unlock.type) {
    case 'starter':
      return { kind: 'starter' };
    case 'stageReward':
      return { kind: 'stageReward', stageId: unlock.stageId, stage: content.stages[unlock.stageId] ?? null };
    case 'contract': {
      const contract = content.contracts[unlock.contractId] ?? null;
      return {
        kind: 'contract',
        contractId: unlock.contractId,
        contract,
        cost: contract ? contract.costTokens : null,
      };
    }
  }
}

// ── Chỉ số ──────────────────────────────────────────────────────────────────────────
export interface StatRow {
  stat: StatKey;
  value: number | null;
  next: number | null;
  /** Chênh lệch cấp kế − hiện tại; null khi thiếu một trong hai. */
  delta: number | null;
}

export function statRows(current: Stats | undefined | null, next: Stats | undefined | null): StatRow[] {
  return STAT_KEYS.map((stat) => {
    const value = current ? current[stat] : null;
    const nextValue = next ? next[stat] : null;
    return {
      stat,
      value,
      next: nextValue,
      delta: value !== null && nextValue !== null ? nextValue - value : null,
    };
  });
}

// ── Nâng cấp ────────────────────────────────────────────────────────────────────────
export interface LevelUpView {
  canLevel: boolean;
  cost: number | null;
  reason: 'maxLevel' | 'notEnoughMaterials' | null;
  /** Vật Liệu còn thiếu (chỉ để hiển thị). */
  short: number;
}

export function levelUpView(
  info: LevelUpInfo | undefined | null,
  materials: number,
  level: number,
  maxLevel: number,
): LevelUpView {
  if (!info) {
    return { canLevel: false, cost: null, reason: level >= maxLevel ? 'maxLevel' : null, short: 0 };
  }
  const cost = info.cost ?? null;
  const short = info.reason === 'notEnoughMaterials' && cost !== null ? Math.max(0, cost - materials) : 0;
  return { canLevel: info.ok, cost, reason: info.reason ?? null, short };
}

// ── Kỹ năng ─────────────────────────────────────────────────────────────────────────
export interface SkillMeta {
  energy: { kind: 'cost' | 'gain'; amount: number } | null;
  cooldown: number | null;
  shape: TargetShape | null;
  pierce: boolean;
}

export function skillMeta(skill: {
  kind: SkillKind;
  cost: number;
  energyGain: number;
  cooldown: number;
  targeting: TargetingDef | null | undefined;
}): SkillMeta {
  let energy: SkillMeta['energy'] = null;
  if (skill.kind === 'active') energy = { kind: 'cost', amount: skill.cost };
  else if (skill.kind === 'basic') energy = { kind: 'gain', amount: skill.energyGain };

  let cooldown: number | null = null;
  if (skill.cooldown > 0) cooldown = skill.cooldown;
  else if (skill.kind === 'active') cooldown = 0;

  const targeting = skill.targeting ?? null;
  const pierce =
    targeting !== null &&
    targeting.side === 'enemy' &&
    targeting.pierce &&
    (targeting.shape === 'single' || targeting.shape === 'row');
  return { energy, cooldown, shape: targeting ? targeting.shape : null, pierce };
}

// ── Đội hình ────────────────────────────────────────────────────────────────────────
/** Slot của nhân vật trong đội (đầu tiên tìm thấy), null nếu không có. */
export function formationSlotOf(slots: readonly (string | null | undefined)[], heroId: string): Slot | null {
  const index = slots.indexOf(heroId);
  return index >= 0 && index <= 5 ? (index as Slot) : null;
}

// ── Tìm & lọc ───────────────────────────────────────────────────────────────────────
/** Bỏ dấu tiếng Việt, hạ chữ thường, `đ` → `d`, gọn khoảng trắng. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export type RowFilter = 'any' | 'front' | 'back';

export interface RosterFilter {
  query: string;
  /** null = tất cả vai trò. */
  role: UnitRole | null;
  row: RowFilter;
  upgradable: boolean;
}

export const DEFAULT_FILTER: RosterFilter = { query: '', role: null, row: 'any', upgradable: false };

export function isFilterActive(filter: RosterFilter): boolean {
  return filter.query.trim() !== '' || filter.role !== null || filter.row !== 'any' || filter.upgradable;
}

export interface FilterContext {
  /** Dịch khoá chuỗi (nameKey/titleKey) ra chữ để so khớp. */
  text: (key: string) => string;
  /** Nâng cấp được theo server (`derived.levelUp[id]?.ok`). */
  canLevel: (heroId: string) => boolean;
}

interface FilterableHero {
  id: string;
  nameKey: string;
  titleKey: string;
  role: UnitRole;
  recommendedRow: 'front' | 'back';
}

export function filterHeroes<T extends FilterableHero>(
  heroes: readonly T[],
  filter: RosterFilter,
  ctx: FilterContext,
): T[] {
  const query = normalizeText(filter.query);
  return heroes.filter((hero) => {
    if (filter.role !== null && hero.role !== filter.role) return false;
    if (filter.row !== 'any' && hero.recommendedRow !== filter.row) return false;
    if (filter.upgradable && !ctx.canLevel(hero.id)) return false;
    if (query === '') return true;
    const haystack = normalizeText(`${ctx.text(hero.nameKey)} ${ctx.text(hero.titleKey)}`);
    return haystack.includes(query);
  });
}

/** Các vai trò CÓ trong danh sách, theo thứ tự xuất hiện đầu tiên. */
export function availableRoles(heroes: readonly { role: UnitRole }[]): UnitRole[] {
  const seen: UnitRole[] = [];
  for (const hero of heroes) if (!seen.includes(hero.role)) seen.push(hero.role);
  return seen;
}

const ROW_VALUES: readonly RowFilter[] = ['any', 'front', 'back'];

export function serializeFilter(filter: RosterFilter): string {
  return JSON.stringify(filter);
}

/** Đọc bộ lọc đã lưu; mọi dữ liệu hỏng/sai kiểu → mặc định (từng trường sai cũng về mặc định). */
export function deserializeFilter(raw: string | null | undefined, validRoles?: readonly string[]): RosterFilter {
  if (!raw) return { ...DEFAULT_FILTER };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_FILTER };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ...DEFAULT_FILTER };
  const record = data as Record<string, unknown>;
  const query = typeof record.query === 'string' ? record.query.slice(0, 80) : '';
  const role =
    typeof record.role === 'string' && (validRoles === undefined || validRoles.includes(record.role))
      ? (record.role as UnitRole)
      : null;
  const row = ROW_VALUES.find((value) => value === record.row) ?? 'any';
  const upgradable = record.upgradable === true;
  return { query, role, row, upgradable };
}

// ── So sánh hai nhân vật ────────────────────────────────────────────────────────────
export interface CompareRow {
  stat: StatKey;
  a: number | null;
  b: number | null;
  /** b − a; null khi thiếu một bên. */
  delta: number | null;
  /** So với nhân vật đang xem (a): b hơn / kém / bằng. */
  trend: 'more' | 'less' | 'equal' | null;
}

export function compareRows(a: Stats | undefined | null, b: Stats | undefined | null): CompareRow[] {
  return STAT_KEYS.map((stat) => {
    const av = a ? a[stat] : null;
    const bv = b ? b[stat] : null;
    if (av === null || bv === null) return { stat, a: av, b: bv, delta: null, trend: null };
    const delta = bv - av;
    return { stat, a: av, b: bv, delta, trend: delta > 0 ? 'more' : delta < 0 ? 'less' : 'equal' };
  });
}

// ── Nơi kiếm Đồng Vàng ──────────────────────────────────────────────────────────────
/** Màn ĐÃ QUA có `replayReward.materials` cao nhất (hoà → màn đứng trước); null nếu chưa qua màn nào. */
export function bestFarmStage<T extends { id: string; replayReward: { materials: number } }>(
  stages: readonly T[],
  profile: { stages: Readonly<Record<string, { clears: number } | undefined>> },
): T | null {
  let best: T | null = null;
  for (const stage of stages) {
    if ((profile.stages[stage.id]?.clears ?? 0) <= 0) continue;
    if (best === null || stage.replayReward.materials > best.replayReward.materials) best = stage;
  }
  return best !== null && best.replayReward.materials > 0 ? best : null;
}
