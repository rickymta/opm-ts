/** Nội dung giả cho chế độ dev `?mock=1` — phản chiếu `server/src/TramCongHuong.Content` (id, chỉ số, kỹ năng). */
import type {
  AiProfile, BattleRules, EffectDef, EffectSelector, PassiveCondition, PassiveDef, PolicyId, ScriptDef,
  SkillDef, StatusId, Stats, TargetingDef, UnitRole, UnitTemplate,
} from '../../contracts/battle';
import type {
  ArenaBotDef, BalanceConfig, ChallengeDef, ContractDef, EnemyDef, EnemyId, EnemyPlacement, HeroDef, HeroId,
  Reward, StageDef, StageId, UnlockSource, ZoneDef,
} from '../../contracts/content';
import { ENEMY_IDS, HERO_IDS, STAGE_IDS } from '../../contracts/content';
import type { ContentCatalog } from '../../contracts/api';
import type { GuildConfig } from '../../contracts/content';
import { GUILD_EMBLEM_IDS } from '../../contracts/guild';

type Vfx = NonNullable<SkillDef['vfx']>;
type Sel = EffectSelector;

// ── DSL ngắn ──
const T = {
  enemy: { side: 'enemy', shape: 'single', pierce: false } as TargetingDef,
  enemyPierce: { side: 'enemy', shape: 'single', pierce: true } as TargetingDef,
  column: { side: 'enemy', shape: 'column', pierce: false } as TargetingDef,
  row: { side: 'enemy', shape: 'row', pierce: false } as TargetingDef,
  all: { side: 'enemy', shape: 'all', pierce: false } as TargetingDef,
  ally: { side: 'ally', shape: 'single', pierce: false } as TargetingDef,
  self: { side: 'self', shape: 'self', pierce: false } as TargetingDef,
};
const dmg = (power: number, to?: Sel, bonus?: { status: StatusId; pct: number }): EffectDef =>
  ({ type: 'damage', power, to: to ?? null, ...(bonus ? { bonusVsStatus: bonus } : {}) });
const heal = (atkScale: number | null, pctMaxHp: number | null, to?: Sel): EffectDef =>
  ({ type: 'heal', atkScale, pctMaxHp, to: to ?? null });
const shield = (pctMaxHp: number, to?: Sel): EffectDef => ({ type: 'shield', atkScale: null, pctMaxHp, to: to ?? null });
const status = (id: StatusId, duration: number, o: { value?: number; scale?: number; chance?: number; to?: Sel } = {}): EffectDef =>
  ({ type: 'status', status: id, duration, value: o.value ?? null, valueAtkScale: o.scale ?? null, chance: o.chance ?? null, to: o.to ?? null });
const energy = (amount: number, side: 'own' | 'opponent' = 'own'): EffectDef => ({ type: 'energy', amount, side });
const summon = (templateId: string, count: number): EffectDef => ({ type: 'summon', templateId, count });
const mod = (stat: 'damageDealtPct' | 'damageTakenPct' | 'healDonePct', value: number, condition?: PassiveCondition): PassiveDef =>
  ({ type: 'modifier', stat, value, condition: condition ?? null });
const trig = (on: 'roundStart' | 'roundEnd' | 'waveStart' | 'onKill', condition: PassiveCondition | null, ...effects: EffectDef[]): PassiveDef =>
  ({ type: 'trigger', on, condition, effects });

const sk = (id: string, kind: SkillDef['kind'], cost: number, cooldown: number, targeting: TargetingDef | null,
  vfx: Vfx | null, effects: EffectDef[], extra: Partial<SkillDef> = {}): SkillDef => ({
  id, kind, nameKey: `skill.${id}.name`, descKey: `skill.${id}.desc`, cost,
  energyGain: kind === 'basic' ? 1 : 0, cooldown, targeting, effects, vfx, ...extra,
});
const basic = (id: string, power: number, o: { pierce?: boolean; vfx?: Vfx; extra?: EffectDef[] } = {}): SkillDef =>
  sk(id, 'basic', 0, 0, o.pierce ? T.enemyPierce : T.enemy, o.vfx ?? 'strike', [dmg(power), ...(o.extra ?? [])]);
const active = (id: string, cost: number, cooldown: number, t: TargetingDef, vfx: Vfx, ...effects: EffectDef[]): SkillDef =>
  sk(id, 'active', cost, cooldown, t, vfx, effects);
const passive = (id: string, ...passives: PassiveDef[]): SkillDef => sk(id, 'passive', 0, 0, null, null, [], { passives });
const scripted = (id: string, t: TargetingDef, vfx: Vfx, channel: SkillDef['channel'], ...effects: EffectDef[]): SkillDef =>
  sk(id, 'scripted', 0, 0, t, vfx, effects, { channel: channel ?? null });
