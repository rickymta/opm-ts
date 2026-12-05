/**
 * HỢP ĐỒNG GIAO TIẾP CLIENT ↔ SERVER.
 *
 * Nguyên tắc: client GỬI thông tin lên bằng HTTP request; server TRẢ thông tin trạng thái về qua
 * WebSocket SignalR. Server (.NET 10) nắm toàn quyền: luật trận, AI, phần thưởng, hồ sơ.
 *
 *  - HTTP: JSON camelCase, enum là chuỗi camelCase. Trừ `/api/auth/*` và `GET /api/content`, mọi
 *    request cần header `Authorization: Bearer <jwt>`.
 *  - Mọi LỆNH (đổi trạng thái) trả `202 Accepted` + `CommandAccepted` khi được nhận và đã xử lý
 *    xong; KẾT QUẢ (hồ sơ mới, diễn biến trận) được đẩy qua SignalR tới mọi kết nối của người
 *    chơi đó. Lệnh bị từ chối trả 4xx + `ApiError` (không có gì được đẩy).
 *  - Ngoại lệ có chủ đích, trả dữ liệu ngay trong HTTP response: đăng ký/đăng nhập (phải có token
 *    mới mở được SignalR) và `GET /api/content` (dữ liệu tĩnh, cache được bằng ETag).
 *  - SignalR hub: `/hubs/game`, token gửi qua `accessTokenFactory` (query `access_token`).
 *    Ngay sau khi kết nối (và sau mỗi lần kết nối lại) client gọi `POST /api/session/sync` để
 *    server đẩy lại `profileUpdated` và, nếu đang có trận dở, `battleUpdated` (events rỗng).
 *  - Khi phát triển, Vite proxy `/api` và `/hubs` tới server (http://localhost:5080).
 */
import type {
  ActionPreview,
  BattleEvent,
  BattleResult,
  BattleRules,
  Intent,
  LockReason,
  ObjectiveDef,
  PolicyId,
  Side,
  SkillDef,
  Slot,
  Stats,
  StatusInstance,
  TargetOption,
  UnitRole,
  UpcomingTurn,
} from './battle';
import type {
  ArenaBotDef,
  BalanceConfig,
  ChallengeDef,
  ContractDef,
  EnemyDef,
  EnemyId,
  GuildConfig,
  HeroDef,
  HeroId,
  StageDef,
  StageId,
  ZoneDef,
  ZoneId,
} from './content';
import type {
  BattleMode,
  BattleReport,
  FactionId,
  FormationErrorCode,
  FormationSlots,
  Profile,
  Settings,
} from './profile';
import type { GuildView } from './guild';

// ── Lỗi ─────────────────────────────────────────────────────────────────────────────
export type ApiErrorCode =
  // 400
  | 'validation' // body sai định dạng; `detail` nói trường nào
  | 'usernameInvalid' // 3–20 ký tự [A-Za-z0-9_]
  | 'passwordTooShort' // tối thiểu 8 ký tự
  | 'formationInvalid' // `formationCodes` liệt kê FormationErrorCode
  | 'notEnoughMaterials'
  | 'notEnoughTokens'
  | 'maxLevel'
  | 'notOwned'
  | 'confirmRequired' // đặt lại hồ sơ thiếu `confirm: true`
  // 401
  | 'unauthorized'
  | 'invalidCredentials'
  // 403
  | 'locked' // màn/thử thách/hợp đồng/đấu trường chưa mở
  // 404
  | 'notFound'
  // 409
  | 'usernameTaken'
  | 'alreadySigned'
  | 'factionAlreadyChosen' // đã lưu một phe khác; chỉ đổi được bằng đặt lại hồ sơ
  | 'battleInProgress' // đang có trận dở: phải đánh tiếp hoặc bỏ cuộc trước
  | 'battleOver'
  | 'staleSeq' // `expectedSeq` không khớp: hành động đến trễ/trùng, client bỏ qua
  | 'actionRejected' // engine từ chối; `lockReason` nói vì sao
  | 'supplyEmpty' // Trạm Tiếp Tế: kho chưa có gì để nhận
  | 'supplyDailyClaimed' // Trạm Tiếp Tế: đã mở rương của ngày game hiện tại
  // Bang Hội (docs/DAC-TA-BANG-HOI.md 4.6)
  | 'guildNameInvalid' // 400, detail: length|chars|reserved|blocked
  | 'guildTextInvalid' // 400, detail: motto:length|motto:blocked|notice:length|notice:lines|notice:blocked
  | 'notEnoughContribution' // 400
  | 'guildForbidden' // 403, detail = tên hành động (notice|open|settings|kick|promote|demote|transfer|disband)
  | 'guildShopLocked' // 403, detail = offerId
  | 'guildNameTaken' // 409
  | 'guildAlreadyMember' // 409
  | 'guildNotMember' // 409
  | 'guildFull' // 409
  | 'guildClosed' // 409
  | 'guildJoinCooldown' // 409, detail = mốc ISO UTC hết hạn
  | 'guildLeaderMustTransfer' // 409, detail: transfer|disband|members
  | 'guildOfficerLimit' // 409
  | 'guildDonationLimit' // 409
  | 'guildQuestIncomplete' // 409, detail = questId
  | 'guildQuestClaimed' // 409, detail = questId
  | 'guildRaidLimit' // 409
  | 'guildBossChanged' // 409
  | 'guildShopLimit' // 409, detail = offerId
  | 'guildClaimGone' // 409
  // 429
  | 'rateLimited'
  // 500
  | 'saveFailed' // lỗi lưu phía server — client thông báo và cho thử lại
  | 'internal';

