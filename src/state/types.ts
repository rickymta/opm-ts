/**
 * KIỂU CỦA TẦNG TRẠNG THÁI PHÍA CLIENT — hợp đồng giữa các store (`src/state/*`) và UI.
 * Store là TS thuần (không phụ thuộc React); UI đọc qua hook trong `hooks.tsx`.
 * Client KHÔNG suy luận luật: mở khoá/chi phí/xếp hạng lấy từ `ProfileView.derived`;
 * lựa chọn kỹ năng, lý do khoá, đích hợp lệ, dự đoán lấy từ `BattleView.options`.
 */
import type { ServerClock } from './serverClock';
import type { GuildStore } from './guildStore';
import type {
  ApiError,
  BattleView,
  ContentCatalog,
  ProfileView,
  SettingsPatch,
  StartBattleRequest,
  UserInfo,
} from '../contracts/api';
import type {
  BattleEvent,
  BattleResult,
  Intent,
  LockReason,
  ObjectiveDef,
  PolicyId,
  Side,
  SkillDef,
  Slot,
  Stats,
  StatusInstance,
  UnitRole,
} from '../contracts/battle';
import type {
  ArenaBotDef,
  ChallengeDef,
  ContractDef,
  EnemyDef,
  HeroDef,
  HeroId,
  StageDef,
  ZoneDef,
} from '../contracts/content';
import type { BattleMode, BattleReport, FactionId, FormationSlots, Settings } from '../contracts/profile';
import type { CreateGuildRequest, GuildDonationTier, GuildSettingsPatch } from '../contracts/guild';
import type { ClientErrorCode, ConnectionState, FormationKind, GameTransport } from '../api/transport';

// ── Store cơ sở ─────────────────────────────────────────────────────────────────────
export interface Store<T> {
  /** Ảnh chụp hiện tại; tham chiếu chỉ đổi khi trạng thái đổi (dùng được với useSyncExternalStore). */
  get(): T;
  subscribe(listener: () => void): () => void;
}

// ── Tài khoản ───────────────────────────────────────────────────────────────────────
export interface AuthState {
  status: 'anonymous' | 'authenticating' | 'authenticated';
  user: UserInfo | null;
  /** Lỗi của lần đăng nhập/đăng ký gần nhất (hiển thị trong form theo mã). */
  error: ClientErrorCode | null;
  /** 'sessionExpired' khi bị đẩy về đăng nhập do 401 / token hết hạn. */
  notice: 'sessionExpired' | null;
}

export interface AuthStore extends Store<AuthState> {
  /** Đọc token đã lưu (localStorage `tch.auth`); còn hạn → authenticated + mở hub. */
  restore(): void;
  login(username: string, password: string): Promise<boolean>;
  register(username: string, password: string): Promise<boolean>;
  logout(): void;
  clearError(): void;
}

// ── Nội dung ────────────────────────────────────────────────────────────────────────
export interface ContentIndex {
  catalog: ContentCatalog;
  heroes: Record<string, HeroDef>;
  enemies: Record<string, EnemyDef>;
  zones: Record<string, ZoneDef>;
  stages: Record<string, StageDef>;
  contracts: Record<string, ContractDef>;
  challenges: Record<string, ChallengeDef>;
  bots: Record<string, ArenaBotDef>;
  /** Kỹ năng theo id (nhân vật + địch). */
  skill(skillId: string): SkillDef | undefined;
  /** Nhân vật hoặc địch theo `defId` của đơn vị trong trận. */
  unitDef(defId: string): HeroDef | EnemyDef | undefined;
  /** Chỉ số nhân vật ở cấp cho trước (từ `catalog.heroStats`; undefined nếu ngoài bảng). */
  heroStats(heroId: string, level: number): Stats | undefined;
}

export interface ContentState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  index: ContentIndex | null;
  error: ClientErrorCode | null;
}

