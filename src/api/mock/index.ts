/**
 * MOCK TRANSPORT (chỉ dev): máy chủ giả chạy trong trình duyệt, nói đúng hợp đồng `contracts/api.ts`.
 * Mở `/?mock=1`. Luật trận ở `sim.ts` chỉ là xấp xỉ đồ chơi, KHÔNG phải luật thật của game.
 */
import type {
  AuthRequest, AuthResponse, BattleActionRequest, BattleEnded, BattleUpdate, ContentCatalog, HubServerToClient, ProfileView,
  SettingsPatch, StartBattleRequest, UserInfo,
} from '../../contracts/api';
import type { BattleEvent, BattleState, PolicyId, Slot } from '../../contracts/battle';
import type { HeroId, Reward } from '../../contracts/content';
import type { BattleMode, BattleReport, FactionId, FormationErrorCode, FormationSlots, GrantedReward, Profile } from '../../contracts/profile';
import type { ApiError } from '../../contracts/api';
import { ApiFailure } from '../transport';
import type { ConnectionState, FormationKind, GameTransport } from '../transport';
import { BALANCE, BOT_BY_ID, CATALOG, CHALLENGE_BY_ID, CONTRACT_BY_ID, STAGE_BY_ID } from './content';
import { buildShowcaseState, SHOWCASE_BATTLE_ID, SHOWCASE_RUN_ID, SHOWCASE_SEQ } from './battleScenario';
import { claimDaily, collect } from './supply';
import { createGuildMock, createGuildWorld, GUILD_FLAGS, rebindGuildUser } from './guild';
import type { GuildFlag, MockGuildWorld } from './guild';
import type { GuildSettingsPatch } from '../../contracts/guild';
import { derive, migrateLegacyProfile, scenarioProfile, SCENARIOS } from './profile';
import type { ScenarioName } from './profile';
import { buildSetup, checkFormation, hashSeed } from './setup';
import { applyAction, chooseAction, createBattle, makeView, runEnemyTurns } from './sim';
import { registerMockStrings } from './strings';

export interface MockOptions {
  /** ms trễ cho HTTP và hub (mặc định 120; 0 = tức thì cho test). */
  latency?: number;
  /** `null` = không lưu; bỏ trống = `sessionStorage` nếu có. */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  scenario?: ScenarioName;
  /** Cứ n lệnh thì 1 lệnh bị từ chối `network`. */
  fail?: number;
  /** Trạng thái bang khởi đầu (cờ URL `guild=`); mặc định `none`. */
  guild?: GuildFlag;
}

const STORAGE_KEY = 'tch.mock';

interface ActiveBattle { id: string; mode: BattleMode; contentId: string; runId: string; seq: number; state: BattleState }
interface Persisted { scenario: ScenarioName; user: UserInfo; profile: Profile; battle: ActiveBattle | null; epoch: number; battleSeq: number; /** Độ lệch đồng hồ giả (ms), cộng bởi `__tchMock.advanceTime`. */ clockOffsetMs: number; /** Thế giới Bang Hội giả (`guild.ts`). */ guild: MockGuildWorld }

function readFlags(): { scenario?: ScenarioName; latency?: number; fail?: number; guild?: GuildFlag } {
  const loc = (globalThis as { location?: { search?: string } }).location;
  if (!loc?.search) return {};
  const q = new URLSearchParams(loc.search);
  const sc = q.get('scenario');
  const num = (k: string): number | undefined => { const v = q.get(k); return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined; };
  const gf = q.get('guild');
  return { scenario: SCENARIOS.includes(sc as ScenarioName) ? (sc as ScenarioName) : undefined, latency: num('latency'), fail: num('fail'), guild: GUILD_FLAGS.includes(gf as GuildFlag) ? (gf as GuildFlag) : undefined };
}

const failure = (status: number, code: ApiError['code'], extra: Partial<ApiError> = {}): ApiFailure => new ApiFailure(status, code, { code, ...extra });