const script = (...steps: [string, string?][]): ScriptDef => ({ pattern: steps.map(([skillId, fb]) => ({ skillId, fallbackSkillId: fb ?? null })) });

const st = (hp: number, atk: number, def: number, spd: number): Stats => ({ hp, atk, def, spd });

// ── Nhân vật ──
const hero = (id: HeroId, role: UnitRole, row: 'front' | 'back', unlock: UnlockSource, base: Stats, skills: SkillDef[]): HeroDef => ({
  id, nameKey: `hero.${id}.name`, titleKey: `hero.${id}.title`, loreKey: `hero.${id}.lore`, role, baseStats: base,
  skills, tags: [role], unlock, recommendedRow: row,
});
const starter: UnlockSource = { type: 'starter' };

export const HEROES: HeroDef[] = [
  hero('de_chan', 'tank', 'front', starter, st(560, 46, 60, 82), [
    basic('de_chan_basic', 1.0),
    active('de_chan_skill', 2, 2, T.enemy, 'slam', dmg(1.1), shield(22, 'self'), status('taunt', 2, { to: 'self' })),
    passive('de_chan_passive', mod('damageTakenPct', -15, { selfInFront: true })),
  ]),
  hero('tia_noi', 'striker', 'back', starter, st(300, 90, 24, 112), [
    basic('tia_noi_basic', 1.0, { vfx: 'beam' }),
    active('tia_noi_skill', 3, 0, T.enemy, 'beam', dmg(2.3, undefined, { status: 'mark', pct: 30 })),
    passive('tia_noi_passive', trig('onKill', null, energy(1))),
  ]),
  hero('va_mach', 'healer', 'back', starter, st(340, 62, 30, 96), [
    basic('va_mach_basic', 0.9, { vfx: 'pulse' }),
    active('va_mach_skill', 2, 0, T.ally, 'heal', heal(2.0, 10), { type: 'cleanse', count: null, to: null }),
    passive('va_mach_passive', trig('roundEnd', null, heal(null, 6, 'lowestHpAlly'))),
  ]),
  hero('canh_vit', 'striker', 'front', { type: 'stageReward', stageId: 'z1s1' }, st(320, 78, 28, 106), [
    basic('canh_vit_basic', 1.0, { vfx: 'spin' }),
    active('canh_vit_skill', 3, 0, T.column, 'spin', dmg(1.5)),
    passive('canh_vit_passive', mod('damageDealtPct', 20, { otherHpAbovePct: 80 })),
  ]),
  hero('diem_neo', 'support', 'front', { type: 'contract', contractId: 'hd_diem_neo' }, st(480, 50, 52, 86), [
    basic('diem_neo_basic', 0.9),
    active('diem_neo_skill', 3, 2, T.self, 'shield', shield(16, 'allAllies'), status('taunt', 2, { to: 'self' })),
    passive('diem_neo_passive', trig('roundStart', null, shield(6, 'lowestHpAlly'))),
  ]),
  hero('do_song', 'controller', 'back', { type: 'stageReward', stageId: 'z1s4' }, st(290, 70, 24, 122), [
    basic('do_song_basic', 0.9, { vfx: 'pulse' }),
    active('do_song_skill', 2, 0, T.enemyPierce, 'pulse', dmg(1.2), status('mark', 2, { value: 25 })),
    passive('do_song_passive', trig('waveStart', null, status('mark', 2, { value: 25, to: 'highestAtkEnemy' }))),
  ]),
  hero('mu_suong', 'controller', 'back', { type: 'contract', contractId: 'hd_mu_suong' }, st(310, 66, 28, 100), [
    basic('mu_suong_basic', 0.9, { vfx: 'mist' }),
    active('mu_suong_skill', 3, 1, T.all, 'mist', dmg(0.6), status('slow', 2, { value: 30 })),
    passive('mu_suong_passive', mod('damageDealtPct', 25, { otherHasStatus: 'slow' })),
  ]),
  hero('khoan_tang', 'striker', 'back', { type: 'stageReward', stageId: 'z2s4' }, st(340, 86, 30, 90), [
    basic('khoan_tang_basic', 1.0, { vfx: 'drill' }),
    active('khoan_tang_skill', 3, 0, T.enemyPierce, 'drill', dmg(2.0), status('defDown', 2, { value: 25 })),
    passive('khoan_tang_passive', mod('damageDealtPct', 25, { otherInBack: true })),
  ]),
];

// ── Địch ──
const enemy = (id: EnemyId, role: UnitRole, base: Stats, skills: SkillDef[], o: {
  tags?: string[]; script?: ScriptDef; boss?: boolean; inert?: boolean; pattern?: boolean } = {}): EnemyDef => ({
  id, nameKey: `enemy.${id}.name`, descKey: `enemy.${id}.desc`, role, baseStats: base, skills, tags: o.tags ?? [],
  script: o.script ?? null, isBoss: o.boss ? true : null, inert: o.inert ? true : null,
  patternKey: o.pattern ? `enemy.${id}.pattern` : null, counterKey: o.pattern ? `enemy.${id}.counter` : null,
});