export interface ContentStore extends Store<ContentState> {
  /** `GET /api/content`; gọi lại được để thử lại khi lỗi. */
  load(): Promise<void>;
}

// ── Hồ sơ ───────────────────────────────────────────────────────────────────────────
export interface ProfileState {
  /** null cho tới khi nhận `profileUpdated` đầu tiên sau khi đăng nhập. */
  view: ProfileView | null;
}

export type ProfileStore = Store<ProfileState>;

// ── Tuỳ chọn (bản sao cục bộ của `Profile.settings`, áp dụng tức thì) ───────────────
export interface PrefsState {
  settings: Settings;
  /** Đã phân giải 'system' theo `prefers-reduced-motion`. */
  motionReduced: boolean;
}

export interface PrefsStore extends Store<PrefsState> {
  /**
   * Đổi tức thì ở client rồi gửi `PATCH /api/settings`. Trong lúc còn PATCH đang bay, bản
   * `profileUpdated` KHÔNG ghi đè giá trị cục bộ (tránh nháy khi bật/tắt nhanh).
   */
  set(patch: SettingsPatch): void;
}

// ── Kết nối ─────────────────────────────────────────────────────────────────────────
export interface ConnectionView {
  state: ConnectionState;
  /** Đã từng kết nối thành công trong phiên này (để phân biệt "đang kết nối" với "mất kết nối"). */
  everConnected: boolean;
}

export type ConnectionStore = Store<ConnectionView>;

// ── Thông báo ───────────────────────────────────────────────────────────────────────
export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  /** Chuỗi ĐÃ dịch. */
  message: string;
  action?: { label: string; run: () => void };
  /** Không tự tắt (mặc định lỗi có nút hành động là sticky). */
  sticky?: boolean;
}

export interface ToastStore extends Store<{ toasts: Toast[] }> {
  push(toast: Omit<Toast, 'id'>): number;
  dismiss(id: number): void;
  clear(): void;
}

// ── Lệnh hồ sơ ──────────────────────────────────────────────────────────────────────
export type CommandResult =
  | { ok: true }
  | { ok: false; code: ClientErrorCode; error: ApiError | null };

export type CommandName =
  | 'sync'
  | 'levelUp'
  | 'setFormation'
  | 'setPolicy'
  | 'signContract'
  | 'tutorialRewardSeen'
  | 'tutorialSkip'
  | 'endingSeen'
  | 'onboardingCommonSeen'
  | 'chooseFaction'
  | 'onboardingMentorSeen'
  | 'resetProfile'
  | 'collectSupply'
  | 'claimSupplyDaily'
  | 'startBattle'
  // Bang Hội (docs/DAC-TA-BANG-HOI.md 5.2)
  | 'guildSync'
  | 'createGuild'
  | 'joinGuild'
  | 'leaveGuild'
  | 'disbandGuild'
  | 'updateGuildSettings'
  | 'promoteMember'
  | 'demoteMember'
  | 'kickMember'
  | 'transferLeadership'
  | 'donateGuild'
  | 'claimGuildQuest'
  | 'raidGuildBoss'
  | 'buyGuildOffer'
  | 'claimGuildReward';

/**
 * Bọc các lệnh của transport: KHÔNG ném lỗi, luôn trả `CommandResult`.
 *  - Lỗi thử lại được (`network` / `saveFailed` / `internal`) → tự đẩy toast lỗi kèm nút
 *    "Thử lại" gửi lại ĐÚNG lệnh đó.
 *  - 401 → transport báo `onUnauthorized` → authStore đưa về đăng nhập.
 *  - Lỗi nghiệp vụ khác: trả về cho màn hình tự hiển thị (không toast).
 */