export interface ApiError {
  code: ApiErrorCode;
  detail?: string | null;
  formationCodes?: FormationErrorCode[] | null;
  lockReason?: LockReason | null;
}

export interface CommandAccepted {
  ok: true;
}

// ── Tài khoản ───────────────────────────────────────────────────────────────────────
export interface AuthRequest {
  username: string;
  password: string;
}

export interface UserInfo {
  id: string;
  username: string;
}

export interface AuthResponse {
  token: string;
  /** ISO 8601. */
  expiresAt: string;
  user: UserInfo;
}

// ── Nội dung tĩnh ───────────────────────────────────────────────────────────────────
export interface ContentCatalog {
  /** Băm nội dung; đổi khi dữ liệu đổi (cũng là ETag). */
  version: string;
  heroes: HeroDef[];
  enemies: EnemyDef[];
  zones: ZoneDef[];
  /** Đúng thứ tự chiến dịch. */
  stages: StageDef[];
  contracts: ContractDef[];
  challenges: ChallengeDef[];
  arenaBots: ArenaBotDef[];
  balance: BalanceConfig;
  /** Luật engine đang áp dụng (mặc định đã trộn `balance.rules`). */
  rules: BattleRules;
  /** Mọi kỹ năng (nhân vật + địch) theo id. */
  skills: Record<string, SkillDef>;
  /** Chỉ số nhân vật theo cấp: heroStats[heroId][level] (chỉ số 0 không dùng, tới maxLevel). */
  heroStats: Record<HeroId, Stats[]>;
  /** Bang Hội: cấp, quỹ, nhiệm vụ, boss, cửa hàng. */
  guild: GuildConfig;
}

// ── Hồ sơ ───────────────────────────────────────────────────────────────────────────
export interface LadderEntry {
  /** bot id hoặc 'player'. */
  id: string;
  /** Khoá i18n tên bot; null với người chơi (dùng username). */
  nameKey: string | null;
  isPlayer: boolean;
  rating: number;
  /** 1 = cao nhất. Hoà điểm thì bot đứng trên. */
  rank: number;
  wins: number;
  losses: number;
}

export interface LevelUpInfo {
  /** Vật Liệu cần để lên cấp kế; null khi đã tối đa. */
  cost: number | null;
  ok: boolean;
  reason: 'maxLevel' | 'notEnoughMaterials' | null;
}

/** Trạm Tiếp Tế: phần suy ra tại `ProfileView.serverNow` (docs/DAC-TA-TRAM-TIEP-TE.md mục 3.6). */
export interface SupplyDerived {
  unlocked: boolean;
  /** Màn phải qua để mở trạm (dùng để VIẾT lý do khoá). */
  requiredStageId: StageId;
  ratePerHour: number;
  capAmount: number;
  capHours: number;
  /** Lượng trong kho tại `ProfileView.serverNow`. */
  storedAmount: number;
  /** Mốc tích luỹ (để hiển thị đồng hồ chạy giữa hai lần đẩy); null = kho đầy sẵn / chưa mở. */
  accrualStartAt: string | null;
  /** Lúc kho đầy (ISO UTC); null khi chưa mở, đầy sẵn hoặc đã đầy. */
  fullAt: string | null;
  isFull: boolean;
  dailyAvailable: boolean;
  /** Lúc rương mới xuất hiện (05:00 giờ Việt Nam kế tiếp); null khi chưa mở. */
  nextDailyAt: string | null;
  dailyCrate: { materials: number; tokens: number };
}

