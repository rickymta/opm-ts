/**
 * BANG HỘI GIẢ (dev `?mock=1`): thế giới tự đủ, nói đúng hợp đồng `contracts/guild.ts` và áp LUẬT của
 * docs/DAC-TA-BANG-HOI.md mục 2 (tên, phí, hạn chờ, sức chứa, quyền, góp quỹ, nhiệm vụ, lượt boss, cửa hàng,
 * thưởng chờ nhận, nhật ký, làm mới theo ngày/tuần game) cùng MÃ LỖI như server. Giờ lấy từ đồng hồ mock
 * (`env.now()` ở index.ts). Riêng đánh boss là ĐỒ CHƠI: `damage = round(teamPower × 5,3 × hệ số bậc × (0,9 + 0,2·rand(seed)))` kẹp theo `battleHpCap`.
 *
 * Trạng thái (`MockGuildWorld`) là JSON thuần, nằm trong `Persisted.guild` của mock (sessionStorage `tch.mock`).
 * Hàm ở đây chỉ ĐỔI trạng thái / ném `ApiFailure`; việc đẩy hub (`profileUpdated` rồi `guildUpdated`) do index lo.
 */
import type { ApiError } from '../../contracts/api';
import type {
  GuildBossView, GuildClaimable, GuildDirectoryEntry, GuildDirectoryPage, GuildDonationTier, GuildEmblemId, GuildHallView,
  GuildLogEntry, GuildLogKind, GuildLogPage, GuildMemberView, GuildPersonalView, GuildPublicView, GuildRaidResult,
  GuildRole, GuildSettingsPatch, GuildView,
} from '../../contracts/guild';
import type { BattleMode, Profile } from '../../contracts/profile';
import { guildSearchKey, normalizeGuildName, normalizeMotto, normalizeNotice } from '../../state/guildText';
import { ApiFailure } from '../transport';
import { BALANCE, CATALOG, GUILD } from './content';
import { derive } from './profile';
import { checkFormation, hashSeed } from './setup';

export type GuildFlag = 'none' | 'member' | 'officer' | 'leader';
export const GUILD_FLAGS: readonly GuildFlag[] = ['none', 'member', 'officer', 'leader'];

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const LOG_KEEP = 200;
const LOG_PAGE = 30;
const PAGE_SIZE = 20;
const CLAIMABLE_PURGE = DAY;
const COLLAPSE_MS = 5 * MINUTE;

// ── Trạng thái ──────────────────────────────────────────────────────────────────────
interface MockMember {
  userId: string;
  username: string;
  role: GuildRole;
  joinedAt: number;
  lastActiveAt: number;
  contribution: number;
}
interface MockBoss { id: string; bossId: string; tier: number; cycle: number; hpMax: number; hpLeft: number; spawnedAt: number }
interface DamageRow { bossInstanceId: string; userId: string; username: string; day: string; damage: number }
interface NpcDay { donated: boolean; raids: number }
interface MockGuild {
  id: string;
  name: string;
  emblemId: GuildEmblemId;
  motto: string;
  notice: string;
  noticeEditedAt: number | null;
  noticeEditedBy: string | null;
  open: boolean;
  xp: number;
  createdAt: number;
  revision: number;
  members: MockMember[];
  /** Mới nhất trước (id giảm dần), tối đa 200. */
  log: GuildLogEntry[];
  boss: MockBoss;
  lastDefeated: { bossId: string; tier: number; killerName: string | null; defeatedAt: number } | null;
  damageLog: DamageRow[];
  /** Mốc các lần đổi vai trò thật (giới hạn 10 lần / 10 phút mỗi bang). */
  roleChanges?: number[];
  /** Bộ đếm theo ngày của thành viên NPC (của người chơi nằm ở `me.days`). */
  npcDays: Record<string, Record<string, NpcDay>>;
}
interface DayCounters {
  stageWins: number;
  arenaWins: number;
  challengeClears: number;
  donationTier: GuildDonationTier | null;
  raidsUsed: number;
  claimedMask: number;
}
interface MockClaim {
  id: string;
  bossId: string;
  tier: number;
  guildName: string;
  contribution: number;
  materials: number;
  tokens: number;
  createdAt: number;
  expiresAt: number;
  claimedAt: number | null;
}
interface MockMe {
  /** guild_players.revision (server bắt đầu từ 1). */
  revision: number;
  contribution: number;
  guildId: string | null;
  joinedAt: number | null;
  cooldownUntil: number | null;
  days: Record<string, DayCounters>;
  shop: Record<string, Record<string, number>>;
  raids: GuildRaidResult[];
  claimables: MockClaim[];
  createStamps: number[];
  /** Cửa sổ giới hạn tần suất theo nhóm (action | write | read | search), mốc ms. */
  throttle?: Record<string, number[]>;
}
export interface MockGuildWorld {
  flag: GuildFlag;
  meId: string;
  meName: string;
  me: MockMe;
  guilds: MockGuild[];
  seq: number;
  logSeq: number;
}

export interface GuildEnv {
  world(): MockGuildWorld;
  profile(): Profile;
  now(): number;
}

const fail = (status: number, code: ApiError['code'], detail?: string): ApiFailure =>
  new ApiFailure(status, code, { code, ...(detail !== undefined ? { detail } : {}) });

// ── Thời gian game ──────────────────────────────────────────────────────────────────
const OFFSET_MS = 120 * MINUTE;
const iso = (ms: number): string => new Date(ms).toISOString();
export const gameDayOf = (ms: number): string => new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
export const nextDailyResetOf = (ms: number): number => Math.floor((ms + OFFSET_MS) / DAY) * DAY + DAY - OFFSET_MS;

/** Tuần ISO-8601 (`2026-W49`) của ngày game. */
export function gameWeekOf(ms: number): string {
  const d = new Date(ms + OFFSET_MS);
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - dow); // thứ Năm của tuần đó
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / DAY + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Thứ Hai 00:00 (giờ đã dịch) kế tiếp, luôn > ms. */
export function nextWeeklyResetOf(ms: number): number {
  const shifted = ms + OFFSET_MS;
  const dayStart = Math.floor(shifted / DAY) * DAY;
  const dow = new Date(dayStart).getUTCDay(); // 0 = Chủ nhật
  const untilMonday = ((8 - dow) % 7) || 7;
  return dayStart + untilMonday * DAY - OFFSET_MS;
}

// ── Tiện ích thuần ──────────────────────────────────────────────────────────────────
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const levelOfXp = (xp: number): number => {
  let level = 1;
  for (const def of GUILD.levels) if (def.xpRequired <= xp) level = def.level;
  return level;
};
const levelDef = (level: number) => GUILD.levels.find((l) => l.level === level) ?? GUILD.levels[0]!;
export const capacityOfXp = (xp: number): number => levelDef(levelOfXp(xp)).capacity;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const ROLE_ORDER: Record<GuildRole, number> = { leader: 0, officer: 1, member: 2 };
const sortMembers = (members: MockMember[]): MockMember[] =>
  [...members].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || b.contribution - a.contribution || a.joinedAt - b.joinedAt);
const emptyDay = (): DayCounters => ({ stageWins: 0, arenaWins: 0, challengeClears: 0, donationTier: null, raidsUsed: 0, claimedMask: 0 });

/** Hệ số sát thương đồ chơi theo bậc boss (bậc 2–3 có hộ vệ/hồi máu nên mỗi lượt gây ít hơn). */
const RAID_TIER_FACTOR = [1, 0.25, 0.4] as const;
/** Đội `late` (sức mạnh ≈ 1.290) gây ≈ 6.900 ở bậc 1 như server. */
const RAID_POWER_MULT = 5.3;