export const ENEMIES: EnemyDef[] = [
  enemy('kep_neo', 'minion', st(240, 60, 22, 92), [basic('kep_neo_basic', 1.0), active('kep_neo_skill', 2, 0, T.enemy, 'strike', dmg(1.5))]),
  enemy('tru_chan', 'tank', st(520, 40, 52, 70), [
    basic('tru_chan_basic', 0.8),
    active('tru_chan_skill', 3, 2, T.self, 'shield', shield(25, 'self'), status('taunt', 2, { to: 'self' })),
    passive('tru_chan_passive', mod('damageTakenPct', -10, { selfInFront: true })),
  ]),
  enemy('bo_sac', 'support', st(260, 36, 20, 80), [scripted('bo_sac_sac', T.self, 'heal', null, heal(null, 10, 'lowestHpAlly'))],
    { tags: ['charger'], script: script(['bo_sac_sac']) }),
  enemy('sung_dinh', 'striker', st(230, 70, 18, 104), [
    basic('sung_dinh_basic', 0.9, { pierce: true, vfx: 'beam' }),
    active('sung_dinh_skill', 3, 0, T.enemyPierce, 'beam', dmg(1.6), status('defDown', 2)),
  ]),
  enemy('cau_truc', 'boss', st(1700, 68, 40, 88), [
    scripted('cau_kep', T.enemy, 'slam', null, dmg(1.3)),
    scripted('cau_quat_xich', T.row, 'sweep', null, dmg(1.5)),
    basic('cau_truc_basic', 1.0, { vfx: 'slam' }),
    passive('cau_truc_passive', mod('damageTakenPct', -30, { allyWithTagAlive: 'charger' })),
  ], { boss: true, pattern: true, script: script(['cau_kep'], ['cau_kep'], ['cau_quat_xich']) }),

  enemy('day_leo', 'minion', st(260, 58, 24, 94), [
    basic('day_leo_basic', 0.8, { vfx: 'spore', extra: [status('corrode', 2, { scale: 0.25, chance: 0.5 })] }),
    active('day_leo_skill', 2, 0, T.enemy, 'spore', dmg(1.2), status('corrode', 3, { scale: 0.35 })),
  ]),
  enemy('bau_bao_tu', 'support', st(250, 44, 20, 86), [
    basic('bau_bao_tu_basic', 0.6, { vfx: 'spore' }),
    active('bau_bao_tu_skill', 2, 1, T.self, 'spore', status('regen', 2, { scale: 0.5, to: 'allAllies' })),
  ]),
  enemy('ong_tho', 'minion', st(190, 56, 16, 125), [
    basic('ong_tho_basic', 0.8, { extra: [status('mark', 1, { chance: 0.4 })] }),
    active('ong_tho_skill', 2, 0, T.enemyPierce, 'strike', dmg(1.1), status('mark', 2)),
  ]),
  enemy('tuong_re', 'tank', st(640, 40, 64, 60), [
    basic('tuong_re_basic', 0.5, { vfx: 'slam' }),
    passive('tuong_re_passive', trig('roundStart', { selfInFront: true }, status('taunt', 1, { to: 'self' }))),
  ], { tags: ['wall'] }),
  enemy('mam_non', 'minion', st(140, 52, 14, 100), [
    basic('mam_non_basic', 0.7),
    passive('mam_non_passive', mod('damageDealtPct', 20, { otherHasStatus: 'corrode' })),
  ]),
  enemy('tim_re', 'boss', st(2000, 62, 44, 84), [
    scripted('tim_gai', T.enemyPierce, 'spore', null, dmg(1.2), status('corrode', 3, { scale: 0.3 })),
    scripted('tim_nay_mam', T.self, 'spore', null, summon('mam_non', 2)),
    scripted('tim_hut_nhua', T.all, 'wave', null, dmg(0.6), heal(null, 6, 'self')),
    basic('tim_re_basic', 1.0, { vfx: 'spore' }),
    passive('tim_re_passive', trig('roundEnd', { allyWithTagAlive: 'wall' }, heal(null, 4, 'self'))),
  ], { boss: true, pattern: true, script: script(['tim_gai'], ['tim_nay_mam', 'tim_gai'], ['tim_hut_nhua']) }),

  enemy('tu_phong', 'striker', st(270, 64, 24, 92), [basic('tu_phong_basic', 0.9, { vfx: 'pulse' }), active('tu_phong_skill', 3, 1, T.row, 'sweep', dmg(1.1))]),
  enemy('may_ham', 'controller', st(250, 52, 22, 98), [
    basic('may_ham_basic', 0.8, { vfx: 'wave', extra: [status('slow', 2, { chance: 0.5 })] }),
    active('may_ham_skill', 2, 0, T.enemyPierce, 'wave', dmg(1.0), status('slow', 2), energy(-1, 'opponent')),
  ]),
  enemy('linh_vanh_dai', 'striker', st(330, 82, 30, 108), [
    basic('linh_vanh_dai_basic', 1.0),
    active('linh_vanh_dai_skill', 3, 0, T.enemy, 'slam', dmg(1.7), status('atkUp', 2, { value: 20, to: 'self' })),
    passive('linh_vanh_dai_passive', mod('damageDealtPct', 15, { otherHpBelowPct: 50 })),
  ]),
  enemy('coc_phat_xung', 'minion', st(150, 40, 12, 70), [scripted('coc_xung', T.enemyPierce, 'pulse', null, dmg(0.5))],
    { tags: ['emitter'], script: script(['coc_xung']) }),
  enemy('bao_vanh_dai', 'boss', st(2200, 72, 46, 90), [
    scripted('bao_ho_quang', T.enemyPierce, 'beam', null, dmg(1.3), status('slow', 2)),
    scripted('bao_quet', T.column, 'wave', { linkTag: 'emitter', onFizzle: [status('defDown', 2, { value: 40, to: 'self' })] }, dmg(2.4)),
    scripted('bao_tai_lap', T.self, 'pulse', null, summon('coc_phat_xung', 1)),
    basic('bao_vanh_dai_basic', 1.0, { vfx: 'beam' }),
    passive('bao_vanh_dai_passive', mod('damageTakenPct', -20, { allyWithTagAlive: 'emitter' })),
  ], { boss: true, pattern: true, script: script(['bao_ho_quang'], ['bao_quet', 'bao_ho_quang'], ['bao_ho_quang'],
    ['bao_quet', 'bao_ho_quang'], ['bao_tai_lap', 'bao_ho_quang']) }),
  enemy('may_phat', 'device', st(520, 0, 30, 0), [], { tags: ['device'], inert: true }),
];

