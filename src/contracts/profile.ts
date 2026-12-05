/**
 * HỢP ĐỒNG KIỂU CỦA HỒ SƠ NGƯỜI CHƠI.
 * Hồ sơ nằm trên SERVER (C#, dự án `server/src/TramCongHuong.Game` — thư viện thuần; lưu bằng
 * EF Core + PostgreSQL trong `server/src/TramCongHuong.Api`). Tệp này mô tả hình dạng JSON.
 * Tài liệu hồ sơ có `version` (schema version): server kiểm tra từng trường khi đọc, điền giá
 * trị mặc định và chạy migration khi version cũ.
 */
import type { BattleResult, BattleStats, PolicyId } from './battle';
import type { HeroId, Reward, StageId } from './content';

/** Phiên bản schema hiện tại của tài liệu hồ sơ. */
export const PROFILE_VERSION = 4;

/** index = slot lưới (0..5). */
export type FormationSlots = [
  HeroId | null,
  HeroId | null,
  HeroId | null,
  HeroId | null,
  HeroId | null,
  HeroId | null,
];

/**
 * Luồng đầu tiên: battle → reward → recruit → levelUp → nextBattle → done.
 *  battle     chưa đánh xong màn hướng dẫn z1s1
 *  reward     vừa thắng z1s1, chưa xác nhận đã xem thưởng
 *  recruit    cần đưa nhân vật mới mở (Cánh Vít) vào đội hình chiến dịch
 *  levelUp    cần nâng một nhân vật lên một cấp
 *  nextBattle được nhắc đánh màn tiếp theo
 *  done       hết hướng dẫn
 * Chuyển bước do SERVER thực hiện khi xử lý lệnh tương ứng.
 */
export type TutorialStep = 'battle' | 'reward' | 'recruit' | 'levelUp' | 'nextBattle' | 'done';

/** Phe người chơi chọn ở phần tân thủ. `null` trong hồ sơ = chưa chọn (kể cả hồ sơ cũ trước v3). */
export type FactionId = 'marine' | 'pirate';

/**
 * Phần mở đầu của tân thủ, diễn ra TRƯỚC chuỗi `TutorialStep` và độc lập với nó:
 *  common   người hướng dẫn chung đang giới thiệu thao tác; chưa tới bước chọn phe
 *  faction  đang ở bước chọn phe (xem trước/huỷ đều ở lại đây; chưa có phe được lưu)
 *  mentor   đã LƯU phe; người hướng dẫn của phe tiếp quản và dặn dò
 *  done     xong phần mở đầu
 * Người hướng dẫn luôn suy ra từ phe ĐÃ LƯU: `faction === null` → người hướng dẫn chung,
 * 'marine' / 'pirate' → người hướng dẫn của phe đó (cả ở hội thoại, thẻ nhắc và lớp hướng dẫn trong trận).
 * Quy tắc server:
 *  - Hồ sơ mới: faction null, onboarding 'common'.
 *  - Migration v2 → v3 (hồ sơ cũ thiếu phe): faction null; GIỮ NGUYÊN mọi tiến độ; onboarding =
 *    'common' nếu chưa qua màn nào và tutorial còn 'battle', ngược lại 'faction' (được nhắc chọn
 *    phe ở màn tổng quan, không chặn chơi tiếp).
 *  - common-seen: common → faction (ở bước khác: không đổi gì, vẫn 202).
 *  - chọn phe: chỉ khi faction đang null → lưu faction, onboarding → 'mentor'. Gửi lại đúng phe đã
 *    lưu: không đổi gì, vẫn 202. Phe khác phe đã lưu: 409 `factionAlreadyChosen`.
 *  - mentor-seen: mentor → done (ở bước khác: không đổi gì, vẫn 202).
 *  - Bỏ qua hướng dẫn (`/api/tutorial/skip`): tutorial → done; onboarding → 'done' nếu đã có phe,
 *    ngược lại 'faction'. Đặt lại hồ sơ: faction null, onboarding 'common'.
 *  - Phe KHÔNG ảnh hưởng luật trận, thưởng hay mở khoá; không có lệnh đổi phe ngoài đặt lại hồ sơ.
 */
export type OnboardingStep = 'common' | 'faction' | 'mentor' | 'done';

export interface Settings {
  muted: boolean;
  /** 0..1 */
  volume: number;
  /** 'system' = theo prefers-reduced-motion. */
  reducedMotion: 'system' | 'on' | 'off';
  /** Chỉ đổi tốc độ hoạt ảnh phía client, không đổi kết quả. */
  battleSpeed: 'normal' | 'fast';
  autoBattle: boolean;
  logCollapsed: boolean;
}

