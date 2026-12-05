/**
 * `GameTransport` — ranh giới DUY NHẤT giữa client và server.
 *  - Lệnh đi bằng HTTP (mỗi hàm một endpoint trong bảng của `contracts/api.ts`).
 *  - Trạng thái về bằng hub SignalR (`profileUpdated` / `battleUpdated` / `battleEnded`).
 * Bản thật: `createRealTransport()` (`realTransport.ts`). Bản giả cho test viết tay trong test;
 * bản giả cho dev: `api/mock/` (chỉ nạp khi `import.meta.env.DEV` và URL có `?mock=1`).
 */
import type {
  ApiError,
  ApiErrorCode,
  AuthRequest,
  AuthResponse,
  BattleActionRequest,
  ContentCatalog,
  HubServerToClient,
  SettingsPatch,
  StartBattleRequest,
} from '../contracts/api';
import type { PolicyId } from '../contracts/battle';
import type { HeroId } from '../contracts/content';
import type { FactionId, FormationSlots } from '../contracts/profile';
import type {
  CreateGuildRequest,
  GuildDirectoryPage,
  GuildDonationTier,
  GuildLogPage,
  GuildPublicView,
  GuildSettingsPatch,
} from '../contracts/guild';

/** Mã lỗi phía client = mã của server + `network` (không tới được server / phản hồi không đọc được). */
export type ClientErrorCode = ApiErrorCode | 'network';

/** Mọi hàm của transport khi thất bại đều reject bằng `ApiFailure`. */
export class ApiFailure extends Error {
  /** HTTP status; 0 khi lỗi mạng. */
  readonly status: number;
  readonly code: ClientErrorCode;
  /** Thân lỗi của server (null khi lỗi mạng hoặc thân không đọc được). */
  readonly error: ApiError | null;

  constructor(status: number, code: ClientErrorCode, error: ApiError | null = null) {
    super(`${code} (${status})`);
    this.name = 'ApiFailure';
    this.status = status;
    this.code = code;
    this.error = error;
  }
}

export function isApiFailure(value: unknown): value is ApiFailure {
  return value instanceof ApiFailure;
}

/** Lỗi nên cho người chơi bấm "Thử lại" (gửi lại đúng lệnh). */
export const RETRYABLE_CODES: readonly ClientErrorCode[] = ['network', 'saveFailed', 'internal'];

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type FormationKind = 'campaign' | 'arena';

export interface GameTransport {
  // ── Token ──
  /**
   * Đặt/xoá JWT dùng cho HTTP (Bearer) và hub (`accessTokenFactory`).
   * `expiresAt` (epoch ms, tuỳ chọn): hub dùng để ngừng tự kết nối lại khi token hết hạn.
   */
  setToken(token: string | null, expiresAt?: number | null): void;
  /**
   * Gọi khi server trả 401 cho một request cần đăng nhập, hoặc hub bị từ chối vì token.
   * (KHÔNG gọi cho 401 `invalidCredentials` của `/api/auth/login`.)
   */
  onUnauthorized(handler: () => void): () => void;

  // ── Tài khoản / nội dung (trả dữ liệu trong response) ──
  register(req: AuthRequest): Promise<AuthResponse>;
  login(req: AuthRequest): Promise<AuthResponse>;
  getContent(): Promise<ContentCatalog>;

  // ── Lệnh (202 → resolve; kết quả về qua hub) ──
  sync(): Promise<void>;
  levelUp(heroId: HeroId): Promise<void>;
  setFormation(kind: FormationKind, slots: FormationSlots): Promise<void>;
  setPolicy(kind: FormationKind, policy: PolicyId): Promise<void>;
  signContract(contractId: string): Promise<void>;
  patchSettings(patch: SettingsPatch): Promise<void>;
  tutorialRewardSeen(): Promise<void>;
  tutorialSkip(): Promise<void>;
  endingSeen(): Promise<void>;
  /** POST /api/onboarding/common-seen */
  onboardingCommonSeen(): Promise<void>;
  /** POST /api/onboarding/faction, body `{ faction }` */
  chooseFaction(faction: FactionId): Promise<void>;
  /** POST /api/onboarding/mentor-seen */
  onboardingMentorSeen(): Promise<void>;
  /** Luôn gửi `{ confirm: true }` — hộp xác nhận hai bước nằm ở UI. */
  resetProfile(): Promise<void>;
  /** POST /api/supply/collect */
  collectSupply(): Promise<void>;
  /** POST /api/supply/daily */
  claimSupplyDaily(): Promise<void>;
  startBattle(req: StartBattleRequest): Promise<void>;

  // ── Bang Hội (docs/DAC-TA-BANG-HOI.md 5.1) ──
  /** Q1 `GET /api/guilds?q=&page=&onlyOpen=` */
  searchGuilds(q: string, page: number, onlyOpen: boolean): Promise<GuildDirectoryPage>;
  /** Q2 `GET /api/guilds/{id}` */
  getGuild(id: string): Promise<GuildPublicView>;
  /** Q3 `GET /api/guild/log?beforeId=` (30 dòng có `id < beforeId`) */
  getGuildLog(beforeId: number): Promise<GuildLogPage>;
  /** C1 `POST /api/guild/sync` */
  guildSync(): Promise<void>;
  /** C2 `POST /api/guilds` */
  createGuild(req: CreateGuildRequest): Promise<void>;
  /** C3 `POST /api/guilds/{id}/join` */
  joinGuild(id: string): Promise<void>;
  /** C4 `POST /api/guild/leave` */
  leaveGuild(): Promise<void>;
  /** C5 `POST /api/guild/disband`; luôn gửi `{ confirm: true }` — hộp xác nhận nằm ở UI. */
  disbandGuild(): Promise<void>;
  /** C6 `PATCH /api/guild/settings` */
  updateGuildSettings(patch: GuildSettingsPatch): Promise<void>;
  /** C7–C10 `POST /api/guild/members/{userId}/promote|demote|kick|transfer` */
  promoteMember(userId: string): Promise<void>;
  demoteMember(userId: string): Promise<void>;
  kickMember(userId: string): Promise<void>;
  transferLeadership(userId: string): Promise<void>;
  /** C11 `POST /api/guild/donate` */
  donate(tier: GuildDonationTier): Promise<void>;
  /** C12 `POST /api/guild/quests/{questId}/claim` */
  claimGuildQuest(questId: string): Promise<void>;
  /** C13 `POST /api/guild/boss/raid`; `requestId` = UUID client sinh, giữ nguyên khi gửi lại. */
  raidGuildBoss(requestId: string): Promise<void>;
  /** C14 `POST /api/guild/shop/{offerId}/buy` */
  buyGuildOffer(offerId: string): Promise<void>;
  /** C15 `POST /api/guild/claimables/{id}/claim` */
  claimGuildReward(claimableId: string): Promise<void>;

  battleAction(battleId: string, req: BattleActionRequest): Promise<void>;
  forfeit(battleId: string): Promise<void>;

  // ── Hub ──
  /**
   * Mở hub bằng token hiện tại. Sau khi kết nối VÀ sau mỗi lần kết nối lại, transport tự gọi
   * `sync()` để server đẩy lại `profileUpdated` (+ `battleUpdated` nếu có trận dở).
   * Thất bại lúc mở → trạng thái `disconnected`, transport tự thử lại theo backoff.
   */
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  on<K extends keyof HubServerToClient>(event: K, handler: HubServerToClient[K]): () => void;
  getConnectionState(): ConnectionState;
  onConnectionState(handler: (state: ConnectionState) => void): () => void;
}
