/**
 * Logic thuần của màn Hợp đồng & Thử thách: chỉ suy ra dữ liệu hiển thị từ `ProfileView.derived`
 * và `ContentCatalog`. Không tự suy luật mở khoá.
 */
import type { Slot } from '../../../../contracts/battle';
import type { ProfileView } from '../../../../contracts/api';
import type { ChallengeDef, ContractDef, EnemyDef, EnemyPlacement } from '../../../../contracts/content';
import type { ContentIndex } from '../../../../state/types';

export type ContractState = 'signed' | 'available' | 'locked';
export type ChallengeState = 'open' | 'locked';

/** Hợp đồng: đã ký → có thể ký (server báo) → còn lại là khoá. */
export function contractState(
  id: string,
  signedIds: readonly string[],
  availableIds: readonly string[],
): ContractState {
  if (signedIds.includes(id)) return 'signed';
  if (availableIds.includes(id)) return 'available';
  return 'locked';
}

export function challengeState(id: string, unlockedIds: readonly string[]): ChallengeState {
  return unlockedIds.includes(id) ? 'open' : 'locked';
}

/** Số Thẻ còn thiếu để ký (≥ 0). */
export function tokensShort(cost: number, tokens: number): number {
  return Math.max(0, Math.round(cost - tokens));
}

export interface ChallengeFacts {
  surviveRounds: number | null;
  device: { enemyId: string; slot: Slot; level: number } | null;
  maxAllyUnits: number;
  waveCount: number;
}

export function challengeFacts(challenge: ChallengeDef): ChallengeFacts {
  const rounds = challenge.objective.surviveRounds ?? null;
  const device = challenge.device;
  return {
    surviveRounds: rounds !== null && rounds > 0 ? rounds : null,
    device: device && device.enemyId ? { enemyId: device.enemyId, slot: device.slot, level: device.level } : null,
    maxAllyUnits: challenge.maxAllyUnits,
    waveCount: challenge.waves.length,
  };
}

export interface WaveUnit {
  slot: Slot;
  defId: string;
  level: number;
  boss: boolean;
}

/** Đơn vị của một đợt địch cho lưới xem trước. */
export function waveUnits(
  wave: readonly EnemyPlacement[] | undefined,
  enemies: Readonly<Record<string, EnemyDef>>,
): WaveUnit[] {
  return (wave ?? []).map((p) => ({
    slot: p.slot,
    defId: p.enemyId,
    level: p.level,
    boss: enemies[p.enemyId]?.isBoss ?? false,
  }));
}

/** Lỗi thử-lại-được đã có toast của nền tảng → màn không hiện thêm. */
export { isRetryable as isRetryableCode } from '../_shared/text';

type View = Pick<ProfileView, 'profile' | 'derived'>;

/** Sắp ổn định theo hạng nhóm (nhóm nhỏ trước; trong nhóm giữ thứ tự catalog). */
function stableByRank<T>(items: readonly T[], rank: (item: T) => number): T[] {
  return items
    .map((item, index) => ({ item, index, r: rank(item) }))
    .sort((a, b) => a.r - b.r || a.index - b.index)
    .map((e) => e.item);
}

const CONTRACT_ORDER: Record<ContractState, number> = { available: 0, locked: 1, signed: 2 };

/** Giấy chiêu mộ: ký được → khoá → đã ký. */
export function sortContracts(
  contracts: readonly ContractDef[],
  signedIds: readonly string[],
  availableIds: readonly string[],
): ContractDef[] {
  return stableByRank(contracts, (c) => CONTRACT_ORDER[contractState(c.id, signedIds, availableIds)]);
}

/** Thử thách: mở chưa qua → mở đã qua → khoá. */
export function sortChallenges(
  challenges: readonly ChallengeDef[],
  unlockedIds: readonly string[],
  clears: (id: string) => number,
): ChallengeDef[] {
  return stableByRank(challenges, (c) => {
    if (challengeState(c.id, unlockedIds) === 'locked') return 2;
    return clears(c.id) > 0 ? 1 : 0;
  });
}

/** Số giấy chiêu mộ trong catalog đã ký. */
export function signedCount(contracts: readonly ContractDef[], signedIds: readonly string[]): number {
  return contracts.filter((c) => signedIds.includes(c.id)).length;
}

/** Số thử thách trong catalog đã qua ít nhất một lần. */
export function clearedChallengeCount(challenges: readonly ChallengeDef[], clears: (id: string) => number): number {
  return challenges.filter((c) => clears(c.id) > 0).length;
}

export type TokenSource =
  | { kind: 'stage'; stageId: string; tokens: number }
  | { kind: 'challenge'; challengeId: string; tokens: number };