export interface StageProgress {
  clears: number;
  /** Số vòng ít nhất trong một lần thắng. */
  bestRounds: number;
}

export interface ArenaRecord {
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  /** Theo bot id. */
  bots: Record<string, { wins: number; losses: number; draws: number }>;
}

export interface ProfileStats {
  battles: number;
  wins: number;
  losses: number;
  draws: number;
  totalRounds: number;
  /** Số lần mỗi nhân vật ra trận. */
  heroUsage: Partial<Record<HeroId, number>>;
}

/** Trạm Tiếp Tế: khối hồ sơ (tính toán hoàn toàn ở server; xem docs/DAC-TA-TRAM-TIEP-TE.md mục 3.1). */
export interface SupplyState {
  /** ISO-8601 UTC `yyyy-MM-ddTHH:mm:ss.sssZ`; null = chưa từng nhận. */
  accrualStartAt: string | null;
  /** Ngày game `yyyy-MM-dd` của lần mở rương gần nhất; null = chưa từng. */
  lastDailyDay: string | null;
  collectCount: number;
  /** `supply:collect:<n>` | `supply:daily:<yyyy-MM-dd>` — vòng đệm tối đa 16. */
  recentTx: string[];
}

export interface Profile {
  version: number;
  resources: { materials: number; tokens: number };
  /** Nhân vật đã sở hữu → cấp. */
  roster: Partial<Record<HeroId, { level: number }>>;
  /** Đội hình theo slot lưới. campaign ≤ 6, arena ≤ 3 nhân vật. */
  formations: { campaign: FormationSlots; arena: FormationSlots };
  policies: { campaign: PolicyId; arena: PolicyId };
  stages: Partial<Record<StageId, StageProgress>>;
  /** ID hợp đồng đã ký. */
  contracts: string[];
  challenges: Record<string, StageProgress>;
  arena: ArenaRecord;
  /**
   * ID giao dịch thưởng theo mốc đã nhận (vĩnh viễn): `stage:<id>:first`, `challenge:<id>:first`,
   * `arena:<botId>:first`, `contract:<id>`.
   */
  claimedTx: string[];
  /**
   * ID giao dịch theo lượt chơi gần đây (vòng đệm tối đa 64): `run:<runId>:replay`,
   * `run:<runId>:arena`, `run:<runId>:recorded`.
   */
  recentRunTx: string[];
  /** Bộ đếm sinh runId (`r<seq>`) cho mỗi lượt chơi. */
  nextRunSeq: number;
  tutorial: TutorialStep;
  /** Phe đã lưu; null = chưa chọn. */
  faction: FactionId | null;
  /** Mốc của phần mở đầu tân thủ (xem `OnboardingStep`). */
  onboarding: OnboardingStep;
  /** Đã xem màn tổng kết chiến dịch. */
  endingSeen: boolean;
  settings: Settings;
  stats: ProfileStats;
  supply: SupplyState;
}

export type BattleMode = 'stage' | 'challenge' | 'arena';

/** Một dòng trong danh sách thưởng đã cấp ở màn kết quả. */
export interface GrantedReward {
  txId: string;
  kind: 'firstClear' | 'replay' | 'arenaFirstWin' | 'arenaRepeat' | 'supplyCollect' | 'supplyDaily';
  reward: Reward;
}

export interface BattleReport {
  battleId: string;
  mode: BattleMode;
  /** stageId / challengeId / botId */
  contentId: string;
  /** Duy nhất cho mỗi lượt chơi; là gốc của ID giao dịch thưởng lượt đó. */
  runId: string;
  result: BattleResult;
  stats: BattleStats;
  /** Thưởng thực sự được cấp cho trận này (rỗng nếu thua/hoà/bỏ cuộc). */
  granted: GrantedReward[];
  /** Nhân vật mới mở nhờ trận này. */
  unlockedHeroes: HeroId[];
  /** Thay đổi điểm đấu trường (0 nếu không phải arena). */
  ratingDelta: number;
  /** Người chơi bỏ cuộc giữa trận. */
  forfeited: boolean;
  /** Khoá i18n giải thích thắng/thua + tham số. */
  explanation: { key: string; params: Record<string, string | number> }[];
  /** Khoá i18n gợi ý chiến thuật theo cơ chế vừa gặp. */
  hints: { key: string; params: Record<string, string | number> }[];
  /** Đây là lần đầu qua màn boss cuối → dẫn tới màn tổng kết. */
  campaignJustCompleted: boolean;
}

export type FormationErrorCode =
  | 'notOwned'
  | 'duplicateHero'
  | 'tooManyUnits'
  | 'emptyTeam'
  | 'slotBlocked'
  | 'invalidSlot';
