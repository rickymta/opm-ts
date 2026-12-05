/** Hồ sơ giả: mặc định, `derive`, các kịch bản (`scenario=`). */
import type { LadderEntry, ProfileDerived } from '../../contracts/api';
import type { HeroId, StageId, ZoneId } from '../../contracts/content';
import { HERO_IDS, STAGE_IDS } from '../../contracts/content';
import type { FormationSlots, Profile, Settings } from '../../contracts/profile';
import { PROFILE_VERSION } from '../../contracts/profile';
import { deriveSupply } from './supply';
import { BALANCE, BOT_BY_ID, CATALOG, CHALLENGES, CONTRACTS, HERO_BY_ID, STAGES, ZONE_BY_ID } from './content';

export type ScenarioName = 'fresh' | 'mid' | 'late' | 'complete' | 'battle' | 'legacy';
export const SCENARIOS: readonly ScenarioName[] = ['fresh', 'mid', 'late', 'complete', 'battle', 'legacy'];

export const DEFAULT_SETTINGS: Settings = { muted: false, volume: 0.7, reducedMotion: 'system', battleSpeed: 'normal', autoBattle: false, logCollapsed: false };
export const EMPTY_SLOTS = (): FormationSlots => [null, null, null, null, null, null];

export function newProfile(settings?: Settings): Profile {
  return {
    version: PROFILE_VERSION,
    resources: { ...BALANCE.startingResources },
    roster: { de_chan: { level: 1 }, tia_noi: { level: 1 }, va_mach: { level: 1 } },
    formations: { campaign: [null, 'de_chan', null, 'va_mach', 'tia_noi', null], arena: [null, 'de_chan', null, 'va_mach', 'tia_noi', null] },
    policies: { campaign: 'reserve', arena: 'reserve' },
    stages: {}, contracts: [], challenges: {},
    arena: { rating: BALANCE.arena.startRating, wins: 0, losses: 0, draws: 0, bots: {} },
    claimedTx: [], recentRunTx: [], nextRunSeq: 1, tutorial: 'battle', faction: null, onboarding: 'common', endingSeen: false,
    settings: settings ? { ...settings } : { ...DEFAULT_SETTINGS },
    stats: { battles: 0, wins: 0, losses: 0, draws: 0, totalRounds: 0, heroUsage: {} },
    supply: { accrualStartAt: null, lastDailyDay: null, collectCount: 0, recentTx: [] },
  };
}

const cleared = (p: Profile, id: StageId): boolean => (p.stages[id]?.clears ?? 0) > 0;

