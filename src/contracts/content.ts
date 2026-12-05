/**
 * HỢP ĐỒNG KIỂU CỦA NỘI DUNG GAME (dữ liệu cân bằng có thể chỉnh).
 * Nội dung nằm trên SERVER (C#, dự án `server/src/TramCongHuong.Content`) và được gửi cho client
 * qua `GET /api/content` dưới dạng `ContentCatalog` (xem `api.ts`). Tệp này mô tả hình dạng JSON.
 * Văn bản hiển thị KHÔNG nằm trong dữ liệu: chỉ lưu khoá bản địa hoá (`...Key`); chuỗi nằm ở
 * `locales/<mã>/*.json` tại gốc repo (client import trực tiếp, test server đọc từ đĩa để kiểm khoá).
 */
import type {
  AiProfile,
  BattleRules,
  ObjectiveDef,
  PolicyId,
  ScriptDef,
  SkillDef,
  Slot,
  Stats,
  UnitRole,
  UnitTemplate,
} from './battle';
import type { GuildDonationTier, GuildEmblemId, GuildQuestCounter } from './guild';

// ── ID cố định ──────────────────────────────────────────────────────────────────────
export const HERO_IDS = [
  'de_chan', // Đê Chắn — đỡ đòn
  'tia_noi', // Tia Nối — sát thương đơn
  'va_mach', // Vá Mạch — hồi phục
  'canh_vit', // Cánh Vít — đánh cột
  'diem_neo', // Điểm Neo — khiên và che chắn
  'do_song', // Dò Sóng — đánh dấu
  'mu_suong', // Mù Sương — giảm tốc
  'khoan_tang', // Khoan Tầng — xuyên tuyến
] as const;
export type HeroId = (typeof HERO_IDS)[number];

export const STARTER_HERO_IDS: readonly HeroId[] = ['de_chan', 'tia_noi', 'va_mach'];