/** Phần server suy ra từ hồ sơ + nội dung, để client không tự tính luật mở khoá. */
export interface ProfileDerived {
  unlockedZoneIds: ZoneId[];
  unlockedStageIds: StageId[];
  /** Màn chưa qua đầu tiên đã mở; null khi đã hoàn thành chiến dịch. */
  nextStageId: StageId | null;
  campaignComplete: boolean;
  campaignProgress: { cleared: number; total: number };
  /** Hợp đồng đã đủ điều kiện xuất hiện và chưa ký. */
  availableContractIds: string[];
  unlockedChallengeIds: string[];
  arenaUnlocked: boolean;
  ladder: LadderEntry[];
  /** Theo heroId đã sở hữu. */
  levelUp: Partial<Record<HeroId, LevelUpInfo>>;
  teamPower: { campaign: number; arena: number };
  supply: SupplyDerived;
}

export interface ProfileView {
  user: UserInfo;
  profile: Profile;
  derived: ProfileDerived;
  /** Trận đang dở (để vào lại sau khi tải lại trang); null nếu không có. */
  activeBattleId: string | null;
  /** Giờ server lúc dựng view (ISO-8601 UTC `yyyy-MM-ddTHH:mm:ss.sssZ`); client dùng để tính độ lệch đồng hồ. */
  serverNow: string;
}

// ── Trận đấu ────────────────────────────────────────────────────────────────────────
export interface UnitView {
  uid: string;
  /** hero id hoặc enemy id — tra `ContentCatalog` để lấy tên, kỹ năng, chân dung. */
  defId: HeroId | EnemyId;
  nameKey: string;
  side: Side;
  slot: Slot;
  role: UnitRole;
  level: number;
  isBoss: boolean;
  inert: boolean;
  summoned: boolean;
  tags: string[];
  alive: boolean;
  maxHp: number;
  hp: number;
  shield: number;
  /** Chỉ số HIỆU DỤNG (đã tính trạng thái). */
  atk: number;
  def: number;
  spd: number;
  statuses: StatusInstance[];
  /** Đang được tuyến trước che (không bị đòn single thường nhắm tới). */
  covered: boolean;
  /** Id kỹ năng theo thứ tự hiển thị (tra `ContentCatalog.skills`). */
  skillIds: string[];
  /** skillId → số vòng còn phải chờ (0 = sẵn sàng). */
  cooldowns: Record<string, number>;
  /** Ý định đã công bố của boss/đơn vị có kịch bản. */
  intent: Intent | null;
}

export interface TargetOptionView extends TargetOption {
  /** Dự đoán của ENGINE cho lựa chọn này (UI chỉ hiển thị, không tự tính). */
  preview: ActionPreview;
}

export interface SkillOptionView {
  skillId: string;
  usable: boolean;
  /** Lý do khoá (null khi dùng được) — UI hiển thị bằng chữ. */
  lockReason: LockReason | null;
  cooldownRemaining: number;
  energyShort: number;
  targets: TargetOptionView[];
}

export interface BattleView {
  round: number;
  maxRounds: number;
  wave: number;
  totalWaves: number;
  /** Mọi đơn vị đang trên sân, kể cả đã bị loại của đợt hiện tại. */
  units: UnitView[];
  /** Thứ tự lượt của vòng hiện tại. */
  order: string[];
  orderIndex: number;
  /** Đơn vị đang chờ quyết định; null khi trận kết thúc. Luôn thuộc phe `ally` khi trận còn tiếp. */
  activeUid: string | null;
  /** Các lượt sắp tới (đủ ~8 lượt, gồm dự đoán vòng sau). */
  upcoming: UpcomingTurn[];
  energy: Record<Side, number>;
  energyCap: number;
  policies: Record<Side, PolicyId | null>;
  fortifyUsed: Record<Side, boolean>;
  objective: ObjectiveDef;
  phase: 'awaitAction' | 'ended';
  result: BattleResult | null;
  /** Lựa chọn kỹ năng của đơn vị đang tới lượt (rỗng khi trận đã kết thúc). */
  options: SkillOptionView[];
}

