/**
 * Bản chụp TRƯỚC TRẬN (chỉ trong bộ nhớ, mức module — không localStorage/sessionStorage).
 * `FormationScreen` ghi ngay trước khi gửi `startBattle`; màn Kết quả đọc để so với `derived` mới
 * và hiện "Mốc mới". Tải lại trang → mất bản chụp (màn Kết quả có nhánh dự phòng bằng dữ liệu tĩnh).
 */
import type { ProfileView } from '../../../../contracts/api';
import type { BattleMode } from '../../../../contracts/profile';

export interface PreBattleSnapshot {
  unlockedZoneIds: string[];
  availableContractIds: string[];
  unlockedChallengeIds: string[];
  arenaUnlocked: boolean;
  nextStageId: string | null;
  /** Hạng của người chơi trong `derived.ladder`; null nếu không có. */
  rank: number | null;
}

interface Stored {
  mode: BattleMode;
  contentId: string;
  snapshot: PreBattleSnapshot;
}

let stored: Stored | null = null;

export function rememberPreBattle(
  view: Pick<ProfileView, 'derived'>,
  mode: BattleMode,
  contentId: string,
): void {
  const d = view.derived;
  stored = {
    mode,
    contentId,
    snapshot: {
      unlockedZoneIds: [...d.unlockedZoneIds],
      availableContractIds: [...d.availableContractIds],
      unlockedChallengeIds: [...d.unlockedChallengeIds],
      arenaUnlocked: d.arenaUnlocked,
      nextStageId: d.nextStageId ?? null,
      rank: d.ladder.find((e) => e.isPlayer)?.rank ?? null,
    },
  };
}

/** Chỉ trả bản chụp khi khớp chế độ + nội dung của trận vừa xong. */
export function readPreBattle(mode: BattleMode, contentId: string): PreBattleSnapshot | null {
  if (!stored || stored.mode !== mode || stored.contentId !== contentId) return null;
  return stored.snapshot;
}

export function clearPreBattle(): void {
  stored = null;
}

let soundPlayedFor: string | null = null;

/**
 * Âm thanh kết quả chỉ phát một lần cho mỗi trận, kể cả khi màn Kết quả dựng lại (đổi giữa cảnh sân khấu và màn cũ).
 * Trả true lần đầu với `battleId`, false các lần sau.
 */
export function claimResultSound(battleId: string): boolean {
  if (soundPlayedFor === battleId) return false;
  soundPlayedFor = battleId;
  return true;
}

/** Chỉ cho test. */
export function resetResultSound(): void {
  soundPlayedFor = null;
}