export const ZONE_IDS = ['ben_day_neo', 'vuon_noi', 'vanh_dai'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

/** 3 khu × 4 màn; màn thứ 4 của mỗi khu là boss. */
export const STAGE_IDS = [
  'z1s1', 'z1s2', 'z1s3', 'z1s4',
  'z2s1', 'z2s2', 'z2s3', 'z2s4',
  'z3s1', 'z3s2', 'z3s3', 'z3s4',
] as const;
export type StageId = (typeof STAGE_IDS)[number];

export const ENEMY_IDS = [
  // Khu 1 — Bến Dây Neo
  'kep_neo', // Kẹp Neo — lính cận chiến
  'tru_chan', // Trụ Chắn — tank có khiên + taunt
  'bo_sac', // Bộ Sạc — đứng sau, hồi cho đồng đội (tag 'charger')
  'sung_dinh', // Súng Đinh — bắn xuyên tuyến
  'cau_truc', // BOSS Cẩu Trục Hàm Sắt
  // Khu 2 — Vườn Nổi
  'day_leo', // Dây Leo Điện — gây Ăn Mòn
  'bau_bao_tu', // Bầu Bào Tử — hồi dần cho đồng đội
  'ong_tho', // Ong Thợ — nhanh, đánh dấu
  'tuong_re', // Tường Rễ — tường chắn, taunt (tag 'wall')
  'mam_non', // Mầm Non — đơn vị bị triệu hồi
  'tim_re', // BOSS Tim Rễ
  // Khu 3 — Vành Đai Phát Điện
  'tu_phong', // Tụ Phóng — đánh hàng
  'may_ham', // Máy Hãm — giảm tốc
  'linh_vanh_dai', // Lính Vành Đai — tinh nhuệ
  'coc_phat_xung', // Cọc Phát Xung — thiết bị dẫn (tag 'emitter')
  'bao_vanh_dai', // BOSS Bão Vành Đai
  // Thiết bị phe ta trong thử thách bảo vệ
  'may_phat', // Máy Phát Dự Phòng (tag 'device', inert)
] as const;
export type EnemyId = (typeof ENEMY_IDS)[number];

// ── Phần thưởng ─────────────────────────────────────────────────────────────────────
export interface Reward {
  /** Vật Liệu — tăng cấp. */
  materials: number;
  /** Thẻ Điều Phối — mở hợp đồng cứu hộ. */
  tokens: number;
  /** Nhân vật được mở kèm (thưởng mốc chiến dịch). */
  unlockHeroes: HeroId[];
}

// ── Nhân vật ────────────────────────────────────────────────────────────────────────
export type UnlockSource =
  | { type: 'starter' }
  | { type: 'stageReward'; stageId: StageId }
  | { type: 'contract'; contractId: string };

export interface HeroDef {
  id: HeroId;
  nameKey: string;
  /** Vai trò ngắn, vd. "Đỡ đòn". */
  titleKey: string;
  loreKey: string;
  role: UnitRole;
  /** Chỉ số ở cấp 1. */
  baseStats: Stats;
  /** Đúng thứ tự: [đòn thường, kỹ năng tốn điện, nội tại] (có thể nhiều hơn 3). */
  skills: SkillDef[];
  tags: string[];
  unlock: UnlockSource;
  recommendedRow: 'front' | 'back';
}

export interface EnemyDef {
  id: EnemyId;
  nameKey: string;
  descKey: string;
  role: UnitRole;
  baseStats: Stats;
  skills: SkillDef[];
  tags: string[];
  script?: ScriptDef | null;
  isBoss?: boolean | null;
  inert?: boolean | null;
  /** Boss: khoá mô tả mẫu đòn và cách khắc chế. */
  patternKey?: string | null;
  counterKey?: string | null;
}

// ── Chiến dịch ──────────────────────────────────────────────────────────────────────
export interface EnemyPlacement {
  enemyId: EnemyId;
  slot: Slot;
  level: number;
}

export interface ZoneDef {
  id: ZoneId;
  /** 1..3 */
  index: number;
  nameKey: string;
  storyIntroKey: string;
  storyOutroKey: string;
  /** Cơ chế mới của khu (ít nhất một). */
  mechanicKeys: string[];
  stageIds: StageId[];
  bossId: EnemyId;
}

export interface BattleHints {
  /** Gợi ý chung về cơ chế của màn (luôn hiện sau trận). */
  mechanicKey: string;
  /** Gợi ý riêng khi thua / hoà. */
  defeatKey: string;
}

export interface StageDef {
  id: StageId;
  zoneId: ZoneId;
  /** 1..4 trong khu. */
  index: number;
  nameKey: string;
  briefingKey: string;
  isBoss: boolean;
  /** Màn hướng dẫn tương tác (chỉ z1s1). */
  tutorial?: boolean | null;
  /** Kiểu đội địch, vd. 'swarm' | 'bulwark' | 'sniper' … (mỗi khu 2–3 kiểu). */
  archetype: string;
  archetypeKey: string;
  /** 1–2 đợt với màn thường; mỗi đợt ≥ 1 địch. */
  waves: EnemyPlacement[][];
  /** ID địch có thể bị triệu hồi trong màn (để dựng summonTemplates), kèm cấp. */
  summons?: { enemyId: EnemyId | null; level: number }[];
  recommendedLevel: number;
  enemyPolicy: PolicyId | null;
  enemyAi: AiProfile;
  firstClearReward: Reward;
  /** Thưởng riêng cho mỗi lần chơi lại sau khi đã qua. */
  replayReward: Reward;
  hints: BattleHints;
}

// ── Hợp đồng cứu hộ ────────────────────────────────────────────────────────────────
export interface ContractDef {
  id: string;
  heroId: HeroId;
  costTokens: number;
  /** Màn phải qua trước khi hợp đồng xuất hiện (null = có ngay). */
  requiresStageId: StageId | null;
  nameKey: string;
  descKey: string;
}

// ── Thử thách ───────────────────────────────────────────────────────────────────────
export interface ChallengeDef {
  id: string;
  /** survival = sống sót N vòng · protect = bảo vệ thiết bị. */
  kind: 'survival' | 'protect';
  nameKey: string;
  descKey: string;
  ruleKey: string;
  requiresStageId: StageId | null;
  waves: EnemyPlacement[][];
  summons?: { enemyId: EnemyId | null; level: number }[];
  objective: ObjectiveDef;
  /** Thử thách bảo vệ: thiết bị phe ta chiếm sẵn một slot. */
  device?: { enemyId: EnemyId | null; slot: Slot; level: number };
  /** Số nhân vật người chơi được đưa vào (không tính thiết bị). */
  maxAllyUnits: number;
  recommendedLevel: number;
  enemyPolicy: PolicyId | null;
  enemyAi: AiProfile;
  firstClearReward: Reward;
  replayReward: Reward;
  hints: BattleHints;
}

// ── Đấu trường 3v3 ─────────────────────────────────────────────────────────────────
export interface ArenaBotDef {
  id: string;
  nameKey: string;
  /** Mô tả lối chơi. */
  styleKey: string;
  /** Điểm xếp hạng cố định của bot trên bảng cục bộ. */
  rating: number;
  /** Đúng 3 nhân vật, không trùng. */
  team: { heroId: HeroId; slot: Slot; level: number }[];
  policy: PolicyId;
  ai: AiProfile;
  firstWinReward: Reward;
  hints: BattleHints;
}

// ── Cân bằng ────────────────────────────────────────────────────────────────────────
export interface BalanceConfig {
  maxLevel: number;
  /** Mỗi cấp trên 1 cộng thêm X% chỉ số gốc (hp/atk/def); spd không đổi. */
  heroGrowthPctPerLevel: number;
  enemyGrowthPctPerLevel: number;
  /** levelUpCost[n] = Vật Liệu để từ cấp n lên n+1 (chỉ số 0 không dùng). */
  levelUpCost: number[];
  startingResources: { materials: number; tokens: number };
  arena: {
    startRating: number;
    winDelta: number;
    lossDelta: number;
    drawDelta: number;
    maxAllyUnits: number;
    /** Thưởng Vật Liệu mỗi trận thắng lặp lại. */
    repeatWinMaterials: number;
  };
  campaign: { maxAllyUnits: number };
  /** Độ dịch (phút) từ UTC tới mốc sang ngày game (120 = 05:00 giờ Việt Nam). */
  dailyResetUtcOffsetMinutes: number;
  /** Trạm Tiếp Tế (client KHÔNG dùng để tính luật — chỉ `derived.supply`). */
  supply: {
    unlockStageId: StageId;
    baseRatePerHour: number;
    ratePerClearedStage: number;
    capHours: number;
    dailyCrateRateHours: number;
    dailyCrateTokens: number;
  };
  /** Ghi đè luật mặc định của engine. */
  rules: Partial<BattleRules>;
}

// ── Bang Hội (docs/DAC-TA-BANG-HOI.md mục 3.6; camelCase) ───────────────────────────
export interface GuildLevelDef { level: number; xpRequired: number; capacity: number }
export interface GuildDonationDef { tier: GuildDonationTier; materials: number; guildXp: number; contribution: number }
export interface GuildQuestDef {
  id: string;
  counter: GuildQuestCounter;
  target: number;
  contribution: number;
  guildXp: number;
  nameKey: string;
  descKey: string;
}
export interface GuildRaidRewardDef { baseContribution: number; damagePerContribution: number; maxContribution: number; guildXp: number }
export interface GuildBossDef {
  id: string;
  tier: number;
  /** `guildBoss.<id>.name` */
  nameKey: string;
  /** `guildBoss.<id>.desc` */
  descKey: string;
  enemyId: EnemyId;
  level: number;
  bossSlot: Slot;
  hpPerMember: number;
  /** Trần máu của boss TRONG TRẬN mô phỏng một lượt: `min(máu chung còn lại, battleHpCap)`; sát thương một lượt không bao giờ vượt số này. */
  battleHpCap: number;
  minMemberFactor: number;
  maxMemberFactor: number;
  escorts: EnemyPlacement[];
  summons: { enemyId: EnemyId; level: number }[];
  enemyPolicy: PolicyId | null;
  enemyAi: AiProfile;
  killReward: Reward;
  killContribution: number;
}
export interface GuildShopOfferDef {
  id: string;
  nameKey: string;
  costContribution: number;
  reward: Reward;
  weeklyLimit: number;
  requiredLevel: number;
}
export interface GuildConfig {
  /** Màn phải qua để lập/gia nhập bang (`z1s4`). */
  unlockStageId: StageId;
  createCostMaterials: number;
  nameMinLength: number;
  nameMaxLength: number;
  mottoMaxLength: number;
  noticeMaxLength: number;
  noticeMaxLines: number;
  maxOfficers: number;
  leaveCooldownHours: number;
  kickCooldownHours: number;
  donationsPerDay: number;
  raidsPerDay: number;
  claimableExpiryDays: number;
  /** Tối đa bao nhiêu thưởng hạ boss CÓ tài nguyên được tạo cho một người trong TUẦN GAME của họ (chặn "nhảy bang"). */
  maxKillRewardsPerWeek: number;
  emblems: GuildEmblemId[];
  levels: GuildLevelDef[];
  donations: GuildDonationDef[];
  quests: GuildQuestDef[];
  raidReward: GuildRaidRewardDef;
  /** Thứ tự = chu kỳ; sau phần tử cuối lặp lại phần tử cuối. */
  bosses: GuildBossDef[];
  shop: GuildShopOfferDef[];
}

/**
 * API mà thư viện C# `TramCongHuong.Content` PHẢI có (lớp tĩnh `GameContent`, tên PascalCase tương ứng):
 *  HEROES: HeroDef[]; HERO_BY_ID: Record<HeroId, HeroDef>
 *  ENEMIES: EnemyDef[]; ENEMY_BY_ID: Record<EnemyId, EnemyDef>
 *  ZONES: ZoneDef[]; ZONE_BY_ID: Record<ZoneId, ZoneDef>
 *  STAGES: StageDef[] (đúng thứ tự chiến dịch); STAGE_BY_ID: Record<StageId, StageDef>
 *  CONTRACTS: ContractDef[]; CHALLENGES: ChallengeDef[]; ARENA_BOTS: ArenaBotDef[]
 *  BALANCE: BalanceConfig
 *  statsAtLevel(base: Stats, level: number, growthPct: number): Stats
 *  buildHeroTemplate(heroId: HeroId, level: number): UnitTemplate
 *  buildEnemyTemplate(enemyId: EnemyId, level: number): UnitTemplate
 *  validateContent(): string[]   // ID trùng, tham chiếu hỏng, màn không có địch, khoá i18n thiếu…
 */
export type DataApiDoc = UnitTemplate;