/** Đẩy qua SignalR `battleUpdated`. */
export interface BattleUpdate {
  battleId: string;
  mode: BattleMode;
  contentId: string;
  runId: string;
  /** Số thứ tự trạng thái TRƯỚC các sự kiện này (client bỏ qua bản cập nhật có seq ≤ seq đã áp). */
  baseSeq: number;
  /** Số thứ tự trạng thái SAU; gửi lại trong `expectedSeq` của hành động kế tiếp. */
  seq: number;
  /**
   * Diễn biến kể từ `baseSeq`: hành động của người chơi + mọi lượt địch tới khi đến lượt phe ta
   * hoặc trận kết thúc. Rỗng khi đây là bản đồng bộ lại (sync/reconnect) — khi đó dựng thẳng `view`.
   */
  events: BattleEvent[];
  /** Trạng thái sau khi áp hết `events`. */
  view: BattleView;
}

/** Đẩy qua SignalR `battleEnded`, ngay sau `battleUpdated` cuối và trước `profileUpdated`. */
export interface BattleEnded {
  battleId: string;
  report: BattleReport;
}

// ── HTTP: body của từng lệnh ────────────────────────────────────────────────────────
export interface StartBattleRequest {
  mode: BattleMode;
  /** stageId / challengeId / botId */
  contentId: string;
  slots: FormationSlots;
  policy: PolicyId;
}

export interface BattleActionRequest {
  /** `seq` của bản `battleUpdated` mới nhất client đã nhận. */
  expectedSeq: number;
  /** true = để AI của server chọn cho đơn vị phe ta đang tới lượt (chế độ Auto). */
  auto?: boolean | null;
  /** Bắt buộc khi không auto. */
  skillId?: string | null;
  targetSlot?: Slot | null;
}

export interface SetFormationRequest {
  slots: FormationSlots;
}

export interface SetPolicyRequest {
  policy: PolicyId;
}

export interface ChooseFactionRequest {
  faction: FactionId;
}

export interface ResetProfileRequest {
  confirm: boolean;
}

export type SettingsPatch = Partial<Settings>;

