/**
 * HỢP ĐỒNG BANG HỘI (docs/DAC-TA-BANG-HOI.md mục 4.2–4.3). Tên kiểu, trường và mã là hợp đồng với server.
 * Mọi mốc thời gian là chuỗi ISO-8601 UTC (`yyyy-MM-ddTHH:mm:ss.sssZ` hoặc không có phần ms) — cùng định dạng `serverNow`.
 */
import type { BattleEndReason, BattleOutcome } from './battle';

export type GuildRole = 'leader' | 'officer' | 'member';
export type GuildEmblemId =
  | 'neo' | 'la_ban' | 'buom' | 'hai_au' | 'song' | 'sao_bien'
  | 'ca_voi' | 'hai_dang' | 'banh_lai' | 'bach_tuoc' | 'vo_oc' | 'mai_cheo';
export type GuildDonationTier = 'small' | 'medium' | 'large';
export type GuildQuestCounter = 'stageWins' | 'arenaWins' | 'challengeClears' | 'donations' | 'raids';
export type GuildLogKind =
  | 'created' | 'joined' | 'left' | 'kicked' | 'promoted' | 'demoted' | 'leaderTransferred'
  | 'noticeEdited' | 'settingsChanged' | 'donated' | 'levelUp' | 'bossDefeated' | 'bossSpawned';
export type GuildClaimSource = 'bossKill';
/** Sáu khu vực của sảnh bang; cũng là phần tử cuối của route `#/guild/<tab>`. */
export type GuildTab = 'hall' | 'members' | 'quests' | 'boss' | 'shop' | 'log';

/** 12 huy hiệu cố định, đúng thứ tự hiển thị. */
export const GUILD_EMBLEM_IDS: readonly GuildEmblemId[] = [
  'neo', 'la_ban', 'buom', 'hai_au', 'song', 'sao_bien', 'ca_voi', 'hai_dang', 'banh_lai', 'bach_tuoc', 'vo_oc', 'mai_cheo',
];
/** Sáu tab, đúng thứ tự hiển thị. */
export const GUILD_TABS: readonly GuildTab[] = ['hall', 'members', 'quests', 'boss', 'shop', 'log'];
export const GUILD_DONATION_TIERS: readonly GuildDonationTier[] = ['small', 'medium', 'large'];

// ── Body request (4.2) ──────────────────────────────────────────────────────────────
export interface CreateGuildRequest { name: string; emblemId: GuildEmblemId; motto: string }
/** Trường vắng/null = giữ nguyên. Patch rỗng → 400 validation detail "body". */
export interface GuildSettingsPatch { notice?: string | null; open?: boolean | null; motto?: string | null; emblemId?: GuildEmblemId | null }
export interface DonateRequest { tier: GuildDonationTier }
/** UUID v4 do client sinh mỗi lần bấm "Ra khơi"; giữ nguyên khi gửi lại. */
export interface RaidRequest { requestId: string }
export interface DisbandGuildRequest { confirm: boolean }

// ── View đẩy qua hub `guildUpdated` (4.3) ───────────────────────────────────────────
/** Hai phần có revision riêng — client gộp theo `mergeGuildView` (`state/guildStore.ts`). */
export interface GuildView {
  serverNow: string;
  /** yyyy-MM-dd */
  gameDay: string;
  nextDailyResetAt: string;
  nextWeeklyResetAt: string;
  personal: GuildPersonalView;
  /** null khi không ở bang nào. Khi khác null: `hall.id === personal.guildId`. */
  hall: GuildHallView | null;
}

export interface GuildPersonalView {
  /** guild_players.revision (0 khi chưa có dòng). Tăng mỗi lần phần cá nhân đổi. */
  revision: number;
  guildId: string | null;
  unlocked: boolean;
  joinCooldownUntil: string | null;
  /** Số dư Điểm Cống Hiến. */
  contribution: number;
  role: GuildRole | null;
  joinedAt: string | null;
  today: GuildTodayView;
  /** Đúng thứ tự content; rỗng khi không ở bang. */
  quests: GuildQuestProgress[];
  /** Mọi món, `bought` = số đã mua tuần này. */
  shop: GuildShopPurchaseView[];
  /** Lượt gần nhất trong NGÀY GAME hiện tại. */
  lastRaid: GuildRaidResult | null;
  /** Chưa nhận, chưa hết hạn, mới nhất trước. */
  claimables: GuildClaimable[];
}