/** Sức mạnh của đội mặc định (`de_chan`, `va_mach`, `tia_noi` ở cấp đang có hoặc 1). */
function defaultTeamPower(p: Profile): number {
  let sum = 0;
  for (const id of ['de_chan', 'va_mach', 'tia_noi'] as const) {
    const level = Math.min(p.roster[id]?.level ?? 1, BALANCE.maxLevel);
    const st = CATALOG.heroStats[id][level]!;
    sum += Math.round(st.hp / 10 + st.atk + st.def);
  }
  return sum;
}

function bossDefOf(cycle: number) {
  return GUILD.bosses[Math.min(cycle, GUILD.bosses.length) - 1]!;
}

const NPC_NAMES = [
  'bao_cat', 'neo_vang', 'muoi_bien', 'song_xanh', 'hai_au_nho', 'la_ban_cu', 'cap_bien', 'thuy_thu_an', 'buom_do', 'ca_map',
  'san_ho_hong', 'vo_oc_nho', 'dem_trang', 'gio_dong', 'khoi_hai_dang', 'den_keo_quan', 'chim_bien', 'rong_bien', 'ngu_ong', 'tau_ngam',
  'cua_dong', 'tom_hum', 'sao_mai', 'mat_troi_moc', 'cot_buom', 'day_neo', 'luoi_chai', 'thuyen_vien_7', 'thuyen_vien_9', 'hoa_tieu',
];

// ── Bang NPC ────────────────────────────────────────────────────────────────────────
interface NpcDef {
  id: string;
  name: string;
  emblemId: GuildEmblemId;
  motto: string;
  xp: number;
  open: boolean;
  memberCount: number;
  leader: string;
  officers: string[];
  ageDays: number;
  cycle: number;
}
const NPC_DEFS: NpcDef[] = [
  { id: 'g_npc_haiau', name: 'Hải Âu Bạc', emblemId: 'hai_au', motto: 'Cùng nhau vượt sóng', xp: 3600, open: true, memberCount: 12, leader: 'thuyen_truong_hung', officers: ['pho_bang_minh', 'pho_bang_thu'], ageDays: 40, cycle: 2 },
  { id: 'g_npc_songngam', name: 'Sóng Ngầm', emblemId: 'song', motto: 'Im lặng mà mạnh', xp: 11000, open: false, memberCount: 20, leader: 'dai_ca_song', officers: ['pho_bang_vy', 'pho_bang_khoa', 'pho_bang_dat'], ageDays: 90, cycle: 5 },
  { id: 'g_npc_denbien', name: 'Đèn Biển Xa', emblemId: 'hai_dang', motto: 'Thắp đèn cho người đi sau', xp: 400, open: true, memberCount: 3, leader: 'tho_den_ba', officers: [], ageDays: 6, cycle: 1 },
  { id: 'g_npc_neovang', name: 'Neo Vàng Đầy', emblemId: 'neo', motto: 'Hết chỗ rồi, hẹn lần sau', xp: 1500, open: true, memberCount: 18, leader: 'chu_neo_vang', officers: ['pho_bang_hai'], ageDays: 25, cycle: 1 },
];

function logRow(world: MockGuildWorld, kind: GuildLogKind, at: number, actor: string | null, target: string | null, params: GuildLogEntry['params'] = {}): GuildLogEntry {
  world.logSeq += 1;
  return { id: world.logSeq, kind, at: iso(at), actorName: actor, targetName: target, params };
}

function spawnBoss(g: MockGuild, cycle: number, at: number): MockBoss {
  const def = bossDefOf(cycle);
  const hpMax = def.hpPerMember * clamp(g.members.length, def.minMemberFactor, def.maxMemberFactor);
  return { id: `${g.id}_b${cycle}`, bossId: def.id, tier: def.tier, cycle, hpMax, hpLeft: hpMax, spawnedAt: at };
}

/** Dựng một bang NPC đầy đủ (thành viên, nhật ký dài để thử "Xem cũ hơn", boss đang đánh dở, vài lượt sát thương hôm nay). */
function makeNpcGuild(world: MockGuildWorld, def: NpcDef, now: number): MockGuild {
  const rng = mulberry32(hashSeed(def.id));
  const members: MockMember[] = [];
  const add = (username: string, role: GuildRole, index: number): void => {
    members.push({
      userId: `u_npc_${username}`, username, role,
      joinedAt: now - Math.max(1, def.ageDays - index * 2) * DAY,
      lastActiveAt: now - Math.floor(rng() * (index < 4 ? 6 * HOUR : 4 * DAY)),
      contribution: Math.floor(rng() * 900) + (role === 'leader' ? 800 : role === 'officer' ? 400 : 20),
    });
  };
  add(def.leader, 'leader', 0);
  def.officers.forEach((name, i) => add(name, 'officer', i + 1));
  let n = 0;
  while (members.length < def.memberCount) {
    add(NPC_NAMES[n % NPC_NAMES.length]! + (n >= NPC_NAMES.length ? String(Math.floor(n / NPC_NAMES.length) + 1) : ''), 'member', members.length);
    n += 1;
  }
  const g: MockGuild = {
    id: def.id, name: def.name, emblemId: def.emblemId, motto: def.motto, notice: '', noticeEditedAt: null, noticeEditedBy: null,
    open: def.open, xp: def.xp, createdAt: now - def.ageDays * DAY, revision: 1, members: sortMembers(members), log: [],
    boss: spawnBoss({ id: def.id, members } as MockGuild, def.cycle, now - DAY), lastDefeated: null, damageLog: [], npcDays: {},
  };
  if (def.cycle > 1) {
    g.lastDefeated = { bossId: bossDefOf(def.cycle - 1).id, tier: bossDefOf(def.cycle - 1).tier, killerName: members[Math.min(3, members.length - 1)]!.username, defeatedAt: now - DAY };
  }
  g.boss.hpLeft = Math.round(g.boss.hpMax * (0.35 + rng() * 0.5));
  if (def.id === 'g_npc_haiau') {
    g.notice = 'Tối nay 20h đánh boss!\nAi chưa góp quỹ thì góp giúp bang nhé.';
    g.noticeEditedAt = now - 3 * HOUR;
    g.noticeEditedBy = def.leader;
  }
  // Nhật ký dài (≈ 48 dòng) cho "Xem cũ hơn".
  const kinds: GuildLogKind[] = ['donated', 'joined', 'donated', 'levelUp', 'donated', 'bossDefeated', 'noticeEdited', 'donated'];
  let at = now - 10 * MINUTE;
  for (let i = 0; i < 48; i += 1) {
    const kind = kinds[i % kinds.length]!;
    const who = members[Math.floor(rng() * members.length)]!.username;
    const params: GuildLogEntry['params'] =
      kind === 'donated' ? { tier: (['small', 'small', 'medium', 'large'] as const)[Math.floor(rng() * 4)]! }
      : kind === 'levelUp' ? { level: 1 + (i % 3) }
      : kind === 'bossDefeated' ? { bossId: bossDefOf(1).id, tier: 1 }
      : {};
    g.log.push(logRow(world, kind, at, kind === 'levelUp' ? null : who, null, params));
    at -= (20 + Math.floor(rng() * 160)) * MINUTE;
  }
  g.log.sort((a, b) => b.id - a.id);
  // Sát thương hôm nay của vài người (bảng xếp hạng không trống).
  const today = gameDayOf(now);
  for (let i = 0; i < Math.min(5, members.length); i += 1) {
    const m = members[(i * 2) % members.length]!;
    g.damageLog.push({ bossInstanceId: g.boss.id, userId: m.userId, username: m.username, day: today, damage: 4000 + Math.floor(rng() * 7000) });
    g.npcDays[m.userId] = { [today]: { donated: i % 2 === 0, raids: 1 } };
  }
  return g;
}