export function derive(p: Profile, nowMs: number): ProfileDerived {
  const unlockedStageIds: StageId[] = [];
  let nextStageId: StageId | null = null;
  for (let i = 0; i < STAGES.length; i++) {
    const id = STAGES[i].id;
    if (i === 0 || cleared(p, STAGES[i - 1].id)) {
      unlockedStageIds.push(id);
      if (!nextStageId && !cleared(p, id)) nextStageId = id;
    } else break;
  }
  const unlockedZoneIds = CATALOG.zones.filter((z) => unlockedStageIds.includes(z.stageIds[0])).map((z) => z.id as ZoneId);
  const clearedCount = STAGES.filter((s) => cleared(p, s.id)).length;
  const arenaUnlocked = cleared(p, 'z1s4');
  const entries: Omit<LadderEntry, 'rank'>[] = CATALOG.arenaBots.map((b) => {
    const r = p.arena.bots[b.id] ?? { wins: 0, losses: 0, draws: 0 };
    return { id: b.id, nameKey: b.nameKey, isPlayer: false, rating: b.rating, wins: r.losses, losses: r.wins };
  });
  entries.push({ id: 'player', nameKey: null, isPlayer: true, rating: p.arena.rating, wins: p.arena.wins, losses: p.arena.losses });
  const ladder: LadderEntry[] = entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e.rating - a.e.rating || Number(a.e.isPlayer) - Number(b.e.isPlayer) || a.i - b.i)
    .map((x, idx) => ({ ...x.e, rank: idx + 1 }));
  const levelUp: ProfileDerived['levelUp'] = {};
  for (const id of HERO_IDS) {
    const r = p.roster[id];
    if (!r) continue;
    if (r.level >= BALANCE.maxLevel) levelUp[id] = { cost: null, ok: false, reason: 'maxLevel' };
    else {
      const cost = BALANCE.levelUpCost[r.level];
      const ok = p.resources.materials >= cost;
      levelUp[id] = { cost, ok, reason: ok ? null : 'notEnoughMaterials' };
    }
  }
  const power = (slots: FormationSlots): number => {
    let sum = 0;
    for (const h of slots) {
      if (!h || !p.roster[h]) continue;
      const s = CATALOG.heroStats[h][Math.min(p.roster[h]!.level, BALANCE.maxLevel)];
      sum += Math.round(s.hp / 10 + s.atk + s.def);
    }
    return sum;
  };
  return {
    unlockedZoneIds, unlockedStageIds, nextStageId, campaignComplete: clearedCount === STAGES.length,
    campaignProgress: { cleared: clearedCount, total: STAGES.length },
    availableContractIds: CONTRACTS.filter((c) => !p.contracts.includes(c.id) && (!c.requiresStageId || cleared(p, c.requiresStageId))).map((c) => c.id),
    unlockedChallengeIds: CHALLENGES.filter((c) => !c.requiresStageId || cleared(p, c.requiresStageId)).map((c) => c.id),
    arenaUnlocked, ladder, levelUp, teamPower: { campaign: power(p.formations.campaign), arena: power(p.formations.arena) },
    supply: deriveSupply(p, nowMs),
  };
}

/** Migration v2 → v3 → v4 như server: faction null; onboarding 'common' nếu chưa qua màn nào và tutorial còn 'battle', ngược lại 'faction'. */
export function migrateLegacyProfile(p: Profile): Profile {
  const raw = p as Partial<Profile> & Pick<Profile, 'stages' | 'tutorial'>;
  if (raw.faction === undefined) raw.faction = null;
  if (raw.onboarding === undefined) {
    const anyCleared = Object.values(raw.stages).some((s) => (s?.clears ?? 0) > 0);
    raw.onboarding = !anyCleared && raw.tutorial === 'battle' ? 'common' : 'faction';
  }
  // v3 → v4: khối `supply` mặc định (như server: không đụng trường nào khác).
  if (raw.supply === undefined) raw.supply = { accrualStartAt: null, lastDailyDay: null, collectCount: 0, recentTx: [] };
  raw.version = PROFILE_VERSION;
  return raw as Profile;
}

// ── Kịch bản ──
function clearStages(p: Profile, upTo: StageId | null): void {
  for (const s of STAGES) {
    p.stages[s.id] = { clears: 1 + (s.index % 2), bestRounds: 5 + s.index };
    if (!p.claimedTx.includes(`stage:${s.id}:first`)) p.claimedTx.push(`stage:${s.id}:first`);
    p.stats.battles++; p.stats.wins++; p.stats.totalRounds += 5 + s.index;
    if (s.id === upTo) return;
  }
}
const own = (p: Profile, levels: Partial<Record<HeroId, number>>): void => {
  p.roster = {};
  for (const [h, l] of Object.entries(levels)) p.roster[h as HeroId] = { level: l as number };
};