// ── Chiến dịch ──
const P = (enemyId: EnemyId, slot: EnemyPlacement['slot'], level: number): EnemyPlacement => ({ enemyId, slot, level });
const R = (materials: number, tokens: number, ...unlockHeroes: HeroId[]): Reward => ({ materials, tokens, unlockHeroes });
const ai = (style: AiProfile['style'], focusTag?: string): AiProfile => ({ style, focusTag: focusTag ?? null });

function stage(id: StageId, zoneId: StageDef['zoneId'], index: number, archetype: string, boss: boolean, rec: number,
  waves: EnemyPlacement[][], policy: PolicyId | null, aiStyle: AiProfile['style'], first: Reward, replay: number,
  o: { tutorial?: boolean; summons?: StageDef['summons'] } = {}): StageDef {
  return {
    id, zoneId, index, nameKey: `stage.${id}.name`, briefingKey: `stage.${id}.briefing`, isBoss: boss,
    tutorial: o.tutorial ? true : null, archetype, archetypeKey: `archetype.${archetype}`, waves, summons: o.summons ?? [],
    recommendedLevel: rec, enemyPolicy: policy, enemyAi: ai(aiStyle), firstClearReward: first,
    replayReward: R(replay, 0), hints: { mechanicKey: `hint.${id}.mechanic`, defeatKey: `hint.${id}.defeat` },
  };
}

export const ZONES: ZoneDef[] = [
  { id: 'ben_day_neo', index: 1, nameKey: 'zone.ben_day_neo.name', storyIntroKey: 'zone.ben_day_neo.intro', storyOutroKey: 'zone.ben_day_neo.outro',
    mechanicKeys: ['cover', 'shield_taunt'], stageIds: ['z1s1', 'z1s2', 'z1s3', 'z1s4'], bossId: 'cau_truc' },
  { id: 'vuon_noi', index: 2, nameKey: 'zone.vuon_noi.name', storyIntroKey: 'zone.vuon_noi.intro', storyOutroKey: 'zone.vuon_noi.outro',
    mechanicKeys: ['corrode', 'summon', 'mark'], stageIds: ['z2s1', 'z2s2', 'z2s3', 'z2s4'], bossId: 'tim_re' },
  { id: 'vanh_dai', index: 3, nameKey: 'zone.vanh_dai.name', storyIntroKey: 'zone.vanh_dai.intro', storyOutroKey: 'zone.vanh_dai.outro',
    mechanicKeys: ['slow', 'telegraph', 'row_attack'], stageIds: ['z3s1', 'z3s2', 'z3s3', 'z3s4'], bossId: 'bao_vanh_dai' },
];