function meMember(g: MockGuild, world: MockGuildWorld): MockMember | undefined {
  return g.members.find((m) => m.userId === world.meId);
}

/** Thế giới mới theo cờ `guild=`. */
export function createGuildWorld(flag: GuildFlag, user: { id: string; username: string }, now: number): MockGuildWorld {
  const world: MockGuildWorld = {
    flag, meId: user.id, meName: user.username, seq: 0, logSeq: 1000,
    me: { revision: 1, contribution: 0, guildId: null, joinedAt: null, cooldownUntil: null, days: {}, shop: {}, raids: [], claimables: [], createStamps: [] },
    guilds: [],
  };
  world.guilds = NPC_DEFS.map((def) => makeNpcGuild(world, def, now));
  if (flag === 'none') return world;
  // Người chơi chiếm một ghế trong "Hải Âu Bạc" (số thành viên giữ nguyên 12).
  const g = world.guilds[0]!;
  const role: GuildRole = flag === 'leader' ? 'leader' : flag === 'officer' ? 'officer' : 'member';
  const slot = g.members.find((m) => m.role === role && (role !== 'officer' || m.username === 'pho_bang_thu')) ??
    [...g.members].reverse().find((m) => m.role === 'member')!;
  const oldId = slot.userId;
  slot.userId = user.id;
  slot.username = user.username;
  slot.role = role;
  slot.joinedAt = now - 3 * DAY;
  slot.lastActiveAt = now;
  slot.contribution = 120;
  g.members = sortMembers(g.members);
  if (role === 'leader') { g.notice = g.notice || 'Chào mừng thuyền viên mới!'; g.noticeEditedBy = user.username; }
  g.npcDays = Object.fromEntries(Object.entries(g.npcDays).filter(([uid]) => uid !== oldId));
  g.damageLog = g.damageLog.filter((row) => row.userId !== oldId); // ghế đã thuộc về người chơi
  world.me = {
    revision: 1, contribution: 120, guildId: g.id, joinedAt: now - 3 * DAY, cooldownUntil: null,
    days: { [gameDayOf(now)]: { ...emptyDay(), stageWins: 1 } }, shop: {}, raids: [], claimables: [], createStamps: [],
  };
  return world;
}

/** Tài khoản đổi tên/id (đăng nhập lại): đổi theo trong thành viên của người chơi. */
export function rebindGuildUser(world: MockGuildWorld, user: { id: string; username: string }): void {
  if (world.meId === user.id && world.meName === user.username) return;
  for (const g of world.guilds) {
    for (const m of g.members) if (m.userId === world.meId) { m.userId = user.id; m.username = user.username; }
    for (const row of g.damageLog) if (row.userId === world.meId) { row.userId = user.id; row.username = user.username; }
    if (g.noticeEditedBy === world.meName) g.noticeEditedBy = user.username;
  }
  world.meId = user.id;
  world.meName = user.username;
}