export function createMockTransport(options: MockOptions = {}): GameTransport {
  registerMockStrings();
  const flags = readFlags();
  const latency = options.latency ?? flags.latency ?? 120;
  const failEvery = options.fail ?? flags.fail ?? 0;
  const storage = options.storage === undefined ? safeSession() : options.storage;
  const wanted = options.scenario ?? flags.scenario;

  // ── trạng thái ──
  const wantedGuild = options.guild ?? flags.guild;
  let st: Persisted = load() ?? fresh(wanted ?? 'fresh');
  if (wanted && wanted !== st.scenario) st = fresh(wanted);
  // Cờ `guild=` đổi so với lần trước → dựng lại thế giới bang (không đụng hồ sơ).
  if (wantedGuild && wantedGuild !== st.guild.flag) st.guild = createGuildWorld(wantedGuild, st.user, Date.now() + st.clockOffsetMs);
  persist();

  function safeSession(): Storage | null { try { return typeof sessionStorage !== 'undefined' ? sessionStorage : null; } catch { return null; } }
  function load(): Persisted | null {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Persisted;
      // State lưu từ trước khi có faction/onboarding: migrate như server thay vì phục vụ `undefined`.
      if (parsed.profile && (parsed.profile.faction === undefined || parsed.profile.onboarding === undefined || parsed.profile.supply === undefined)) migrateLegacyProfile(parsed.profile);
      if (typeof parsed.clockOffsetMs !== 'number' || !Number.isFinite(parsed.clockOffsetMs)) parsed.clockOffsetMs = 0;
      if (!parsed.guild) parsed.guild = createGuildWorld('none', parsed.user, Date.now() + parsed.clockOffsetMs);
      return parsed;
    } catch { return null; }
  }
  function persist(): void { try { storage?.setItem(STORAGE_KEY, JSON.stringify(st)); } catch { /* bỏ qua */ } }
  function fresh(scenario: ScenarioName): Persisted {
    const profile = scenarioProfile(scenario);
    const p: Persisted = { scenario, user: { id: 'u_mock', username: 'mock' }, profile, battle: null, epoch: 0, battleSeq: 1, clockOffsetMs: 0, guild: createGuildWorld(wantedGuild ?? 'none', { id: 'u_mock', username: 'mock' }, Date.now()) };
    if (scenario === 'battle') {
      p.battle = { id: SHOWCASE_BATTLE_ID, mode: 'stage', contentId: 'z3s4', runId: SHOWCASE_RUN_ID, seq: SHOWCASE_SEQ, state: buildShowcaseState(profile) };
    }
    return p;
  }

  // ── token / hub ──
  let token: string | null = null;
  /** Cờ một lần do `expireSession()` đặt; xoá ở lần login/register thành công. */
  let forcedExpired = false;
  const mintToken = (): string => `mock.${st.user.username}.${st.epoch}`;
  /** Mock chấp nhận MỌI token không rỗng (token cũ, kịch bản khác, token của server thật). */
  const tokenValid = (): boolean => !!token && !forcedExpired;
  const unauthorized = new Set<() => void>();
  const hubHandlers: { [K in keyof HubServerToClient]: Set<HubServerToClient[K]> } = { profileUpdated: new Set(), battleUpdated: new Set(), battleEnded: new Set(), guildUpdated: new Set() };
  const stateHandlers = new Set<(s: ConnectionState) => void>();
  let connState: ConnectionState = 'idle';
  const setConn = (s: ConnectionState): void => { connState = s; for (const h of [...stateHandlers]) h(s); };
  const fireUnauthorized = (): void => { for (const h of [...unauthorized]) h(); };

  const wait = (): Promise<void> => (latency > 0 ? new Promise((r) => setTimeout(r, latency)) : Promise.resolve());
  const later = (fn: () => void): void => { setTimeout(fn, latency); };

  // ── view ──
  /** Giờ của server giả: giờ thật + độ lệch (mọi logic theo thời gian dùng hàm này). */
  const now = (): number => Date.now() + st.clockOffsetMs;
  const profileView = (): ProfileView => ({ user: { ...st.user }, profile: structuredClone(st.profile), derived: derive(st.profile, now()), activeBattleId: st.battle?.id ?? null, serverNow: new Date(now()).toISOString() });
  const guild = createGuildMock({ world: () => st.guild, profile: () => st.profile, now });
  const battleUpdate = (b: ActiveBattle, events: BattleEvent[], baseSeq: number): BattleUpdate =>
    ({ battleId: b.id, mode: b.mode, contentId: b.contentId, runId: b.runId, baseSeq, seq: b.seq, events, view: makeView(b.state) });

  type Push = () => void;
  const pushProfile = (): Push => { const v = profileView(); return () => hubHandlers.profileUpdated.forEach((h) => h(v)); };
  const pushBattle = (b: ActiveBattle, events: BattleEvent[], baseSeq: number): Push => { const u = battleUpdate(b, events, baseSeq); return () => hubHandlers.battleUpdated.forEach((h) => h(u)); };
  const pushEnded = (e: BattleEnded): Push => () => hubHandlers.battleEnded.forEach((h) => h(e));
  const pushGuild = (): Push => { const v = guild.view(); return () => hubHandlers.guildUpdated.forEach((h) => h(v)); };
  const syncPushes = (): Push[] => {
    guild.sync();
    const list = [pushProfile(), pushGuild()];
    if (st.battle) list.push(pushBattle(st.battle, [], st.battle.seq));
    return list;
  };
  const flushLater = (pushes: Push[]): void => { if (pushes.length) later(() => pushes.forEach((p) => p())); };

  // ── khung lệnh ──
  let commandCount = 0;
  function requireAuth(): void {
    if (!tokenValid()) { fireUnauthorized(); throw failure(401, 'unauthorized'); }
  }
  async function cmd(fn: (push: (p: Push) => void) => void): Promise<void> {
    await wait();
    requireAuth();
    commandCount++;
    if (failEvery > 0 && commandCount % failEvery === 0) throw new ApiFailure(0, 'network');
    const pushes: Push[] = [];
    fn((p) => pushes.push(p));
    persist();
    flushLater(pushes);
  }

  // ── hồ sơ ──
  const grant = (p: Profile, r: Reward): HeroId[] => {
    p.resources.materials += r.materials; p.resources.tokens += r.tokens;
    const added: HeroId[] = [];
    for (const h of r.unlockHeroes) if (!p.roster[h]) { p.roster[h] = { level: 1 }; added.push(h); }
    return added;
  };
  const ring = (p: Profile, tx: string): void => { p.recentRunTx.push(tx); if (p.recentRunTx.length > 64) p.recentRunTx.shift(); };
  const maxUnits = (mode: BattleMode, contentId: string): number =>
    mode === 'arena' ? BALANCE.arena.maxAllyUnits : mode === 'challenge' ? CHALLENGE_BY_ID[contentId].maxAllyUnits : BALANCE.campaign.maxAllyUnits;
  const throwFormation = (codes: FormationErrorCode[]): void => { if (codes.length) throw failure(400, 'formationInvalid', { formationCodes: codes }); };

  // ── kết thúc trận ──
  function finish(b: ActiveBattle, forfeited: boolean): { ended: BattleEnded } {
    const p = st.profile;
    const s = b.state;
    const result = forfeited || !s.result
      ? { outcome: 'defeat' as const, reason: 'alliesDefeated' as const, rounds: Math.max(1, s.round), allyScore: 0, enemyScore: 1 }
      : s.result;
    const victory = !forfeited && result.outcome === 'victory';
    const granted: GrantedReward[] = [];
    const unlocked: HeroId[] = [];
    let ratingDelta = 0;
    let campaignJustCompleted = false;
    const first = (tx: string, kind: GrantedReward['kind'], r: Reward): boolean => {
      if (p.claimedTx.includes(tx)) return false;
      p.claimedTx.push(tx); granted.push({ txId: tx, kind, reward: r }); unlocked.push(...grant(p, r)); return true;
    };
    const replay = (kind: GrantedReward['kind'], tag: string, r: Reward): void => {
      const tx = `run:${b.runId}:${tag}`;
      if (p.recentRunTx.includes(tx)) return;
      ring(p, tx); granted.push({ txId: tx, kind, reward: r }); grant(p, r);
    };
    let hints: BattleReport['hints'] = [];
    if (b.mode === 'stage') {
      const def = STAGE_BY_ID[b.contentId as keyof typeof STAGE_BY_ID];
      hints = [{ key: def.hints.mechanicKey, params: {} }, ...(victory ? [] : [{ key: def.hints.defeatKey, params: {} }])];
      if (victory) {
        const prev = p.stages[def.id];
        if (!first(`stage:${def.id}:first`, 'firstClear', def.firstClearReward)) replay('replay', 'replay', def.replayReward);
        if (def.id === 'z3s4' && !prev?.clears) campaignJustCompleted = true;
        p.stages[def.id] = { clears: (prev?.clears ?? 0) + 1, bestRounds: Math.min(prev?.bestRounds ?? 99, result.rounds) };
        if (def.id === 'z1s1' && p.tutorial === 'battle') p.tutorial = 'reward';
      }
    } else if (b.mode === 'challenge') {
      const def = CHALLENGE_BY_ID[b.contentId];
      hints = [{ key: def.hints.mechanicKey, params: {} }, ...(victory ? [] : [{ key: def.hints.defeatKey, params: {} }])];
      if (victory) {
        const prev = p.challenges[def.id];
        if (!first(`challenge:${def.id}:first`, 'firstClear', def.firstClearReward)) replay('replay', 'replay', def.replayReward);
        p.challenges[def.id] = { clears: (prev?.clears ?? 0) + 1, bestRounds: Math.min(prev?.bestRounds ?? 99, result.rounds) };
      }
    } else {
      const def = BOT_BY_ID[b.contentId];
      hints = [{ key: def.hints.mechanicKey, params: {} }, ...(victory ? [] : [{ key: def.hints.defeatKey, params: {} }])];
      const rec = p.arena.bots[def.id] ?? { wins: 0, losses: 0, draws: 0 };
      if (victory) {
        ratingDelta = BALANCE.arena.winDelta; p.arena.wins++; rec.wins++;
        if (!first(`arena:${def.id}:first`, 'arenaFirstWin', def.firstWinReward)) replay('arenaRepeat', 'arena', { materials: BALANCE.arena.repeatWinMaterials, tokens: 0, unlockHeroes: [] });
      } else if (result.outcome === 'draw') { ratingDelta = BALANCE.arena.drawDelta; p.arena.draws++; rec.draws++; }
      else { ratingDelta = BALANCE.arena.lossDelta; p.arena.losses++; rec.losses++; }
      p.arena.rating += ratingDelta;
      p.arena.bots[def.id] = rec;
    }
    // thống kê hồ sơ
    p.stats.battles++; p.stats.totalRounds += result.rounds;
    if (victory) p.stats.wins++; else if (result.outcome === 'draw' && !forfeited) p.stats.draws++; else p.stats.losses++;
    for (const u of s.units) if (u.side === 'ally' && !u.inert) p.stats.heroUsage[u.defId as HeroId] = (p.stats.heroUsage[u.defId as HeroId] ?? 0) + 1;

    // giải thích
    const pct = (x: number) => Math.round(x * 100);
    const explanation: BattleReport['explanation'] = [];
    if (forfeited) explanation.push({ key: 'explain.defeat.forfeit', params: {} });
    else explanation.push({ key: `explain.${result.outcome}.${result.reason}`, params: { rounds: result.rounds, allyPct: pct(result.allyScore), enemyPct: pct(result.enemyScore) } });
    const ally = s.stats.sides.ally;
    if (ally.unitsLost > 0) explanation.push({ key: 'explain.unitsLost', params: { count: ally.unitsLost } });
    if (ally.energyWasted > 0) { explanation.push({ key: 'explain.energyWasted', params: { wasted: ally.energyWasted } }); hints.push({ key: 'hint.generic.energy', params: {} }); }
    if (s.stats.sides.enemy.fizzles > 0) explanation.push({ key: 'explain.fizzle', params: { count: s.stats.sides.enemy.fizzles } });

    st.profile.stats.heroUsage = { ...p.stats.heroUsage };
    const report: BattleReport = {
      battleId: b.id, mode: b.mode, contentId: b.contentId, runId: b.runId, result, stats: s.stats, granted,
      unlockedHeroes: unlocked, ratingDelta, forfeited, explanation, hints, campaignJustCompleted,
    };
    st.battle = null;
    // Bang Hội: trận THẮNG (không bỏ cuộc) tính vào nhiệm vụ ngày khi đang là thành viên (không đẩy hub).
    if (victory) guild.countWin(b.mode);
    return { ended: { battleId: b.id, report } };
  }

  // ── API ──
  const api: GameTransport = {
    setToken(t) { token = t; },
    onUnauthorized(h) { unauthorized.add(h); return () => { unauthorized.delete(h); }; },

    async register(req: AuthRequest): Promise<AuthResponse> {
      await wait();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(req.username)) throw failure(400, 'usernameInvalid');
      if (req.password.length < 8) throw failure(400, 'passwordTooShort');
      if (req.username === 'taken') throw failure(409, 'usernameTaken');
      return signIn(req.username);
    },
    async login(req: AuthRequest): Promise<AuthResponse> {
      await wait();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(req.username)) throw failure(400, 'usernameInvalid');
      if (req.password.length < 8) throw failure(400, 'passwordTooShort');
      if (req.password === 'wrongpass1') throw failure(401, 'invalidCredentials');
      return signIn(req.username);
    },
    async getContent(): Promise<ContentCatalog> { await wait(); return structuredClone(CATALOG); },

    async sync() { await cmdNoCount(() => {}); },
    levelUp: (heroId) => cmd((push) => {
      const p = st.profile;
      const r = p.roster[heroId];
      if (!r) throw failure(400, 'notOwned');
      if (r.level >= BALANCE.maxLevel) throw failure(400, 'maxLevel');
      const cost = BALANCE.levelUpCost[r.level];
      if (p.resources.materials < cost) throw failure(400, 'notEnoughMaterials');
      p.resources.materials -= cost; r.level++;
      if (p.tutorial === 'levelUp') p.tutorial = 'nextBattle';
      push(pushProfile());
    }),
    setFormation: (kind: FormationKind, slots: FormationSlots) => cmd((push) => {
      const p = st.profile;
      throwFormation(checkFormation(p, slots, kind === 'arena' ? BALANCE.arena.maxAllyUnits : BALANCE.campaign.maxAllyUnits));
      p.formations[kind] = [...slots] as FormationSlots;
      if (kind === 'campaign' && p.tutorial === 'recruit' && slots.includes('canh_vit')) p.tutorial = 'levelUp';
      push(pushProfile());
    }),
    setPolicy: (kind: FormationKind, policy: PolicyId) => cmd((push) => {
      if (policy !== 'reserve' && policy !== 'fortify') throw failure(400, 'validation', { detail: 'policy' });
      st.profile.policies[kind] = policy; push(pushProfile());
    }),
    signContract: (id: string) => cmd((push) => {
      const p = st.profile;
      const c = CONTRACT_BY_ID[id];
      if (!c) throw failure(404, 'notFound');
      if (p.contracts.includes(id)) throw failure(409, 'alreadySigned');
      if (c.requiresStageId && !(p.stages[c.requiresStageId]?.clears)) throw failure(403, 'locked');
      if (p.resources.tokens < c.costTokens) throw failure(400, 'notEnoughTokens');
      p.resources.tokens -= c.costTokens;
      p.contracts.push(id); p.claimedTx.push(`contract:${id}`);
      if (!p.roster[c.heroId]) p.roster[c.heroId] = { level: 1 };
      push(pushProfile());
    }),
    patchSettings: (patch: SettingsPatch) => cmd((push) => {
      st.profile.settings = { ...st.profile.settings, ...patch };
      push(pushProfile());
    }),
    tutorialRewardSeen: () => cmd((push) => { if (st.profile.tutorial === 'reward') st.profile.tutorial = 'recruit'; push(pushProfile()); }),
    tutorialSkip: () => cmd((push) => { st.profile.tutorial = 'done'; st.profile.onboarding = st.profile.faction ? 'done' : 'faction'; push(pushProfile()); }),
    endingSeen: () => cmd((push) => { st.profile.endingSeen = true; push(pushProfile()); }),
    onboardingCommonSeen: () => cmd((push) => { if (st.profile.onboarding === 'common') st.profile.onboarding = 'faction'; push(pushProfile()); }),
    chooseFaction: (faction: FactionId) => cmd((push) => {
      if (faction !== 'marine' && faction !== 'pirate') throw failure(400, 'validation', { detail: 'faction' });
      const p = st.profile;
      if (p.faction === null) { p.faction = faction; p.onboarding = 'mentor'; }
      else if (p.faction !== faction) throw failure(409, 'factionAlreadyChosen');
      push(pushProfile());
    }),
    onboardingMentorSeen: () => cmd((push) => { if (st.profile.onboarding === 'mentor') st.profile.onboarding = 'done'; push(pushProfile()); }),
    resetProfile: () => cmd((push) => {
      st.profile = scenarioProfile('fresh', st.profile.settings);
      st.battle = null; st.scenario = 'fresh';
      push(pushProfile());
    }),

    collectSupply: () => cmd((push) => { collect(st.profile, now()); push(pushProfile()); }),
    claimSupplyDaily: () => cmd((push) => { claimDaily(st.profile, now()); push(pushProfile()); }),

    // ── Bang Hội (docs/DAC-TA-BANG-HOI.md 4.1): lệnh đẩy `profileUpdated` (nếu hồ sơ đổi) rồi `guildUpdated` ──
    async searchGuilds(q, page, onlyOpen) { await wait(); requireAuth(); return guild.searchGuilds(q, page, onlyOpen); },
    async getGuild(id) { await wait(); requireAuth(); return guild.getGuild(id); },
    async getGuildLog(beforeId) { await wait(); requireAuth(); return guild.getGuildLog(beforeId); },
    guildSync: () => cmdNoCountThen(() => guild.sync(true), (push) => push(pushGuild())),
    createGuild: (req) => cmd((push) => { guild.createGuild(req); push(pushProfile()); push(pushGuild()); }),
    joinGuild: (id) => cmd((push) => { guild.joinGuild(id); push(pushGuild()); }),
    leaveGuild: () => cmd((push) => { guild.leaveGuild(); push(pushGuild()); }),
    disbandGuild: () => cmd((push) => { guild.disbandGuild(true); push(pushGuild()); }),
    updateGuildSettings: (patch: GuildSettingsPatch) => cmd((push) => { guild.updateSettings(patch); push(pushGuild()); }),
    promoteMember: (userId) => cmd((push) => { guild.promote(userId); push(pushGuild()); }),
    demoteMember: (userId) => cmd((push) => { guild.demote(userId); push(pushGuild()); }),
    kickMember: (userId) => cmd((push) => { guild.kick(userId); push(pushGuild()); }),
    transferLeadership: (userId) => cmd((push) => { guild.transfer(userId); push(pushGuild()); }),
    donate: (tier) => cmd((push) => { guild.donate(tier); push(pushProfile()); push(pushGuild()); }),
    claimGuildQuest: (questId) => cmd((push) => { guild.claimQuest(questId); push(pushGuild()); }),
    raidGuildBoss: (requestId) => {
      // Chụp boss lúc BẤM (trước độ trễ) để `__tchMock.guild.npc('killBoss')` trong lúc bay ⇒ 409 guildBossChanged.
      const bossAtSend = guild.currentBossId();
      return cmd((push) => { guild.raid(requestId, bossAtSend); push(pushGuild()); });
    },
    buyGuildOffer: (offerId) => cmd((push) => { guild.buyOffer(offerId); push(pushProfile()); push(pushGuild()); }),
    claimGuildReward: (id) => cmd((push) => { if (guild.claimReward(id)) push(pushProfile()); push(pushGuild()); }),

    startBattle: (req: StartBattleRequest) => cmd((push) => {
      const p = st.profile;
      const d = derive(p, now());
      if (st.battle) throw failure(409, 'battleInProgress');
      let blocked: number | null = null;
      if (req.mode === 'stage') {
        if (!STAGE_BY_ID[req.contentId as keyof typeof STAGE_BY_ID]) throw failure(404, 'notFound');
        if (!d.unlockedStageIds.includes(req.contentId as never)) throw failure(403, 'locked');
      } else if (req.mode === 'challenge') {
        const c = CHALLENGE_BY_ID[req.contentId];
        if (!c) throw failure(404, 'notFound');
        if (!d.unlockedChallengeIds.includes(c.id)) throw failure(403, 'locked');
        blocked = c.device?.slot ?? null;
      } else {
        if (!BOT_BY_ID[req.contentId]) throw failure(404, 'notFound');
        if (!d.arenaUnlocked) throw failure(403, 'locked');
      }
      throwFormation(checkFormation(p, req.slots, maxUnits(req.mode, req.contentId), blocked));
      if (req.policy !== 'reserve' && req.policy !== 'fortify') throw failure(400, 'validation', { detail: 'policy' });
      const kind: FormationKind = req.mode === 'arena' ? 'arena' : 'campaign';
      p.formations[kind] = [...req.slots] as FormationSlots;
      p.policies[kind] = req.policy;
      const runId = `r${p.nextRunSeq++}`;
      const setup = buildSetup(p, req.mode, req.contentId, req.slots, { policy: req.policy, seedKey: `${runId}:${req.contentId}` });
      const created = createBattle(setup);
      const ran = runEnemyTurns(created.state);
      const b: ActiveBattle = { id: `b${st.battleSeq++}`, mode: req.mode, contentId: req.contentId, runId, seq: 1, state: ran.state };
      st.battle = b;
      if (p.tutorial === 'nextBattle') p.tutorial = 'done';
      const events = [...created.events, ...ran.events];
      push(pushBattle(b, events, 0));
      push(pushProfile());
    }),

    battleAction: (battleId: string, req: BattleActionRequest) => cmd((push) => {
      const b = st.battle;
      if (!b || b.id !== battleId) throw failure(404, 'notFound');
      if (b.state.phase === 'ended') throw failure(409, 'battleOver');
      if (req.expectedSeq !== b.seq) throw failure(409, 'staleSeq');
      const active = b.state.activeUid;
      const action = req.auto
        ? chooseAction(b.state)
        : { actorUid: active ?? '', skillId: req.skillId ?? '', targetSlot: (req.targetSlot ?? null) as Slot | null };
      if (!req.auto && !req.skillId) throw failure(400, 'validation', { detail: 'skillId' });
      const r = applyAction(b.state, action);
      if (!r.ok) throw failure(409, 'actionRejected', { lockReason: r.error });
      const ran = runEnemyTurns(r.state);
      const baseSeq = b.seq;
      b.state = ran.state; b.seq++;
      push(pushBattle(b, [...r.events, ...ran.events], baseSeq));
      if (b.state.phase === 'ended') {
        const { ended } = finish(b, false);
        push(pushEnded(ended));
      }
      push(pushProfile());
    }),
    forfeit: (battleId: string) => cmd((push) => {
      const b = st.battle;
      if (!b || b.id !== battleId) throw failure(404, 'notFound');
      const { ended } = finish(b, true);
      push(pushEnded(ended));
      push(pushProfile());
    }),

    async connect() {
      setConn('connecting');
      await wait();
      if (!tokenValid()) { setConn('disconnected'); fireUnauthorized(); throw failure(401, 'unauthorized'); }
      setConn('connected');
      flushLater(syncPushes());
    },
    async disconnect() { setConn('disconnected'); },
    on(event, handler) {
      const set = hubHandlers[event] as Set<typeof handler>;
      set.add(handler);
      return () => { set.delete(handler); };
    },
    getConnectionState: () => connState,
    onConnectionState(h) { stateHandlers.add(h); return () => { stateHandlers.delete(h); }; },
  };

  /** sync không tính vào bộ đếm `fail`. */
  async function cmdNoCount(_fn: () => void): Promise<void> {
    await wait();
    requireAuth();
    flushLater(syncPushes());
  }

  /** Như `cmdNoCount` nhưng chạy `fn` và đẩy theo `pushes`; không tính vào bộ đếm `fail`. */
  async function cmdNoCountThen(fn: () => void, pushes: (push: (p: Push) => void) => void): Promise<void> {
    await wait();
    requireAuth();
    fn();
    const list: Push[] = [];
    pushes((p) => list.push(p));
    persist();
    flushLater(list);
  }

  function signIn(username: string): AuthResponse {
    st.user = { id: `u_${username}`, username };
    rebindGuildUser(st.guild, st.user);
    forcedExpired = false;
    persist();
    return { token: mintToken(), expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(), user: { ...st.user } };
  }

  // ── bảng điều khiển dev ──
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__tchMock = {
      dropConnection(ms = 1500): void {
        if (connState !== 'connected') return;
        setConn('reconnecting');
        setTimeout(() => { setConn('connected'); flushLater(syncPushes()); }, ms);
      },
      /** Đẩy đồng hồ giả tiến `ms` (hữu hạn, > 0) rồi đẩy `profileUpdated` mới nếu đang kết nối. */
      advanceTime(ms: number): void {
        if (!Number.isFinite(ms) || ms <= 0) throw new RangeError('advanceTime: ms phải hữu hạn và > 0');
        st.clockOffsetMs += ms;
        persist();
        if (connState === 'connected') { pushProfile()(); pushGuild()(); }
      },
      /** Bang Hội: tác động như thành viên khác (đẩy `guildUpdated`) + tiện ích thử UI. */
      guild: {
        npc(action: string): void {
          if (!(guild.NPC_ACTIONS as readonly string[]).includes(action)) throw new RangeError(`guild.npc: action phải thuộc ${guild.NPC_ACTIONS.join(' | ')}`);
          guild.npc(action as (typeof guild.NPC_ACTIONS)[number]);
          persist();
          if (connState === 'connected') pushGuild()();
        },
        /** Cộng Đồng Vàng cho hồ sơ (để đủ phí lập bang / góp quỹ). */
        giveMaterials(n: number): void {
          if (!Number.isFinite(n) || n <= 0) throw new RangeError('giveMaterials: n phải hữu hạn và > 0');
          st.profile.resources.materials += n;
          persist();
          if (connState === 'connected') { pushProfile()(); pushGuild()(); }
        },
        /** Giả lập `n` trận thắng (stage | arena | challenge) cho nhiệm vụ ngày; đẩy `guildUpdated`. */
        countWin(mode: 'stage' | 'arena' | 'challenge', n = 1): void {
          guild.countWin(mode, n);
          persist();
          if (connState === 'connected') pushGuild()();
        },
        /** Thêm một thưởng chờ nhận (hạ boss bậc 1) để thử dải thưởng. */
        giveClaimable(): void {
          guild.giveClaimable();
          persist();
          if (connState === 'connected') pushGuild()();
        },
        /** Thêm `n` bang phụ vào thư mục (thử 'Xem thêm' sau 20 bang). */
        fillDirectory(n = 30): void {
          guild.fillDirectory(n);
          persist();
        },
      },
      expireSession(): void {
        forcedExpired = true;
        if (connState === 'connected') setConn('disconnected');
        fireUnauthorized();
      },
    };
  }
  void hashSeed;
  return api;
}