/**
 * BẢNG ENDPOINT
 *
 *  Tài khoản (trả dữ liệu trong response)
 *   POST /api/auth/register   AuthRequest → 200 AuthResponse | 400 usernameInvalid|passwordTooShort | 409 usernameTaken | 429
 *   POST /api/auth/login      AuthRequest → 200 AuthResponse | 401 invalidCredentials | 429
 *
 *  Nội dung (công khai)
 *   GET  /api/content         → 200 ContentCatalog (ETag, If-None-Match → 304)
 *
 *  Phiên
 *   POST /api/session/sync    → 202; đẩy profileUpdated (+ battleUpdated nếu có trận dở)
 *
 *  Hồ sơ (mỗi lệnh thành công đẩy profileUpdated)
 *   POST  /api/roster/{heroId}/level-up        → 202 | 400 notOwned|maxLevel|notEnoughMaterials
 *   PUT   /api/formations/{campaign|arena}     SetFormationRequest → 202 | 400 formationInvalid
 *   PUT   /api/policies/{campaign|arena}       SetPolicyRequest → 202
 *   POST  /api/contracts/{contractId}/sign     → 202 | 403 locked | 409 alreadySigned | 400 notEnoughTokens
 *   PATCH /api/settings                        SettingsPatch → 202
 *   POST  /api/onboarding/common-seen          → 202   (common → faction; xem `OnboardingStep` trong profile.ts)
 *   POST  /api/onboarding/faction              ChooseFactionRequest → 202 | 400 validation | 409 factionAlreadyChosen
 *                                              (lưu phe, onboarding → mentor; gửi lại đúng phe đã lưu vẫn 202)
 *   POST  /api/onboarding/mentor-seen          → 202   (mentor → done)
 *   POST  /api/tutorial/reward-seen            → 202   (reward → recruit)
 *   POST  /api/tutorial/skip                   → 202   (→ done)
 *   POST  /api/profile/ending-seen             → 202
 *   POST  /api/profile/reset                   ResetProfileRequest → 202 | 400 confirmRequired
 *                                              (bỏ trận dở, tạo hồ sơ mới; giữ settings âm thanh/chuyển động)
 *
 *  Trạm Tiếp Tế (đẩy profileUpdated; không tham số)
 *   POST /api/supply/collect                   → 202 | 403 locked | 409 supplyEmpty
 *   POST /api/supply/daily                     → 202 | 403 locked | 409 supplyDailyClaimed
 *
 *  Bang Hội (docs/DAC-TA-BANG-HOI.md 4.1; lệnh đẩy `guildUpdated` cho người gọi + thành viên liên quan)
 *   GET   /api/guilds?q=&page=&onlyOpen=       → 200 GuildDirectoryPage | 400 validation
 *   GET   /api/guilds/{guildId}                → 200 GuildPublicView | 404
 *   GET   /api/guild/log?beforeId=             → 200 GuildLogPage | 409 guildNotMember
 *   POST  /api/guild/sync                      → 202
 *   POST  /api/guilds                          CreateGuildRequest → 202 | 400 guildNameInvalid|guildTextInvalid|notEnoughMaterials | 403 locked | 409 guildNameTaken|guildAlreadyMember|guildJoinCooldown
 *   POST  /api/guilds/{guildId}/join           → 202 | 403 locked | 404 | 409 guildAlreadyMember|guildJoinCooldown|guildClosed|guildFull
 *   POST  /api/guild/leave                     → 202 | 409 guildNotMember|guildLeaderMustTransfer
 *   POST  /api/guild/disband                   DisbandGuildRequest → 202 | 400 confirmRequired | 403 guildForbidden | 409 guildNotMember|guildLeaderMustTransfer
 *   PATCH /api/guild/settings                  GuildSettingsPatch → 202 | 400 validation|guildTextInvalid | 403 guildForbidden | 409 guildNotMember
 *   POST  /api/guild/members/{userId}/promote|demote|kick|transfer → 202 | 400 validation(self) | 403 guildForbidden | 404 | 409 guildNotMember|guildOfficerLimit
 *   POST  /api/guild/donate                    DonateRequest → 202 | 400 notEnoughMaterials | 409 guildNotMember|guildDonationLimit
 *   POST  /api/guild/quests/{questId}/claim    → 202 | 404 | 409 guildNotMember|guildQuestIncomplete|guildQuestClaimed
 *   POST  /api/guild/boss/raid                 RaidRequest → 202 | 400 validation|formationInvalid | 409 guildNotMember|guildRaidLimit|guildBossChanged
 *   POST  /api/guild/shop/{offerId}/buy        → 202 | 400 notEnoughContribution | 403 guildShopLocked | 404 | 409 guildNotMember|guildShopLimit
 *   POST  /api/guild/claimables/{id}/claim     → 202 | 404 | 409 guildClaimGone
 *
 *  Trận đấu
 *   POST /api/battles                          StartBattleRequest → 202 | 400 formationInvalid | 403 locked | 409 battleInProgress
 *                                              đẩy battleUpdated (baseSeq 0, events mở trận) + profileUpdated (đội hình đã lưu)
 *   POST /api/battles/{battleId}/actions       BattleActionRequest → 202 | 404 | 409 staleSeq|battleOver|actionRejected
 *                                              đẩy battleUpdated; nếu trận kết thúc: battleEnded rồi profileUpdated
 *   POST /api/battles/{battleId}/forfeit       → 202 | 404 | 409 battleOver
 *                                              tính thua (không thưởng); đẩy battleEnded + profileUpdated
 */
export const HUB_PATH = '/hubs/game';

/** Tên thông điệp server → client trên hub. */
export const HUB_EVENTS = {
  profileUpdated: 'profileUpdated',
  battleUpdated: 'battleUpdated',
  battleEnded: 'battleEnded',
  guildUpdated: 'guildUpdated',
} as const;

export interface HubServerToClient {
  profileUpdated(view: ProfileView): void;
  battleUpdated(update: BattleUpdate): void;
  battleEnded(ended: BattleEnded): void;
  guildUpdated(view: GuildView): void;
}