export interface GameCommands {
  /** Số lệnh đang bay theo tên (để khoá nút). */
  pending: Store<Partial<Record<CommandName, number>>>;
  sync(): Promise<CommandResult>;
  levelUp(heroId: HeroId): Promise<CommandResult>;
  setFormation(kind: FormationKind, slots: FormationSlots): Promise<CommandResult>;
  setPolicy(kind: FormationKind, policy: PolicyId): Promise<CommandResult>;
  signContract(contractId: string): Promise<CommandResult>;
  tutorialRewardSeen(): Promise<CommandResult>;
  tutorialSkip(): Promise<CommandResult>;
  endingSeen(): Promise<CommandResult>;
  onboardingCommonSeen(): Promise<CommandResult>;
  /** Lỗi KHÔNG có toast: màn chọn phe tự hiện lỗi tại chỗ và tự gọi lại. */
  chooseFaction(faction: FactionId): Promise<CommandResult>;
  onboardingMentorSeen(): Promise<CommandResult>;
  resetProfile(): Promise<CommandResult>;
  /** Trạm Tiếp Tế: nhận Đồng Vàng trong kho. */
  collectSupply(): Promise<CommandResult>;
  /** Trạm Tiếp Tế: mở rương hằng ngày. */
  claimSupplyDaily(): Promise<CommandResult>;
  startBattle(req: StartBattleRequest): Promise<CommandResult>;

  // ── Bang Hội ──
  /** Đồng bộ bang (đẩy `guildUpdated`). */
  guildSync(): Promise<CommandResult>;
  createGuild(req: CreateGuildRequest): Promise<CommandResult>;
  joinGuild(guildId: string): Promise<CommandResult>;
  leaveGuild(): Promise<CommandResult>;
  disbandGuild(): Promise<CommandResult>;
  updateGuildSettings(patch: GuildSettingsPatch): Promise<CommandResult>;
  promoteMember(userId: string): Promise<CommandResult>;
  demoteMember(userId: string): Promise<CommandResult>;
  kickMember(userId: string): Promise<CommandResult>;
  transferLeadership(userId: string): Promise<CommandResult>;
  donateGuild(tier: GuildDonationTier): Promise<CommandResult>;
  claimGuildQuest(questId: string): Promise<CommandResult>;
  /** `requestId` do controller sinh và GIỮ NGUYÊN khi gửi lại (server chống tạo lượt thứ hai). */
  raidGuildBoss(requestId: string): Promise<CommandResult>;
  buyGuildOffer(offerId: string): Promise<CommandResult>;
  claimGuildReward(claimableId: string): Promise<CommandResult>;
}

// ── Trận đấu ────────────────────────────────────────────────────────────────────────
/** Đơn vị như đang VẼ trên sân (cập nhật dần theo từng sự kiện khi phát hoạt ảnh). */
export interface SceneUnit {
  uid: string;
  defId: string;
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
  statuses: StatusInstance[];
  /** Lấy từ `BattleView` (server tính). Khi đang phát: giữ giá trị cũ; đơn vị mới lấy từ view đích. */
  covered: boolean;
  intent: Intent | null;
}

export interface BattleScene {
  round: number;
  maxRounds: number;
  wave: number;
  totalWaves: number;
  units: SceneUnit[];
  /** Đơn vị đang tới lượt theo diễn biến đang phát (khi rảnh = `view.activeUid`). */
  activeUid: string | null;
  energy: Record<Side, number>;
  energyCap: number;
  policies: Record<Side, PolicyId | null>;
  fortifyUsed: Record<Side, boolean>;
  objective: ObjectiveDef;
  result: BattleResult | null;
}

/**
 * Một nhịp phát hoạt ảnh: một sự kiện, hoặc một NHÓM sự kiện liên tiếp cùng loại của cùng một
 * đòn (vd. các `damage` của một kỹ năng đánh cột) để hiện đồng thời.
 */
export interface PlaybackStep {
  /** Tăng dần, duy nhất trong phiên — dùng làm `key` để khởi động lại hoạt ảnh. */
  id: number;
  kind: BattleEvent['type'];
  events: BattleEvent[];
  /** Thời lượng (ms) đã tính theo tốc độ trận. */
  duration: number;
}

