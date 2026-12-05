/** Dựng `BattleSetup` từ hồ sơ + nội dung (dùng cho startBattle và kịch bản trình diễn). */
import type { BattleSetup, Slot, UnitPlacement } from '../../contracts/battle';
import type { EnemyId, EnemyPlacement, HeroId } from '../../contracts/content';
import type { BattleMode, FormationErrorCode, FormationSlots, Profile } from '../../contracts/profile';
import type { PolicyId } from '../../contracts/battle';
import { BOT_BY_ID, CHALLENGE_BY_ID, STAGE_BY_ID, enemyTemplate, heroTemplate } from './content';

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Kiểm tra đội hình; trả danh sách mã lỗi (rỗng = hợp lệ). */
export function checkFormation(p: Profile, slots: unknown, maxUnits: number, blockedSlot: number | null = null): FormationErrorCode[] {
  const codes = new Set<FormationErrorCode>();
  if (!Array.isArray(slots) || slots.length !== 6) return ['invalidSlot'];
  const seen = new Set<string>();
  let n = 0;
  slots.forEach((h, i) => {
    if (h === null || h === undefined) return;
    n++;
    if (typeof h !== 'string' || !p.roster[h as HeroId]) codes.add('notOwned');
    if (seen.has(h as string)) codes.add('duplicateHero');
    seen.add(h as string);
    if (blockedSlot === i) codes.add('slotBlocked');
  });
  if (n === 0) codes.add('emptyTeam');
  if (n > maxUnits) codes.add('tooManyUnits');
  return [...codes];
}

const place = (e: EnemyPlacement): UnitPlacement => ({ ...enemyTemplate(e.enemyId, e.level), slot: e.slot });

export interface SetupOpts { policy: PolicyId; enemyPolicy?: PolicyId | null; seedKey: string }

export function buildSetup(p: Profile, mode: BattleMode, contentId: string, slots: FormationSlots, o: SetupOpts): BattleSetup {
  const units: UnitPlacement[] = [];
  slots.forEach((h, i) => { if (h) units.push({ ...heroTemplate(h, p.roster[h]!.level), slot: i as Slot }); });
  const seed = hashSeed(o.seedKey);
  const summons = (list: { enemyId: EnemyId | null; level: number }[] | undefined) =>
    Object.fromEntries((list ?? []).filter((s) => s.enemyId).map((s) => [s.enemyId as string, enemyTemplate(s.enemyId as EnemyId, s.level)]));
  if (mode === 'stage') {
    const s = STAGE_BY_ID[contentId as keyof typeof STAGE_BY_ID];
    return { seed, ally: { units, policy: o.policy, ai: { style: 'balanced' } },
      enemy: { waves: s.waves.map((w) => w.map(place)), policy: o.enemyPolicy === undefined ? s.enemyPolicy : o.enemyPolicy, ai: s.enemyAi },
      summonTemplates: summons(s.summons), objective: {} };
  }
  if (mode === 'challenge') {
    const c = CHALLENGE_BY_ID[contentId];
    if (c.device?.enemyId) units.push({ ...enemyTemplate(c.device.enemyId, c.device.level), slot: c.device.slot });
    return { seed, ally: { units, policy: o.policy, ai: { style: 'balanced' } },
      enemy: { waves: c.waves.map((w) => w.map(place)), policy: c.enemyPolicy, ai: c.enemyAi },
      summonTemplates: summons(c.summons), objective: c.objective };
  }
  const b = BOT_BY_ID[contentId];
  const botUnits: UnitPlacement[] = b.team.map((m) => ({ ...heroTemplate(m.heroId, m.level), slot: m.slot }));
  return { seed, ally: { units, policy: o.policy, ai: { style: 'balanced' } },
    enemy: { waves: [botUnits], policy: b.policy, ai: b.ai }, summonTemplates: {}, objective: {} };
}