export const STAGES: StageDef[] = [
  stage('z1s1', 'ben_day_neo', 1, 'swarm', false, 1, [[P('kep_neo', 0, 1), P('kep_neo', 1, 1), P('kep_neo', 4, 1)]], null, 'aggressive', R(120, 1, 'canh_vit'), 36, { tutorial: true }),
  stage('z1s2', 'ben_day_neo', 2, 'bulwark', false, 2, [[P('kep_neo', 0, 2), P('kep_neo', 1, 2), P('kep_neo', 2, 2)], [P('tru_chan', 1, 3), P('sung_dinh', 4, 3), P('kep_neo', 0, 3)]], 'fortify', 'defensive', R(140, 1), 42),
  stage('z1s3', 'ben_day_neo', 3, 'sustain', false, 3, [[P('tru_chan', 0, 3), P('bo_sac', 3, 3), P('kep_neo', 2, 3)], [P('tru_chan', 1, 4), P('bo_sac', 4, 4), P('sung_dinh', 5, 4), P('kep_neo', 0, 4)]], 'reserve', 'balanced', R(160, 1), 48),
  stage('z1s4', 'ben_day_neo', 4, 'sustain', true, 4, [[P('cau_truc', 1, 4), P('bo_sac', 4, 4), P('kep_neo', 0, 4), P('kep_neo', 2, 4)]], 'reserve', 'balanced', R(240, 2, 'do_song'), 72),
  stage('z2s1', 'vuon_noi', 1, 'corrosion', false, 5, [[P('day_leo', 0, 5), P('day_leo', 2, 5), P('bau_bao_tu', 4, 5)], [P('day_leo', 1, 6), P('ong_tho', 3, 6), P('ong_tho', 5, 6)]], null, 'balanced', R(260, 1), 78),
  stage('z2s2', 'vuon_noi', 2, 'thicket', false, 6, [[P('tuong_re', 0, 6), P('tuong_re', 1, 6), P('bau_bao_tu', 4, 6)], [P('tuong_re', 1, 7), P('day_leo', 0, 7), P('ong_tho', 5, 7), P('bau_bao_tu', 3, 7)]], 'fortify', 'defensive', R(290, 1), 87),
  stage('z2s3', 'vuon_noi', 3, 'hive', false, 7, [[P('mam_non', 0, 7), P('mam_non', 1, 7), P('mam_non', 2, 7), P('bau_bao_tu', 4, 7)], [P('mam_non', 0, 8), P('mam_non', 2, 8), P('day_leo', 1, 8), P('ong_tho', 3, 8), P('bau_bao_tu', 5, 8)]], null, 'aggressive', R(320, 1), 96),
  stage('z2s4', 'vuon_noi', 4, 'hive', true, 8, [[P('tim_re', 4, 8), P('tuong_re', 0, 8), P('tuong_re', 1, 8), P('bau_bao_tu', 5, 8)]], 'reserve', 'balanced', R(420, 2, 'khoan_tang'), 126, { summons: [{ enemyId: 'mam_non', level: 8 }] }),
  stage('z3s1', 'vanh_dai', 1, 'battery', false, 9, [[P('tu_phong', 0, 9), P('tu_phong', 2, 9), P('may_ham', 4, 9)], [P('linh_vanh_dai', 1, 10), P('tu_phong', 3, 10), P('tu_phong', 5, 10)]], 'reserve', 'aggressive', R(460, 1), 138),
  stage('z3s2', 'vanh_dai', 2, 'relay', false, 10, [[P('coc_phat_xung', 0, 10), P('coc_phat_xung', 2, 10), P('may_ham', 4, 10), P('tu_phong', 3, 10)], [P('linh_vanh_dai', 0, 10), P('linh_vanh_dai', 2, 10), P('may_ham', 4, 10)]], 'fortify', 'control', R(500, 1), 150),
  stage('z3s3', 'vanh_dai', 3, 'lockdown', false, 11, [[P('linh_vanh_dai', 0, 11), P('may_ham', 1, 11), P('linh_vanh_dai', 2, 11), P('tu_phong', 4, 11)], [P('linh_vanh_dai', 0, 12), P('linh_vanh_dai', 1, 12), P('may_ham', 3, 12), P('may_ham', 5, 12)]], 'reserve', 'control', R(540, 1), 162),
  stage('z3s4', 'vanh_dai', 4, 'relay', true, 12, [[P('bao_vanh_dai', 4, 12), P('coc_phat_xung', 0, 12), P('coc_phat_xung', 1, 12), P('coc_phat_xung', 2, 12), P('may_ham', 3, 12), P('linh_vanh_dai', 5, 12)]], 'fortify', 'balanced', R(600, 2), 180, { summons: [{ enemyId: 'coc_phat_xung', level: 12 }] }),
];