export type LogEvent = BattleEvent | { type: 'resync' };

export interface LogEntry {
  id: number;
  round: number;
  event: LogEvent;
}

export interface UnitDirectoryEntry {
  defId: string;
  nameKey: string;
  side: Side;
}

export interface BattleState {
  battleId: string | null;
  mode: BattleMode | null;
  contentId: string | null;
  runId: string | null;
  /** `seq` của bản cập nhật mới nhất đã nhận — gửi lại trong `expectedSeq`. */
  seq: number;
  /** `BattleView` đã chốt gần nhất (sau khi phát xong). Khi đang phát, đây là view CŨ. */
  view: BattleView | null;
  /** Thứ cần vẽ ngay lúc này. */
  scene: BattleScene | null;
  /** Nhịp đang phát; null khi rảnh. */
  step: PlaybackStep | null;
  /** Còn sự kiện/bản cập nhật chưa phát xong. */
  playing: boolean;
  /** Đã gửi hành động, đang chờ bản cập nhật của server. */
  inFlight: boolean;
  /**
   * Khoá nhập: `report !== null || playing || inFlight || !view || view.phase !== 'awaitAction' || !view.activeUid`.
   * `report !== null` (đã có `battleEnded`, vd. sau forfeit) luôn khoá và Auto không tự gửi.
   */
  locked: boolean;
  /** Tên mọi đơn vị từng xuất hiện trong trận (kể cả đợt trước) — cho log. */
  directory: Record<string, UnitDirectoryEntry>;
  log: LogEntry[];
  /** Hành động vừa bị server từ chối (`actionRejected`…) — UI hiện lý do rồi `clearRejection()`. */
  rejection: { code: ClientErrorCode; lockReason: LockReason | null } | null;
  /** Từ `battleEnded`. */
  report: BattleReport | null;
  /** `report !== null && !playing` → UI chuyển sang màn kết quả. */
  finished: boolean;
}

export interface BattleStore extends Store<BattleState> {
  /** Gửi hành động thủ công. Trả false nếu đang khoá (không gửi gì) hoặc server từ chối. */
  act(skillId: string, targetSlot: Slot | null): Promise<boolean>;
  /** Gửi `{ auto: true }` cho lượt hiện tại. */
  actAuto(): Promise<boolean>;
  forfeit(): Promise<CommandResult>;
  /**
   * Màn trận đấu gắn/tháo. Tháo là LAZY: chỉ ghi nhận, việc tháo thật chạy sau `scheduler.wait(0)`
   * và bị huỷ nếu `setAttached(true)` tới trước (StrictMode). Khi tháo thật: bản cập nhật được áp
   * NGAY (không hoạt ảnh) và Auto không tự gửi. `autoAllowed: false` (đang hướng dẫn) → Auto không tự gửi dù cài đặt đang bật.
   */
  setAttached(attached: boolean, opts?: { autoAllowed?: boolean }): void;
  /** Bỏ qua hoạt ảnh còn lại: áp thẳng mọi bản cập nhật đang chờ. */
  skipPlayback(): void;
  clearRejection(): void;
  /** Xoá trận đã kết thúc khỏi store (sau khi rời màn kết quả). */
  clearFinished(): void;
}

// ── Gốc ─────────────────────────────────────────────────────────────────────────────
export interface Game {
  transport: GameTransport;
  auth: AuthStore;
  content: ContentStore;
  profile: ProfileStore;
  prefs: PrefsStore;
  connection: ConnectionStore;
  toasts: ToastStore;
  commands: GameCommands;
  battle: BattleStore;
  /** Độ lệch đồng hồ so với server (giờ server ước lượng). */
  clock: ServerClock;
  /** Bang Hội: view đã gộp theo revision, thư mục, chi tiết bang, nhật ký cũ. */
  guild: GuildStore;
}