export interface GuildTodayView {
  stageWins: number;
  arenaWins: number;
  challengeClears: number;
  donationTier: GuildDonationTier | null;
  raidsUsed: number;
  raidsMax: number;
}
export interface GuildQuestProgress { questId: string; progress: number; target: number; claimed: boolean }
export interface GuildShopPurchaseView { offerId: string; bought: number }
export interface GuildRaidResult {
  raidId: string;
  requestId: string;
  bossId: string;
  tier: number;
  raidIndex: number;
  damage: number;
  outcome: BattleOutcome;
  reason: BattleEndReason;
  rounds: number;
  contribution: number;
  killedBoss: boolean;
  at: string;
}
export interface GuildClaimable {
  id: string;
  source: GuildClaimSource;
  bossId: string;
  tier: number;
  guildName: string;
  contribution: number;
  materials: number;
  tokens: number;
  createdAt: string;
  expiresAt: string;
}

export interface GuildHallView {
  id: string;
  /** guilds.revision. */
  revision: number;
  name: string;
  emblemId: GuildEmblemId;
  motto: string;
  notice: string;
  noticeEditedAt: string | null;
  noticeEditedBy: string | null;
  open: boolean;
  level: number;
  xp: number;
  /** XP mốc đầu cấp hiện tại; `nextLevelXp` null khi cấp tối đa. */
  levelXp: number;
  nextLevelXp: number | null;
  capacity: number;
  memberCount: number;
  createdAt: string;
  /** Sắp: leader → officer → member, rồi contributionInGuild giảm dần, rồi joinedAt tăng dần. */
  members: GuildMemberView[];
  /** 30 dòng mới nhất (id giảm dần). */
  log: GuildLogEntry[];
  logHasMore: boolean;
  boss: GuildBossView;
  today: { donations: number; raids: number; damage: number };
}
export interface GuildMemberView {
  userId: string;
  username: string;
  role: GuildRole;
  joinedAt: string;
  lastActiveAt: string;
  contributionInGuild: number;
  donatedToday: boolean;
  raidsToday: number;
}
export interface GuildLogEntry {
  id: number;
  kind: GuildLogKind;
  at: string;
  actorName: string | null;
  targetName: string | null;
  /** donated: { tier } · levelUp: { level } · bossDefeated/bossSpawned: { bossId, tier } · settingsChanged: { open?, motto?, emblem? } */
  params: Record<string, string | number | boolean>;
}
export interface GuildBossView {
  id: string;
  bossId: string;
  tier: number;
  cycle: number;
  hpMax: number;
  hpLeft: number;
  spawnedAt: string;
  /** Top 10 sát thương hôm nay trong bang (mọi boss), damage giảm dần rồi username tăng dần. */
  ranking: GuildDamageRow[];
  myRank: number | null;
  myDamageToday: number;
  lastDefeated: { bossId: string; tier: number; killerName: string | null; defeatedAt: string } | null;
}
export interface GuildDamageRow { rank: number; userId: string; username: string; damage: number; raids: number }

// ── Truy vấn (Q1–Q3) ────────────────────────────────────────────────────────────────
export interface GuildDirectoryEntry {
  id: string;
  name: string;
  emblemId: GuildEmblemId;
  motto: string;
  level: number;
  memberCount: number;
  capacity: number;
  open: boolean;
  leaderName: string;
}
export interface GuildDirectoryPage { items: GuildDirectoryEntry[]; page: number; pageSize: number; hasMore: boolean }
export interface GuildPublicView extends GuildDirectoryEntry { createdAt: string; bossTier: number; officerNames: string[] }
export interface GuildLogPage { entries: GuildLogEntry[]; hasMore: boolean }