export const CONTRACTS: ContractDef[] = [
  { id: 'hd_diem_neo', heroId: 'diem_neo', costTokens: 3, requiresStageId: 'z1s2', nameKey: 'contract.hd_diem_neo.name', descKey: 'contract.hd_diem_neo.desc' },
  { id: 'hd_mu_suong', heroId: 'mu_suong', costTokens: 5, requiresStageId: 'z2s1', nameKey: 'contract.hd_mu_suong.name', descKey: 'contract.hd_mu_suong.desc' },
];

const hints = (id: string) => ({ mechanicKey: `hint.${id}.mechanic`, defeatKey: `hint.${id}.defeat` });
function challenge(id: string, kind: 'survival' | 'protect', requires: StageId, waves: EnemyPlacement[][], objective: ChallengeDef['objective'],
  maxAlly: number, rec: number, policy: PolicyId | null, aiProf: AiProfile, first: Reward, replay: number, device?: ChallengeDef['device']): ChallengeDef {
  return { id, kind, nameKey: `challenge.${id}.name`, descKey: `challenge.${id}.desc`, ruleKey: `challenge.${id}.rule`, requiresStageId: requires,
    waves, summons: [], objective, ...(device ? { device } : {}), maxAllyUnits: maxAlly, recommendedLevel: rec, enemyPolicy: policy,
    enemyAi: aiProf, firstClearReward: first, replayReward: R(replay, 0), hints: hints(id) };
}
export const CHALLENGES: ChallengeDef[] = [
  challenge('tt_song_sot_1', 'survival', 'z1s3', [[P('tru_chan', 0, 4), P('kep_neo', 1, 4), P('tru_chan', 2, 4), P('sung_dinh', 3, 4), P('bo_sac', 4, 4), P('sung_dinh', 5, 4)]], { surviveRounds: 5 }, 5, 4, 'reserve', ai('aggressive'), R(200, 2), 60),
  challenge('tt_song_sot_2', 'survival', 'z2s4', [[P('tuong_re', 0, 8), P('day_leo', 1, 8), P('tuong_re', 2, 8), P('ong_tho', 3, 8), P('bau_bao_tu', 4, 8), P('day_leo', 5, 8)]], { surviveRounds: 6 }, 6, 8, 'fortify', ai('aggressive'), R(340, 3), 100),
  challenge('tt_bao_ve_1', 'protect', 'z1s4', [[P('kep_neo', 0, 5), P('kep_neo', 1, 5), P('tru_chan', 2, 5), P('sung_dinh', 3, 5), P('sung_dinh', 5, 5)]], { protectTag: 'device' }, 5, 5, null, ai('aggressive', 'device'), R(280, 2), 80, { enemyId: 'may_phat', slot: 4, level: 5 }),
  challenge('tt_bao_ve_2', 'protect', 'z3s2', [[P('tu_phong', 0, 10), P('linh_vanh_dai', 1, 11), P('tu_phong', 2, 10), P('sung_dinh', 3, 10), P('ong_tho', 5, 11)]], { protectTag: 'device' }, 5, 11, 'reserve', ai('aggressive', 'device'), R(450, 3), 130, { enemyId: 'may_phat', slot: 4, level: 11 }),
];

const bot = (id: string, rating: number, policy: PolicyId, style: AiProfile['style'], reward: number, team: [HeroId, ArenaBotDef['team'][0]['slot'], number][]): ArenaBotDef => ({
  id, nameKey: `bot.${id}.name`, styleKey: `bot.${id}.style`, rating, team: team.map(([heroId, slot, level]) => ({ heroId, slot, level })),
  policy, ai: ai(style), firstWinReward: R(reward, 2), hints: hints(id),
});
export const BOTS: ArenaBotDef[] = [
  bot('bot_bua_ta', 1050, 'reserve', 'aggressive', 100, [['canh_vit', 1, 3], ['khoan_tang', 3, 3], ['tia_noi', 4, 3]]),
  bot('bot_tuong_thanh', 1120, 'fortify', 'defensive', 150, [['de_chan', 1, 5], ['diem_neo', 0, 5], ['va_mach', 4, 5]]),
  bot('bot_suong_mu', 1200, 'reserve', 'control', 200, [['tia_noi', 1, 7], ['mu_suong', 3, 7], ['do_song', 4, 7]]),
  bot('bot_xuyen_tang', 1290, 'fortify', 'balanced', 250, [['khoan_tang', 0, 9], ['va_mach', 4, 9], ['do_song', 5, 9]]),
];

export const BALANCE: BalanceConfig = {
  maxLevel: 12, heroGrowthPctPerLevel: 9, enemyGrowthPctPerLevel: 9,
  levelUpCost: [0, 40, 60, 80, 110, 140, 180, 220, 270, 320, 380, 450],
  startingResources: { materials: 0, tokens: 0 },
  arena: { startRating: 1000, winDelta: 30, lossDelta: -15, drawDelta: 0, maxAllyUnits: 3, repeatWinMaterials: 40 },
  campaign: { maxAllyUnits: 6 }, rules: {},
  dailyResetUtcOffsetMinutes: 120,
  supply: { unlockStageId: 'z1s3', baseRatePerHour: 6, ratePerClearedStage: 3, capHours: 8, dailyCrateRateHours: 3, dailyCrateTokens: 1 },
};