export function scenarioProfile(name: ScenarioName, keep?: Settings): Profile {
  const p = newProfile(keep);
  if (name === 'fresh') return p;
  p.tutorial = 'done';
  // Kịch bản đã qua phần tân thủ: coi như đã chọn phe và xong phần mở đầu.
  p.faction = 'pirate';
  p.onboarding = 'done';
  if (name === 'mid') {
    clearStages(p, 'z1s4');
    own(p, { de_chan: 4, tia_noi: 3, va_mach: 3, canh_vit: 2, do_song: 1 });
    p.resources = { materials: 320, tokens: 4 };
    p.formations.campaign = ['canh_vit', 'de_chan', null, 'va_mach', 'tia_noi', 'do_song'];
    p.formations.arena = [null, 'de_chan', null, 'va_mach', 'tia_noi', null];
    p.challenges = {};
  } else if (name === 'legacy') {
    // Hồ sơ cũ (trước v3): giữ tiến độ, chưa có phe; được nhắc chọn phe, không bị chặn.
    clearStages(p, 'z1s3');
    own(p, { de_chan: 3, tia_noi: 3, va_mach: 2, canh_vit: 1 });
    p.resources = { materials: 180, tokens: 2 };
    p.formations.campaign = ['canh_vit', 'de_chan', null, 'va_mach', 'tia_noi', null];
    p.faction = null;
    p.onboarding = 'faction';
  } else if (name === 'late') {
    clearStages(p, 'z3s3');
    own(p, { de_chan: 9, tia_noi: 9, va_mach: 8, canh_vit: 8, do_song: 7, khoan_tang: 8, diem_neo: 7, mu_suong: 6 });
    p.contracts = ['hd_diem_neo', 'hd_mu_suong'];
    p.claimedTx.push('contract:hd_diem_neo', 'contract:hd_mu_suong');
    p.resources = { materials: 900, tokens: 6 };
    p.formations.campaign = ['diem_neo', 'de_chan', 'canh_vit', 'va_mach', 'tia_noi', 'khoan_tang'];
    p.challenges = { tt_song_sot_1: { clears: 1, bestRounds: 5 }, tt_bao_ve_1: { clears: 2, bestRounds: 7 } };
    p.claimedTx.push('challenge:tt_song_sot_1:first', 'challenge:tt_bao_ve_1:first');
    p.arena = { rating: 1090, wins: 2, losses: 1, draws: 0, bots: { bot_bua_ta: { wins: 2, losses: 0, draws: 0 }, bot_tuong_thanh: { wins: 0, losses: 1, draws: 0 } } };
    p.claimedTx.push('arena:bot_bua_ta:first');
  } else if (name === 'complete') {
    clearStages(p, null);
    own(p, { de_chan: 12, tia_noi: 12, va_mach: 11, canh_vit: 10, do_song: 10, khoan_tang: 10, diem_neo: 9, mu_suong: 9 });
    p.contracts = ['hd_diem_neo', 'hd_mu_suong'];
    p.claimedTx.push('contract:hd_diem_neo', 'contract:hd_mu_suong');
    p.resources = { materials: 1500, tokens: 10 };
    p.formations.campaign = ['diem_neo', 'de_chan', 'canh_vit', 'va_mach', 'tia_noi', 'khoan_tang'];
    p.endingSeen = false;
  } else {
    // battle: khu 1–2 xong, khu 3 mở tới boss
    clearStages(p, 'z3s3');
    own(p, { de_chan: 9, tia_noi: 9, va_mach: 8, canh_vit: 8, diem_neo: 7, do_song: 7, khoan_tang: 8 });
    p.contracts = ['hd_diem_neo'];
    p.claimedTx.push('contract:hd_diem_neo');
    p.resources = { materials: 640, tokens: 6 };
    p.formations.campaign = ['diem_neo', 'de_chan', null, 'va_mach', 'tia_noi', 'canh_vit'];
    p.policies.campaign = 'fortify';
    p.challenges = { tt_song_sot_1: { clears: 1, bestRounds: 5 } };
    p.claimedTx.push('challenge:tt_song_sot_1:first');
    p.arena = { rating: 1040, wins: 1, losses: 0, draws: 0, bots: { bot_bua_ta: { wins: 1, losses: 0, draws: 0 } } };
    p.claimedTx.push('arena:bot_bua_ta:first');
  }
  for (const id of HERO_IDS) if (p.roster[id]) p.stats.heroUsage[id] = 3;
  void HERO_BY_ID; void BOT_BY_ID; void ZONE_BY_ID; void STAGE_IDS;
  return p;
}