// ── API ─────────────────────────────────────────────────────────────────────────────
export function createGuildMock(env: GuildEnv) {
  const w = (): MockGuildWorld => env.world();
  const me = (): MockMe => w().me;
  const findGuild = (id: string | null): MockGuild | undefined => (id ? w().guilds.find((g) => g.id === id) : undefined);
  const myGuild = (): MockGuild | undefined => findGuild(me().guildId);
  const isCleared = (): boolean => (env.profile().stages[GUILD.unlockStageId]?.clears ?? 0) > 0;
  const today = (): DayCounters => {
    const day = gameDayOf(env.now());
    return (me().days[day] ??= emptyDay());
  };
  const bumpPersonal = (): void => { me().revision += 1; };
  const bumpGuild = (g: MockGuild): void => { g.revision += 1; };
  /** Họ dòng nhật ký có thể gộp (server `GuildCtx.FamilyOf`): vai trò {promoted, demoted}; chỉnh sửa {noticeEdited, settingsChanged}. */
  const familyOf = (kind: string): string | null =>
    kind === 'promoted' || kind === 'demoted' ? 'role' : kind === 'noticeEdited' || kind === 'settingsChanged' ? 'edit' : null;
  /** Id các dòng liền trước (≤ 10 dòng cuối, dừng ở dòng đầu tiên không khớp) bị dòng mới thay thế. */
  const staleLogIds = (g: MockGuild, kind: GuildLogKind, actor: string | null, target: string | null, at: number): number[] => {
    const family = familyOf(kind);
    if (!family) return [];
    const ids: number[] = [];
    // Tìm ngược ≤ 50 dòng, DỪNG ở dòng đầu tiên không thuộc họ nào; dòng họ khác / cặp khác xen giữa không cản việc gộp.
    for (const l of g.log.slice(0, 50)) {
      if (familyOf(l.kind) === null) break;
      if (familyOf(l.kind) === family && l.actorName === actor && l.targetName === target && Math.abs(at - Date.parse(l.at)) <= COLLAPSE_MS) ids.push(l.id);
    }
    return ids;
  };
  type LogSpec = { kind: GuildLogKind; actor: string | null; target: string | null; params?: GuildLogEntry['params'] };
  /** Thêm một nhóm dòng của MỘT lệnh: việc gộp so với nhật ký TRƯỚC lệnh (các dòng cùng lệnh không gộp lẫn nhau). */
  const logMany = (g: MockGuild, specs: LogSpec[]): void => {
    const at = env.now();
    const stale = new Set(specs.flatMap((x) => staleLogIds(g, x.kind, x.actor, x.target, at)));
    if (stale.size > 0) g.log = g.log.filter((l) => !stale.has(l.id));
    for (const x of specs) g.log.unshift(logRow(w(), x.kind, at, x.actor, x.target, x.params ?? {}));
    if (g.log.length > LOG_KEEP) g.log.length = LOG_KEEP;
  };
  const log = (g: MockGuild, kind: GuildLogKind, actor: string | null, target: string | null, params: GuildLogEntry['params'] = {}): void =>
    logMany(g, [{ kind, actor, target, params }]);
  /** Giới hạn tần suất như server (`GuildThrottle`): create 5/giờ, search 30/phút, write 20/phút, action 30/phút, read 60/phút. */
  const THROTTLE: Record<string, [number, number]> = { create: [5, HOUR], search: [30, MINUTE], write: [20, MINUTE], action: [30, MINUTE], read: [60, MINUTE] };
  const hit = (kind: keyof typeof THROTTLE): void => {
    const [limit, window] = THROTTLE[kind]!;
    const now = env.now();
    const stamps = ((me().throttle ??= {})[kind] ??= []).filter((t) => t > now - window);
    me().throttle![kind] = stamps;
    if (stamps.length >= limit) throw fail(429, 'rateLimited');
    stamps.push(now);
  };
  const addXp = (g: MockGuild, amount: number): void => {
    const before = levelOfXp(g.xp);
    g.xp += amount;
    const after = levelOfXp(g.xp);
    for (let level = before + 1; level <= after; level += 1) log(g, 'levelUp', null, null, { level });
  };
  const touch = (g: MockGuild): void => {
    const m = meMember(g, w());
    if (m) m.lastActiveAt = env.now();
  };
  /** Thành viên hiện tại (đã chặn khách): ném 409 guildNotMember. */
  function requireMember(): { g: MockGuild; m: MockMember } {
    const g = myGuild();
    const m = g ? meMember(g, w()) : undefined;
    if (!g || !m) throw fail(409, 'guildNotMember');
    touch(g);
    return { g, m };
  }
  const requireUnlocked = (): void => { if (!isCleared()) throw fail(403, 'locked', 'guild'); };
  function checkCooldown(): void {
    const until = me().cooldownUntil;
    if (until !== null && until > env.now()) throw fail(409, 'guildJoinCooldown', iso(until));
  }
  const materialsOf = (): number => env.profile().resources.materials;
  const addResources = (materials: number, tokens: number): void => {
    const r = env.profile().resources;
    r.materials = Math.min(999_999_999, r.materials + materials);
    r.tokens = Math.min(999_999_999, r.tokens + tokens);
  };

  // ── view ──
  function dayOfMember(g: MockGuild, m: MockMember, day: string): { donated: boolean; raids: number } {
    if (m.userId === w().meId) {
      const d = me().days[day];
      return { donated: d?.donationTier != null, raids: d?.raidsUsed ?? 0 };
    }
    const d = g.npcDays[m.userId]?.[day];
    return { donated: d?.donated ?? false, raids: d?.raids ?? 0 };
  }

  function rankingOf(g: MockGuild, day: string): { rows: { userId: string; username: string; damage: number; raids: number }[] } {
    const by = new Map<string, { userId: string; username: string; damage: number; raids: number }>();
    for (const row of g.damageLog) {
      if (row.day !== day) continue;
      const cur = by.get(row.userId) ?? { userId: row.userId, username: row.username, damage: 0, raids: 0 };
      cur.damage += row.damage;
      cur.raids += 1;
      by.set(row.userId, cur);
    }
    return { rows: [...by.values()].sort((a, b) => b.damage - a.damage || a.username.localeCompare(b.username)) };
  }

  function bossView(g: MockGuild, day: string): GuildBossView {
    const { rows } = rankingOf(g, day);
    const mine = rows.findIndex((r) => r.userId === w().meId);
    return {
      id: g.boss.id, bossId: g.boss.bossId, tier: g.boss.tier, cycle: g.boss.cycle, hpMax: g.boss.hpMax, hpLeft: g.boss.hpLeft,
      spawnedAt: iso(g.boss.spawnedAt),
      ranking: rows.slice(0, 10).map((r, i) => ({ rank: i + 1, userId: r.userId, username: r.username, damage: r.damage, raids: r.raids })),
      myRank: mine >= 0 ? mine + 1 : null,
      myDamageToday: mine >= 0 ? rows[mine]!.damage : 0,
      lastDefeated: g.lastDefeated ? { bossId: g.lastDefeated.bossId, tier: g.lastDefeated.tier, killerName: g.lastDefeated.killerName, defeatedAt: iso(g.lastDefeated.defeatedAt) } : null,
    };
  }

  function hallView(g: MockGuild, day: string): GuildHallView {
    const level = levelOfXp(g.xp);
    const next = GUILD.levels.find((l) => l.level === level + 1);
    const members: GuildMemberView[] = sortMembers(g.members).map((m) => {
      const d = dayOfMember(g, m, day);
      return {
        userId: m.userId, username: m.username, role: m.role, joinedAt: iso(m.joinedAt), lastActiveAt: iso(Math.floor(m.lastActiveAt / HOUR) * HOUR),
        contributionInGuild: m.contribution, donatedToday: d.donated, raidsToday: d.raids,
      };
    });
    return {
      id: g.id, revision: g.revision, name: g.name, emblemId: g.emblemId, motto: g.motto, notice: g.notice,
      noticeEditedAt: g.noticeEditedAt === null ? null : iso(g.noticeEditedAt), noticeEditedBy: g.noticeEditedBy,
      open: g.open, level, xp: g.xp, levelXp: levelDef(level).xpRequired, nextLevelXp: next ? next.xpRequired : null,
      capacity: levelDef(level).capacity, memberCount: g.members.length, createdAt: iso(g.createdAt),
      members, log: g.log.slice(0, LOG_PAGE), logHasMore: g.log.length > LOG_PAGE, boss: bossView(g, day),
      today: {
        donations: members.filter((m) => m.donatedToday).length,
        // gồm cả lượt của người đã rời bang trong ngày (server); `donations` chỉ tính thành viên hiện tại
        raids: g.damageLog.filter((r) => r.day === day).length,
        damage: g.damageLog.filter((r) => r.day === day).reduce((sum, r) => sum + r.damage, 0),
      },
    };
  }

  function view(): GuildView {
    const now = env.now();
    const day = gameDayOf(now);
    const week = gameWeekOf(now);
    const g = myGuild();
    const m = g ? meMember(g, w()) : undefined;
    const d = me().days[day] ?? emptyDay();
    const counter = (c: string): number =>
      c === 'stageWins' ? d.stageWins : c === 'arenaWins' ? d.arenaWins : c === 'challengeClears' ? d.challengeClears : c === 'donations' ? (d.donationTier ? 1 : 0) : d.raidsUsed;
    const claimables: GuildClaimable[] = me().claimables
      .filter((c) => c.claimedAt === null && c.expiresAt > now)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => ({
        id: c.id, source: 'bossKill', bossId: c.bossId, tier: c.tier, guildName: c.guildName, contribution: c.contribution,
        materials: c.materials, tokens: c.tokens, createdAt: iso(c.createdAt), expiresAt: iso(c.expiresAt),
      }));
    const lastRaid = [...me().raids].reverse().find((r) => gameDayOf(Date.parse(r.at)) === day) ?? null;
    const personal: GuildPersonalView = {
      revision: me().revision,
      guildId: g && m ? g.id : null,
      unlocked: Boolean(g && m) || isCleared(),
      joinCooldownUntil: me().cooldownUntil !== null && me().cooldownUntil! > now ? iso(me().cooldownUntil!) : null,
      contribution: me().contribution,
      role: m ? m.role : null,
      joinedAt: m ? iso(m.joinedAt) : null,
      today: {
        stageWins: d.stageWins, arenaWins: d.arenaWins, challengeClears: d.challengeClears, donationTier: d.donationTier,
        raidsUsed: d.raidsUsed, raidsMax: GUILD.raidsPerDay,
      },
      quests: g && m
        ? GUILD.quests.map((q, i) => ({ questId: q.id, progress: Math.min(counter(q.counter), q.target), target: q.target, claimed: (d.claimedMask & (1 << i)) !== 0 }))
        : [],
      shop: GUILD.shop.map((o) => ({ offerId: o.id, bought: me().shop[week]?.[o.id] ?? 0 })),
      lastRaid,
      claimables,
    };
    return {
      serverNow: iso(now), gameDay: day, nextDailyResetAt: iso(nextDailyResetOf(now)), nextWeeklyResetAt: iso(nextWeeklyResetOf(now)),
      personal, hall: g && m ? hallView(g, day) : null,
    };
  }

  // ── truy vấn ──
  const entryOf = (g: MockGuild): GuildDirectoryEntry => {
    const level = levelOfXp(g.xp);
    return {
      id: g.id, name: g.name, emblemId: g.emblemId, motto: g.motto, level, memberCount: g.members.length,
      capacity: levelDef(level).capacity, open: g.open, leaderName: g.members.find((m) => m.role === 'leader')?.username ?? '',
    };
  };

  function searchGuilds(q: string, page: number, onlyOpen: boolean): GuildDirectoryPage {
    hit('search');
    if (q.length > 16) throw fail(400, 'validation', 'q');
    if (!Number.isInteger(page) || page < 1 || page > 50) throw fail(400, 'validation', 'page');
    const key = guildSearchKey(q);
    const rows = w().guilds
      .filter((g) => (key === '' || guildSearchKey(g.name).includes(key)) && (!onlyOpen || g.open))
      .sort((a, b) => Number(b.open) - Number(a.open) || b.xp - a.xp || b.members.length - a.members.length || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE + 1);
    return { items: slice.slice(0, PAGE_SIZE).map(entryOf), page, pageSize: PAGE_SIZE, hasMore: slice.length > PAGE_SIZE };
  }

  function getGuild(id: string): GuildPublicView {
    hit('search');
    const g = findGuild(id);
    if (!g) throw fail(404, 'notFound');
    return {
      ...entryOf(g), createdAt: iso(g.createdAt), bossTier: g.boss.tier,
      officerNames: g.members.filter((m) => m.role === 'officer').map((m) => m.username),
    };
  }

  function getGuildLog(beforeId: number): GuildLogPage {
    hit('read');
    const g = myGuild();
    if (!g || !meMember(g, w())) throw fail(409, 'guildNotMember');
    if (!Number.isFinite(beforeId) || beforeId < 1) throw fail(400, 'validation', 'beforeId');
    const rows = g.log.filter((e) => e.id < beforeId);
    return { entries: rows.slice(0, LOG_PAGE), hasMore: rows.length > LOG_PAGE };
  }

  // ── lệnh ──
  /** `throttled`: chỉ `POST /api/guild/sync` (C1) bị giới hạn 60/phút; `session/sync` thì không. */
  function sync(throttled = false): void {
    if (throttled) hit('read');
    const now = env.now();
    const m = me();
    m.claimables = m.claimables.filter((c) => c.expiresAt >= now - CLAIMABLE_PURGE);
    const keepFrom = gameDayOf(now - 14 * DAY);
    for (const day of Object.keys(m.days)) if (day < keepFrom) delete m.days[day];
    const g = myGuild();
    if (g) touch(g);
  }

  function createGuild(req: { name: string; emblemId: string; motto: string }): void {
    const now = env.now();
    const m = me();
    // Giới hạn tần suất: 5 lần/giờ/người (tính mọi lần gọi, như GuildThrottle).
    hit('create');
    // Thứ tự server: trường thân → locked → đã ở bang → hạn chờ → huy hiệu/tên/khẩu hiệu → trùng tên → đủ ĐV.
    if (typeof req.name !== 'string') throw fail(400, 'validation', 'name');
    if (typeof req.emblemId !== 'string') throw fail(400, 'validation', 'emblemId');
    if (typeof req.motto !== 'string') throw fail(400, 'validation', 'motto');
    requireUnlocked();
    if (myGuild() && meMember(myGuild()!, w())) throw fail(409, 'guildAlreadyMember');
    checkCooldown();
    if (!(GUILD.emblems as string[]).includes(req.emblemId)) throw fail(400, 'validation', 'emblemId');
    const name = normalizeGuildName(req.name);
    if (!name.ok) throw fail(400, name.code, name.detail);
    const motto = normalizeMotto(req.motto);
    if (!motto.ok) throw fail(400, 'guildTextInvalid', motto.detail);
    if (w().guilds.some((g) => guildSearchKey(g.name) === name.key)) throw fail(409, 'guildNameTaken');
    if (materialsOf() < GUILD.createCostMaterials) throw fail(400, 'notEnoughMaterials');

    env.profile().resources.materials -= GUILD.createCostMaterials;
    w().seq += 1;
    const g: MockGuild = {
      id: `g_mock_${w().seq}`, name: name.name, emblemId: req.emblemId as GuildEmblemId, motto: motto.text, notice: '',
      noticeEditedAt: null, noticeEditedBy: null, open: true, xp: 0, createdAt: now, revision: 1,
      members: [{ userId: w().meId, username: w().meName, role: 'leader', joinedAt: now, lastActiveAt: now, contribution: 0 }],
      log: [], boss: undefined as unknown as MockBoss, lastDefeated: null, damageLog: [], npcDays: {},
    };
    g.boss = spawnBoss(g, 1, now); // 1 người ⇒ hệ số tối thiểu 5 ⇒ 60.000 máu
    log(g, 'created', w().meName, null);
    log(g, 'bossSpawned', null, null, { bossId: g.boss.bossId, tier: g.boss.tier });
    // Thành viên NPC theo đặc tả 5.5.
    const rng = mulberry32(hashSeed(g.id));
    for (const [username, role] of [['thuyen_pho_lan', 'officer'], ['bao_cat', 'member'], ['neo_vang', 'member'], ['muoi_bien', 'member']] as const) {
      g.members.push({
        userId: `u_npc_${username}`, username, role, joinedAt: now - Math.floor(rng() * 5) * HOUR,
        lastActiveAt: now - Math.floor(rng() * 20 * HOUR), contribution: Math.floor(rng() * 200),
      });
      log(g, 'joined', username, null);
    }
    w().guilds.push(g);
    m.guildId = g.id;
    m.joinedAt = now;
    bumpPersonal();
  }

  function joinGuild(id: string): void {
    hit('action');
    requireUnlocked();
    if (myGuild() && meMember(myGuild()!, w())) throw fail(409, 'guildAlreadyMember');
    const g = findGuild(id);
    if (!g) throw fail(404, 'notFound');
    checkCooldown();
    if (!g.open) throw fail(409, 'guildClosed');
    if (g.members.length >= capacityOfXp(g.xp)) throw fail(409, 'guildFull');
    const now = env.now();
    g.members.push({ userId: w().meId, username: w().meName, role: 'member', joinedAt: now, lastActiveAt: now, contribution: 0 });
    log(g, 'joined', w().meName, null);
    bumpGuild(g);
    me().guildId = g.id;
    me().joinedAt = now;
    bumpPersonal();
  }

  function leaveGuild(): void {
    hit('action');
    const { g, m } = requireMember();
    if (m.role === 'leader') throw fail(409, 'guildLeaderMustTransfer', g.members.length > 1 ? 'transfer' : 'disband');
    g.members = g.members.filter((x) => x !== m);
    log(g, 'left', w().meName, null);
    bumpGuild(g);
    me().guildId = null;
    me().joinedAt = null;
    me().cooldownUntil = env.now() + GUILD.leaveCooldownHours * HOUR;
    bumpPersonal();
  }

  function disbandGuild(confirm: boolean): void {
    hit('action');
    if (confirm !== true) throw fail(400, 'confirmRequired');
    const { g, m } = requireMember();
    if (m.role !== 'leader') throw fail(403, 'guildForbidden', 'disband');
    if (g.members.length > 1) throw fail(409, 'guildLeaderMustTransfer', 'members');
    w().guilds = w().guilds.filter((x) => x !== g);
    me().guildId = null;
    me().joinedAt = null;
    bumpPersonal();
  }

  function updateSettings(patch: GuildSettingsPatch): void {
    hit('write');
    const has = (v: unknown): boolean => v !== undefined && v !== null;
    if (!has(patch.notice) && !has(patch.open) && !has(patch.motto) && !has(patch.emblemId)) throw fail(400, 'validation', 'body');
    // Server chuẩn hoá + kiểm MỌI trường TRƯỚC khi khoá bang / kiểm quyền.
    if (has(patch.emblemId) && !(GUILD.emblems as string[]).includes(patch.emblemId as string)) throw fail(400, 'validation', 'emblemId');
    let notice: string | null = null;
    if (has(patch.notice)) {
      const r = normalizeNotice(patch.notice as string);
      if (!r.ok) throw fail(400, 'guildTextInvalid', r.detail);
      notice = r.text;
    }
    let motto: string | null = null;
    if (has(patch.motto)) {
      const r = normalizeMotto(patch.motto as string);
      if (!r.ok) throw fail(400, 'guildTextInvalid', r.detail);
      motto = r.text;
    }
    const { g, m } = requireMember();
    const manage = m.role === 'leader' || m.role === 'officer';
    if (has(patch.notice) && !manage) throw fail(403, 'guildForbidden', 'notice');
    if (has(patch.open) && !manage) throw fail(403, 'guildForbidden', 'open');
    if (has(patch.motto) && m.role !== 'leader') throw fail(403, 'guildForbidden', 'settings');
    if (has(patch.emblemId) && m.role !== 'leader') throw fail(403, 'guildForbidden', 'settings');

    const specs: LogSpec[] = [];
    if (notice !== null && notice !== g.notice) {
      g.notice = notice;
      g.noticeEditedAt = env.now();
      g.noticeEditedBy = w().meName;
      specs.push({ kind: 'noticeEdited', actor: w().meName, target: null });
    }
    const params: GuildLogEntry['params'] = {};
    if (has(patch.open) && patch.open !== g.open) { g.open = patch.open as boolean; params.open = g.open; }
    if (motto !== null && motto !== g.motto) { g.motto = motto; params.motto = true; }
    if (has(patch.emblemId) && patch.emblemId !== g.emblemId) { g.emblemId = patch.emblemId as GuildEmblemId; params.emblem = true; }
    if (Object.keys(params).length > 0) specs.push({ kind: 'settingsChanged', actor: w().meName, target: null, params });
    if (specs.length > 0) {
      logMany(g, specs);
      bumpGuild(g);
    }
  }

  /** Giới hạn đổi vai trò THẬT theo bang: 10 lần / 10 phút (no-op không tính); vượt → 429 rateLimited detail roleChanges, không đổi gì. */
  function roleChangeHit(g: MockGuild): void {
    const now = env.now();
    const stamps = (g.roleChanges ?? []).filter((t) => t > now - 10 * MINUTE);
    if (stamps.length >= 10) throw fail(429, 'rateLimited', 'roleChanges');
    stamps.push(now);
    g.roleChanges = stamps;
  }

  type TargetAction = 'promote' | 'demote' | 'kick' | 'transfer';
  function memberAction(action: TargetAction, userId: string): void {
    hit('action');
    if (userId === w().meId) throw fail(400, 'validation', 'self'); // server kiểm TRƯỚC khi khoá bang
    const { g, m } = requireMember();
    // Quyền theo vai trò người làm (2.6); riêng "mời rời" của Phó bang chỉ áp lên Thành viên (kiểm sau khi biết mục tiêu).
    if (action === 'kick' ? m.role === 'member' : m.role !== 'leader') throw fail(403, 'guildForbidden', action);
    const target = g.members.find((x) => x.userId === userId);
    if (!target) throw fail(404, 'notFound');
    if (action === 'kick' && m.role === 'officer' && target.role !== 'member') throw fail(403, 'guildForbidden', 'kick');
    const officers = g.members.filter((x) => x.role === 'officer').length;
    if (action === 'promote') {
      if (target.role === 'officer') return; // idempotent
      if (officers >= GUILD.maxOfficers) throw fail(409, 'guildOfficerLimit');
      roleChangeHit(g);
      target.role = 'officer';
      log(g, 'promoted', w().meName, target.username);
    } else if (action === 'demote') {
      if (target.role === 'member') return; // idempotent
      roleChangeHit(g);
      target.role = 'member';
      log(g, 'demoted', w().meName, target.username);
    } else if (action === 'kick') {
      g.members = g.members.filter((x) => x !== target);
      log(g, 'kicked', w().meName, target.username);
    } else {
      // Trao quyền: (1) hạ Thuyền trưởng cũ, (2) nâng mục tiêu. Cũ thành Phó bang nếu còn chỗ, ngược lại Thành viên.
      roleChangeHit(g);
      const officersAfter = officers - (target.role === 'officer' ? 1 : 0);
      m.role = officersAfter + 1 <= GUILD.maxOfficers ? 'officer' : 'member';
      target.role = 'leader';
      log(g, 'leaderTransferred', w().meName, target.username);
    }
    bumpGuild(g);
    if (action === 'transfer') bumpPersonal(); // server chỉ tăng revision cá nhân của người gọi khi trao quyền (mục tiêu là NPC)
  }

  function donate(tier: GuildDonationTier): void {
    hit('action');
    const def = GUILD.donations.find((d) => d.tier === tier);
    if (!def) throw fail(400, 'validation', 'tier');
    const { g, m } = requireMember();
    const d = today();
    if (d.donationTier !== null) throw fail(409, 'guildDonationLimit');
    if (materialsOf() < def.materials) throw fail(400, 'notEnoughMaterials');
    env.profile().resources.materials -= def.materials;
    d.donationTier = tier;
    me().contribution += def.contribution;
    m.contribution += def.contribution;
    log(g, 'donated', w().meName, null, { tier });
    addXp(g, def.guildXp); // levelUp ghi SAU donated
    bumpGuild(g);
    bumpPersonal();
  }

  function claimQuest(questId: string): void {
    hit('action');
    const { g, m } = requireMember();
    const index = GUILD.quests.findIndex((q) => q.id === questId);
    if (index < 0) throw fail(404, 'notFound');
    const q = GUILD.quests[index]!;
    const v = view();
    const progress = v.personal.quests[index]!;
    const d = today();
    if ((d.claimedMask & (1 << index)) !== 0) throw fail(409, 'guildQuestClaimed', questId);
    if (progress.progress < q.target) throw fail(409, 'guildQuestIncomplete', questId);
    d.claimedMask |= 1 << index;
    me().contribution += q.contribution;
    m.contribution += q.contribution;
    addXp(g, q.guildXp);
    bumpGuild(g);
    bumpPersonal();
  }

  /** Giết boss hiện tại (`killer` là người cuối); phát thưởng chờ nhận cho người chơi nếu đã đánh; boss kế xuất hiện. */
  function defeatBoss(g: MockGuild, killerName: string | null): void {
    const now = env.now();
    const def = bossDefOf(g.boss.cycle);
    g.lastDefeated = { bossId: g.boss.bossId, tier: g.boss.tier, killerName, defeatedAt: now };
    log(g, 'bossDefeated', killerName, null, { bossId: g.boss.bossId, tier: g.boss.tier });
    const mine = meMember(g, w());
    const myRows = g.damageLog.filter((r) => r.bossInstanceId === g.boss.id && r.userId === w().meId);
    // Điều kiện nhận (server `EligibleKillRecipientsAsync`): (a) thâm niên — vào bang không muộn hơn lúc boss xuất hiện HOẶC đã đánh boss này
    // ở một ngày game TRƯỚC ngày kết liễu; (b) trần tuần — chưa đủ `maxKillRewardsPerWeek` thưởng hạ boss có tài nguyên tạo trong tuần game của mình.
    const day = gameDayOf(now);
    const tenured = Boolean(mine) && (mine!.joinedAt <= g.boss.spawnedAt || myRows.some((r) => r.day < day));
    const weekEnd = nextWeeklyResetOf(now);
    const weekStart = weekEnd - 7 * DAY;
    const inWeek = me().claimables.filter((c) => (c.materials > 0 || c.tokens > 0) && c.createdAt >= weekStart && c.createdAt < weekEnd).length;
    const underCap = def.killReward.materials <= 0 && def.killReward.tokens <= 0 ? true : inWeek < GUILD.maxKillRewardsPerWeek;
    if (mine && myRows.length > 0 && tenured && underCap) {
      me().claimables.push({
        id: `c_mock_${++w().seq}`, bossId: def.id, tier: def.tier, guildName: g.name, contribution: def.killContribution,
        materials: def.killReward.materials, tokens: def.killReward.tokens, createdAt: now, expiresAt: now + GUILD.claimableExpiryDays * DAY, claimedAt: null,
      });
      bumpPersonal();
    }
    g.boss = spawnBoss(g, g.boss.cycle + 1, now);
    log(g, 'bossSpawned', null, null, { bossId: g.boss.bossId, tier: g.boss.tier });
  }

  /** Đánh boss (đồ chơi). `bossAtSend` = id boss lúc người chơi bấm (để mô phỏng `guildBossChanged`). */
  function raid(requestId: string, bossAtSend: string | null): void {
    hit('action');
    if (typeof requestId !== 'string' || !/^[0-9a-f-]{8,}$/i.test(requestId)) throw fail(400, 'validation', 'requestId');
    // Thứ tự server: gửi lại cùng requestId (202, không lượt mới) → guildNotMember → guildRaidLimit → formationInvalid → guildBossChanged.
    if (me().raids.some((r) => r.requestId === requestId)) return;
    const { g, m } = requireMember();
    const d = today();
    if (d.raidsUsed >= GUILD.raidsPerDay) throw fail(409, 'guildRaidLimit');
    const profile = env.profile();
    // Đội chiến dịch rỗng/không hợp lệ: server đã thay bằng đội mặc định khi nạp hồ sơ (`ProfileSanitizer`) nên `formationInvalid`
    // gần như không xảy ra; mock đánh bằng đội mặc định.
    const valid = checkFormation(profile, profile.formations.campaign, BALANCE.campaign.maxAllyUnits).length === 0;
    if (bossAtSend !== null && bossAtSend !== g.boss.id) throw fail(409, 'guildBossChanged');

    // Đồ chơi (không phải luật thật): sát thương cỡ số của server (≈ 6.900 / 1.700 / 2.800 theo bậc với đội khá), không bao giờ quá
    // máu boss TRONG TRẬN = min(máu chung còn lại, battleHpCap).
    const rand = mulberry32(hashSeed(`guildraid:${requestId}`))();
    const power = valid ? derive(profile, env.now()).teamPower.campaign : defaultTeamPower(profile);
    const bossDef = bossDefOf(g.boss.cycle);
    const raw = Math.round(power * RAID_POWER_MULT * RAID_TIER_FACTOR[Math.min(g.boss.tier, 3) - 1]! * (0.9 + 0.2 * rand));
    const applied = Math.min(raw, g.boss.hpLeft, bossDef.battleHpCap);
    g.boss.hpLeft -= applied;
    const reward = GUILD.raidReward;
    const contribution = Math.min(reward.maxContribution, reward.baseContribution + Math.floor(applied / reward.damagePerContribution));
    d.raidsUsed += 1;
    me().contribution += contribution;
    m.contribution += contribution;
    addXp(g, reward.guildXp);
    const now = env.now();
    const day = gameDayOf(now);
    const killed = g.boss.hpLeft <= 0;
    const result: GuildRaidResult = {
      raidId: `r_mock_${++w().seq}`, requestId, bossId: g.boss.bossId, tier: g.boss.tier, raidIndex: d.raidsUsed, damage: applied,
      outcome: 'defeat', reason: 'alliesDefeated', rounds: 9, contribution, killedBoss: killed, at: iso(now),
    };
    me().raids.push(result);
    if (me().raids.length > 50) me().raids.shift();
    g.damageLog.push({ bossInstanceId: g.boss.id, userId: w().meId, username: w().meName, day, damage: applied });
    if (g.damageLog.length > 400) g.damageLog.splice(0, g.damageLog.length - 400);
    if (killed) defeatBoss(g, w().meName);
    bumpGuild(g);
    bumpPersonal();
  }

  function buyOffer(offerId: string): void {
    hit('action');
    const { g } = requireMember();
    const offer = GUILD.shop.find((o) => o.id === offerId);
    if (!offer) throw fail(404, 'notFound');
    if (levelOfXp(g.xp) < offer.requiredLevel) throw fail(403, 'guildShopLocked', offerId);
    const week = gameWeekOf(env.now());
    const bought = me().shop[week]?.[offerId] ?? 0;
    if (bought >= offer.weeklyLimit) throw fail(409, 'guildShopLimit', offerId);
    if (me().contribution < offer.costContribution) throw fail(400, 'notEnoughContribution');
    me().contribution -= offer.costContribution;
    addResources(offer.reward.materials, offer.reward.tokens);
    const weekly = (me().shop[week] ??= {});
    weekly[offerId] = bought + 1;
    for (const old of Object.keys(me().shop)) if (old < week) delete me().shop[old];
    bumpPersonal();
  }

  /** Trả true khi thưởng có ĐV/HL (server chỉ đẩy `profileUpdated` trong trường hợp đó). */
  function claimReward(id: string): boolean {
    hit('action');
    const c = me().claimables.find((x) => x.id === id);
    if (!c) throw fail(404, 'notFound');
    const now = env.now();
    if (c.claimedAt !== null || c.expiresAt <= now) throw fail(409, 'guildClaimGone');
    c.claimedAt = now;
    me().contribution += c.contribution;
    addResources(c.materials, c.tokens);
    bumpPersonal();
    return c.materials > 0 || c.tokens > 0;
  }

  /** Điểm móc đếm trận (2.8): chỉ tính trận THẮNG khi đang là thành viên; không đổi revision, không đẩy hub. */
  function countWin(mode: BattleMode, n = 1): void {
    const g = myGuild();
    if (!g || !meMember(g, w())) return;
    const d = today();
    const key = mode === 'stage' ? 'stageWins' : mode === 'arena' ? 'arenaWins' : 'challengeClears';
    d[key] = Math.min(999, d[key] + n);
  }

  // ── NPC (bảng điều khiển dev): mỗi lệnh đổi trạng thái như người khác trong bang đổi ──
  type NpcAction = 'donate' | 'raid' | 'join' | 'kickMe' | 'promoteMe' | 'demoteMe' | 'killBoss' | 'editNotice' | 'leaderMe' | 'levelUp';
  const NPC_ACTIONS: readonly NpcAction[] = ['donate', 'raid', 'join', 'kickMe', 'promoteMe', 'demoteMe', 'killBoss', 'editNotice', 'leaderMe', 'levelUp'];
  const NOTICES = ['Tối nay 20h đánh boss!', 'Nhớ góp quỹ mỗi ngày nhé cả nhà.', 'Ai còn lượt boss thì ra khơi giúp bang.', 'Cuối tuần nhớ đổi hàng ở cửa hàng bang.'];

  function npc(action: NpcAction): void {
    const g = myGuild();
    if (!g || !meMember(g, w())) {
      // Không có bang để tác động.
      throw new Error('guild.npc: người chơi chưa ở bang nào (dùng cờ ?guild=member hoặc lập/gia nhập bang trước)');
    }
    const now = env.now();
    const day = gameDayOf(now);
    const others = g.members.filter((m) => m.userId !== w().meId);
    const pick = (): MockMember | undefined => others[Math.floor(Math.random() * others.length)];
    const dayOf = (m: MockMember): NpcDay => ((g.npcDays[m.userId] ??= {})[day] ??= { donated: false, raids: 0 });
    switch (action) {
      case 'donate': {
        const m = others.find((x) => !dayOf(x).donated) ?? pick();
        if (!m) return;
        dayOf(m).donated = true;
        m.contribution += 10;
        m.lastActiveAt = now;
        addXp(g, 10);
        log(g, 'donated', m.username, null, { tier: 'small' });
        bumpGuild(g);
        return;
      }
      case 'raid': {
        const m = others.find((x) => dayOf(x).raids < GUILD.raidsPerDay) ?? pick();
        if (!m) return;
        const damage = Math.min(g.boss.hpLeft, 3000 + Math.floor(Math.random() * 7000));
        dayOf(m).raids += 1;
        g.boss.hpLeft -= damage;
        g.damageLog.push({ bossInstanceId: g.boss.id, userId: m.userId, username: m.username, day, damage });
        m.contribution += Math.min(25, 5 + Math.floor(damage / 1000));
        m.lastActiveAt = now;
        addXp(g, GUILD.raidReward.guildXp);
        if (g.boss.hpLeft <= 0) defeatBoss(g, m.username);
        bumpGuild(g);
        return;
      }
      case 'join': {
        if (g.members.length >= capacityOfXp(g.xp)) return;
        const used = new Set(g.members.map((m) => m.username));
        let n = 1;
        while (used.has(`khach_${n}`)) n += 1;
        g.members.push({ userId: `u_npc_khach_${n}`, username: `khach_${n}`, role: 'member', joinedAt: now, lastActiveAt: now, contribution: 0 });
        log(g, 'joined', `khach_${n}`, null);
        bumpGuild(g);
        return;
      }
      case 'kickMe': {
        const leader = g.members.find((m) => m.role === 'leader' && m.userId !== w().meId)?.username ?? 'thuyen_truong_hung';
        const mine = meMember(g, w())!;
        g.members = g.members.filter((m) => m !== mine);
        log(g, 'kicked', leader, w().meName);
        bumpGuild(g);
        me().guildId = null;
        me().joinedAt = null;
        me().cooldownUntil = now + GUILD.kickCooldownHours * HOUR;
        bumpPersonal();
        return;
      }
      case 'promoteMe': {
        const mine = meMember(g, w())!;
        if (mine.role !== 'member') return;
        mine.role = 'officer';
        log(g, 'promoted', g.members.find((m) => m.role === 'leader')?.username ?? null, w().meName);
        bumpGuild(g);
        bumpPersonal();
        return;
      }
      case 'demoteMe': {
        const mine = meMember(g, w())!;
        if (mine.role !== 'officer') return;
        mine.role = 'member';
        log(g, 'demoted', g.members.find((m) => m.role === 'leader')?.username ?? null, w().meName);
        bumpGuild(g);
        bumpPersonal();
        return;
      }
      case 'leaderMe': {
        const mine = meMember(g, w())!;
        if (mine.role === 'leader') return;
        const old = g.members.find((m) => m.role === 'leader');
        if (old) old.role = 'officer';
        mine.role = 'leader';
        log(g, 'leaderTransferred', old?.username ?? null, w().meName);
        bumpGuild(g);
        bumpPersonal();
        return;
      }
      case 'killBoss': {
        const m = pick() ?? meMember(g, w())!;
        if (m.userId !== w().meId) {
          g.damageLog.push({ bossInstanceId: g.boss.id, userId: m.userId, username: m.username, day, damage: g.boss.hpLeft });
        }
        g.boss.hpLeft = 0;
        defeatBoss(g, m.username);
        bumpGuild(g);
        return;
      }
      case 'editNotice': {
        const m = g.members.find((x) => x.role !== 'member' && x.userId !== w().meId) ?? pick();
        if (!m) return;
        const next = NOTICES[(NOTICES.indexOf(g.notice) + 1) % NOTICES.length]!;
        g.notice = next;
        g.noticeEditedAt = now;
        g.noticeEditedBy = m.username;
        log(g, 'noticeEdited', m.username, null);
        bumpGuild(g);
        return;
      }
      case 'levelUp': {
        const next = GUILD.levels.find((l) => l.level === levelOfXp(g.xp) + 1);
        if (!next) return;
        addXp(g, next.xpRequired - g.xp);
        bumpGuild(g);
        return;
      }
    }
  }

  // ── tiện ích dev bổ sung ──
  function giveClaimable(): void {
    const now = env.now();
    const def = bossDefOf(1);
    const g = myGuild();
    me().claimables.push({
      id: `c_mock_${++w().seq}`, bossId: def.id, tier: def.tier, guildName: g?.name ?? 'Hải Âu Bạc', contribution: def.killContribution,
      materials: def.killReward.materials, tokens: def.killReward.tokens, createdAt: now, expiresAt: now + GUILD.claimableExpiryDays * DAY, claimedAt: null,
    });
    bumpPersonal();
  }

  /** Thêm `n` bang phụ (để thử "Xem thêm" của thư mục: trang 20). */
  function fillDirectory(n: number): void {
    const now = env.now();
    for (let i = 0; i < n; i += 1) {
      w().seq += 1;
      const rng = mulberry32(hashSeed(`fill${w().seq}`));
      const members = 1 + Math.floor(rng() * 6);
      const g: MockGuild = {
        id: `g_fill_${w().seq}`, name: `Bang Thử ${String(w().seq).padStart(2, '0')}`, emblemId: GUILD.emblems[Math.floor(rng() * GUILD.emblems.length)]!,
        motto: 'Bang dựng sẵn để thử danh sách dài', notice: '', noticeEditedAt: null, noticeEditedBy: null, open: rng() > 0.3,
        xp: Math.floor(rng() * 2000), createdAt: now - Math.floor(rng() * 60) * DAY, revision: 1, members: [], log: [],
        boss: undefined as unknown as MockBoss, lastDefeated: null, damageLog: [], npcDays: {},
      };
      for (let k = 0; k < members; k += 1) {
        const username = `${NPC_NAMES[(k + w().seq) % NPC_NAMES.length]}_${w().seq}`;
        g.members.push({ userId: `u_npc_${username}`, username, role: k === 0 ? 'leader' : 'member', joinedAt: now - DAY, lastActiveAt: now - HOUR, contribution: Math.floor(rng() * 100) });
      }
      g.boss = spawnBoss(g, 1, now);
      w().guilds.push(g);
    }
  }

  return {
    view, searchGuilds, getGuild, getGuildLog, sync, createGuild, joinGuild, leaveGuild, disbandGuild, updateSettings,
    promote: (userId: string) => memberAction('promote', userId),
    demote: (userId: string) => memberAction('demote', userId),
    kick: (userId: string) => memberAction('kick', userId),
    transfer: (userId: string) => memberAction('transfer', userId),
    donate, claimQuest, raid, buyOffer, claimReward, countWin, npc, giveClaimable, fillDirectory,
    /** id boss hiện tại (để lệnh đánh chụp lại lúc gửi). */
    currentBossId: (): string | null => myGuild()?.boss.id ?? null,
    isMember: (): boolean => Boolean(myGuild() && meMember(myGuild()!, w())),
    NPC_ACTIONS,
  };
}

export type GuildMock = ReturnType<typeof createGuildMock>;