export const RULES: BattleRules = {
  maxRounds: 15, startEnergy: 2, energyCap: 8, reserveAmount: 1, fortifyThreshold: 5, fortifyShieldPct: 20, shieldCapPct: 60,
  maxAllyUnits: 6,
  statusDefaults: { mark: 25, slow: 30, taunt: 0, stun: 0, corrode: 10, regen: 10, atkUp: 20, defUp: 30, defDown: 25 },
};

export function statsAtLevel(base: Stats, level: number, growthPct: number): Stats {
  const m = 1 + (growthPct / 100) * (Math.max(1, level) - 1);
  const f = (v: number) => Math.round(v * m);
  return { hp: f(base.hp), atk: f(base.atk), def: f(base.def), spd: base.spd };
}


/** Bang Hội: số liệu ĐÚNG docs/DAC-TA-BANG-HOI.md mục 2 (server là nguồn thật; đây là bản sao cho mock). */
export const GUILD: GuildConfig = {
  unlockStageId: 'z1s4',
  createCostMaterials: 500,
  nameMinLength: 3, nameMaxLength: 16, mottoMaxLength: 60, noticeMaxLength: 300, noticeMaxLines: 6,
  maxOfficers: 3, leaveCooldownHours: 24, kickCooldownHours: 2, donationsPerDay: 1, raidsPerDay: 3, claimableExpiryDays: 7, maxKillRewardsPerWeek: 4,
  emblems: [...GUILD_EMBLEM_IDS],
  levels: [
    { level: 1, xpRequired: 0, capacity: 15 }, { level: 2, xpRequired: 1000, capacity: 18 }, { level: 3, xpRequired: 3000, capacity: 21 },
    { level: 4, xpRequired: 6000, capacity: 24 }, { level: 5, xpRequired: 10000, capacity: 27 }, { level: 6, xpRequired: 15000, capacity: 30 },
  ],
  donations: [
    { tier: 'small', materials: 100, guildXp: 10, contribution: 10 },
    { tier: 'medium', materials: 300, guildXp: 35, contribution: 30 },
    { tier: 'large', materials: 800, guildXp: 100, contribution: 70 },
  ],
  quests: [
    { id: 'q_campaign', counter: 'stageWins', target: 3, contribution: 20, guildXp: 30, nameKey: 'guildQuest.q_campaign.name', descKey: 'guildQuest.q_campaign.desc' },
    { id: 'q_arena', counter: 'arenaWins', target: 2, contribution: 20, guildXp: 30, nameKey: 'guildQuest.q_arena.name', descKey: 'guildQuest.q_arena.desc' },
    { id: 'q_challenge', counter: 'challengeClears', target: 1, contribution: 20, guildXp: 30, nameKey: 'guildQuest.q_challenge.name', descKey: 'guildQuest.q_challenge.desc' },
    { id: 'q_donate', counter: 'donations', target: 1, contribution: 10, guildXp: 20, nameKey: 'guildQuest.q_donate.name', descKey: 'guildQuest.q_donate.desc' },
    { id: 'q_raid', counter: 'raids', target: 1, contribution: 15, guildXp: 20, nameKey: 'guildQuest.q_raid.name', descKey: 'guildQuest.q_raid.desc' },
  ],
  raidReward: { baseContribution: 5, damagePerContribution: 1000, maxContribution: 25, guildXp: 5 },
  bosses: [
    {
      id: 'gb_ham_sat', tier: 1, nameKey: 'guildBoss.gb_ham_sat.name', descKey: 'guildBoss.gb_ham_sat.desc',
      enemyId: 'cau_truc', level: 6, bossSlot: 1, hpPerMember: 40000, battleHpCap: 8000, minMemberFactor: 5, maxMemberFactor: 30,
      escorts: [{ enemyId: 'kep_neo', slot: 0, level: 6 }, { enemyId: 'kep_neo', slot: 2, level: 6 }, { enemyId: 'bo_sac', slot: 4, level: 6 }],
      summons: [], enemyPolicy: 'reserve', enemyAi: ai('balanced'), killReward: R(150, 0), killContribution: 50,
    },
    {
      id: 'gb_san_ho', tier: 2, nameKey: 'guildBoss.gb_san_ho.name', descKey: 'guildBoss.gb_san_ho.desc',
      enemyId: 'tim_re', level: 9, bossSlot: 4, hpPerMember: 10000, battleHpCap: 8000, minMemberFactor: 5, maxMemberFactor: 30,
      escorts: [{ enemyId: 'tuong_re', slot: 0, level: 9 }, { enemyId: 'tuong_re', slot: 1, level: 9 }, { enemyId: 'bau_bao_tu', slot: 5, level: 9 }],
      summons: [{ enemyId: 'mam_non', level: 9 }], enemyPolicy: 'reserve', enemyAi: ai('balanced'), killReward: R(250, 0), killContribution: 50,
    },
    {
      id: 'gb_mat_bao', tier: 3, nameKey: 'guildBoss.gb_mat_bao.name', descKey: 'guildBoss.gb_mat_bao.desc',
      enemyId: 'bao_vanh_dai', level: 12, bossSlot: 4, hpPerMember: 17000, battleHpCap: 8000, minMemberFactor: 5, maxMemberFactor: 30,
      escorts: [
        { enemyId: 'coc_phat_xung', slot: 0, level: 12 }, { enemyId: 'coc_phat_xung', slot: 1, level: 12 }, { enemyId: 'coc_phat_xung', slot: 2, level: 12 },
        { enemyId: 'may_ham', slot: 3, level: 12 }, { enemyId: 'linh_vanh_dai', slot: 5, level: 12 },
      ],
      summons: [{ enemyId: 'coc_phat_xung', level: 12 }], enemyPolicy: 'fortify', enemyAi: ai('balanced'), killReward: R(350, 0), killContribution: 50,
    },
  ],
  shop: [
    { id: 'shop_dv_s', nameKey: 'guildShop.shop_dv_s.name', costContribution: 40, reward: R(100, 0), weeklyLimit: 7, requiredLevel: 1 },
    { id: 'shop_dv_m', nameKey: 'guildShop.shop_dv_m.name', costContribution: 120, reward: R(320, 0), weeklyLimit: 3, requiredLevel: 2 },
    { id: 'shop_hl_1', nameKey: 'guildShop.shop_hl_1.name', costContribution: 250, reward: R(0, 1), weeklyLimit: 1, requiredLevel: 3 },
    { id: 'shop_dv_l', nameKey: 'guildShop.shop_dv_l.name', costContribution: 300, reward: R(850, 0), weeklyLimit: 1, requiredLevel: 4 },
    { id: 'shop_hl_2', nameKey: 'guildShop.shop_hl_2.name', costContribution: 450, reward: R(0, 2), weeklyLimit: 1, requiredLevel: 5 },
  ],
};