/**
 * Nguồn Hải Lệnh CÒN thưởng: màn chiến dịch đang mở có thưởng lần đầu chứa Hải Lệnh mà chưa nhận
 * (màn kế tiếp của server đứng đầu), rồi thử thách đang mở có thưởng lần đầu chứa Hải Lệnh chưa nhận.
 */
export function tokenSources(content: Pick<ContentIndex, 'catalog'>, view: View): TokenSource[] {
  const { profile, derived } = view;
  const unlockedStages = derived.unlockedStageIds as readonly string[];
  const unlockedChallenges = derived.unlockedChallengeIds as readonly string[];
  const stages: TokenSource[] = [];
  for (const stage of content.catalog.stages) {
    const tokens = stage.firstClearReward?.tokens ?? 0;
    if (tokens <= 0 || !unlockedStages.includes(stage.id)) continue;
    if (profile.claimedTx.includes(`stage:${stage.id}:first`)) continue;
    stages.push({ kind: 'stage', stageId: stage.id, tokens });
  }
  const next = derived.nextStageId;
  const ordered = stableByRank(stages, (s) => (s.kind === 'stage' && s.stageId === next ? 0 : 1));
  for (const challenge of content.catalog.challenges) {
    const tokens = challenge.firstClearReward?.tokens ?? 0;
    if (tokens <= 0 || !unlockedChallenges.includes(challenge.id)) continue;
    if (profile.claimedTx.includes(`challenge:${challenge.id}:first`)) continue;
    ordered.push({ kind: 'challenge', challengeId: challenge.id, tokens });
  }
  return ordered;
}

export type ContractsTab = 'contracts' | 'challenges';

/** Tab mở sẵn: Giấy chiêu mộ nếu có giấy sẵn sàng ký, ngược lại Thử thách. */
export function initialTab(
  contracts: readonly Pick<ContractDef, 'id'>[],
  signedIds: readonly string[],
  availableIds: readonly string[],
): ContractsTab {
  return contracts.some((c) => contractState(c.id, signedIds, availableIds) === 'available') ? 'contracts' : 'challenges';
}

/** Giấy chọn sẵn (danh sách đã sắp): giấy sẵn sàng đầu tiên, không có thì mục đầu; rỗng → null. */
export function initialContractId(
  sorted: readonly Pick<ContractDef, 'id'>[],
  signedIds: readonly string[],
  availableIds: readonly string[],
): string | null {
  const ready = sorted.find((c) => contractState(c.id, signedIds, availableIds) === 'available');
  return (ready ?? sorted[0])?.id ?? null;
}

/** Thử thách chọn sẵn (danh sách đã sắp): thử thách mở chưa qua đầu tiên, không có thì mục đầu; rỗng → null. */
export function initialChallengeId(
  sorted: readonly Pick<ChallengeDef, 'id'>[],
  unlockedIds: readonly string[],
  clears: (id: string) => number,
): string | null {
  const open = sorted.find((c) => challengeState(c.id, unlockedIds) === 'open' && clears(c.id) === 0);
  return (open ?? sorted[0])?.id ?? null;
}

/** Giá trị lưu (sessionStorage) chỉ dùng khi còn nằm trong danh sách hợp lệ. */
export function pickValid(valid: readonly string[], stored: string | null | undefined): string | null {
  return stored !== null && stored !== undefined && valid.includes(stored) ? stored : null;
}

export function parseTab(stored: string | null | undefined): ContractsTab | null {
  return stored === 'contracts' || stored === 'challenges' ? stored : null;
}

export interface ChallengePortrait {
  defId: string;
  side: 'ally' | 'enemy';
  boss: boolean;
}

/** Chân dung đại diện thử thách: Đèn Hiệu (vật cần giữ) nếu có, ngược lại boss đợt 1, ngược lại đơn vị đầu đợt 1. */
export function challengePortrait(
  challenge: Pick<ChallengeDef, 'device' | 'waves'>,
  enemies: Readonly<Record<string, EnemyDef>>,
): ChallengePortrait | null {
  const device = challenge.device;
  if (device && device.enemyId) return { defId: device.enemyId, side: 'ally', boss: false };
  const wave = challenge.waves[0] ?? [];
  const bossUnit = wave.find((p) => enemies[p.enemyId]?.isBoss);
  const unit = bossUnit ?? wave[0];
  return unit ? { defId: unit.enemyId, side: 'enemy', boss: bossUnit !== undefined } : null;
}

/** Mục kế/trước trong danh sách (không vòng, kẹp hai đầu); `from` không có → mục đầu. */
export function stepIndex(count: number, from: number, delta: 1 | -1): number {
  if (count <= 0) return -1;
  if (from < 0) return 0;
  return Math.max(0, Math.min(count - 1, from + delta));
}