function buildCatalog(): ContentCatalog {
  const skills: Record<string, SkillDef> = {};
  for (const h of HEROES) for (const s of h.skills) skills[s.id] = s;
  for (const e of ENEMIES) for (const s of e.skills) skills[s.id] = s;
  const heroStats = {} as Record<HeroId, Stats[]>;
  for (const h of HEROES) {
    const arr: Stats[] = [];
    for (let l = 0; l <= BALANCE.maxLevel; l++) arr.push(statsAtLevel(h.baseStats, Math.max(1, l), BALANCE.heroGrowthPctPerLevel));
    heroStats[h.id] = arr;
  }
  return { version: 'mock-1', heroes: HEROES, enemies: ENEMIES, zones: ZONES, stages: STAGES, contracts: CONTRACTS,
    challenges: CHALLENGES, arenaBots: BOTS, balance: BALANCE, rules: RULES, skills, heroStats, guild: GUILD };
}

export const CATALOG: ContentCatalog = buildCatalog();

export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h])) as Record<HeroId, HeroDef>;
export const ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((e) => [e.id, e])) as Record<EnemyId, EnemyDef>;
export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s])) as Record<StageId, StageDef>;
export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
export const BOT_BY_ID = Object.fromEntries(BOTS.map((b) => [b.id, b]));
export const CONTRACT_BY_ID = Object.fromEntries(CONTRACTS.map((c) => [c.id, c]));
export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));

export function heroTemplate(id: HeroId, level: number): UnitTemplate {
  const h = HERO_BY_ID[id];
  return { defId: id, nameKey: h.nameKey, role: h.role, level, stats: CATALOG.heroStats[id][Math.min(level, BALANCE.maxLevel)],
    skills: h.skills, tags: h.tags };
}
export function enemyTemplate(id: EnemyId, level: number): UnitTemplate {
  const e = ENEMY_BY_ID[id];
  return { defId: id, nameKey: e.nameKey, role: e.role, level, stats: statsAtLevel(e.baseStats, level, BALANCE.enemyGrowthPctPerLevel),
    skills: e.skills, tags: e.tags, script: e.script ?? null, isBoss: e.isBoss ?? null, inert: e.inert ?? null };
}

// kiểm tra tĩnh: ID khớp hằng số hợp đồng
void HERO_IDS; void ENEMY_IDS; void STAGE_IDS;
