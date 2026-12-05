/**
 * LÝ DO KHOÁ để HIỂN THỊ. Trạng thái khoá luôn do SERVER quyết định (`ProfileView.derived`);
 * các hàm ở đây chỉ dùng dữ liệu tĩnh của `ContentCatalog` để VIẾT lý do cho người chơi:
 *  - chiến dịch tuyến tính theo thứ tự `catalog.stages` (hợp đồng: "màn chưa qua đầu tiên đã mở");
 *  - boss của khu mở khu sau;
 *  - giấy chiêu mộ / thử thách có `requiresStageId`.
 * Khi lý do suy ra KHÔNG khớp với trạng thái server (màn yêu cầu đã qua mà vẫn khoá, thiếu dữ
 * liệu…) → trả `{ kind: 'server' }` để màn hiện câu chung thay vì bịa luật.
 * Điều kiện mở Đấu băng KHÔNG có trong dữ liệu gửi cho client → luôn là câu chung.
 */
import type { ProfileView } from '../../../../contracts/api';
import type { EnemyId, StageDef, StageId, ZoneDef, ZoneId } from '../../../../contracts/content';
import type { ContentIndex } from '../../../../state/types';
import { t } from '../../../../i18n';
import { stageCode, unitName } from './text';

export type LockReason =
  /** Cần qua màn này trước. */
  | { kind: 'stage'; stageId: StageId }
  /** Cần hạ boss của khu trước (ở màn này). */
  | { kind: 'boss'; stageId: StageId; bossId: EnemyId; zoneId: ZoneId }
  /** Không suy được lý do cụ thể — điều kiện do máy chủ quyết định. */
  | { kind: 'server' };

type View = Pick<ProfileView, 'profile' | 'derived'>;

function cleared(view: View, stageId: StageId): boolean {
  return (view.profile.stages[stageId]?.clears ?? 0) > 0;
}

/** Lý do khoá một màn chiến dịch; `null` nếu màn đang mở. */
export function stageLockReason(stageId: string, content: ContentIndex, view: View): LockReason | null {
  if ((view.derived.unlockedStageIds as readonly string[]).includes(stageId)) return null;
  const stages = content.catalog.stages;
  const index = stages.findIndex((stage) => stage.id === stageId);
  const previous: StageDef | undefined = index > 0 ? stages[index - 1] : undefined;
  if (!previous || cleared(view, previous.id)) return { kind: 'server' };
  return { kind: 'stage', stageId: previous.id };
}

/** Lý do khoá một khu; `null` nếu khu đang mở. */
export function zoneLockReason(zoneId: string, content: ContentIndex, view: View): LockReason | null {
  if ((view.derived.unlockedZoneIds as readonly string[]).includes(zoneId)) return null;
  const zone: ZoneDef | undefined = content.zones[zoneId];
  if (!zone) return { kind: 'server' };
  const previous = content.catalog.zones.find((candidate) => candidate.index === zone.index - 1);
  const bossStageId = previous?.stageIds[previous.stageIds.length - 1];
  if (!previous || !bossStageId || cleared(view, bossStageId)) return { kind: 'server' };
  return { kind: 'boss', stageId: bossStageId, bossId: previous.bossId, zoneId: previous.id };
}

/**
 * Lý do khoá của nội dung có `requiresStageId` (giấy chiêu mộ, thử thách). Gọi khi server báo
 * nội dung CHƯA mở; màn yêu cầu đã qua (hoặc không có yêu cầu) mà vẫn khoá → câu chung.
 */
export function requirementLockReason(requiresStageId: StageId | null | undefined, view: View): LockReason {
  if (!requiresStageId || cleared(view, requiresStageId)) return { kind: 'server' };
  return { kind: 'stage', stageId: requiresStageId };
}

/** Màn nên dẫn người chơi tới để tiến gần hơn tới việc mở khoá (màn đang mở do server tính). */
export function lockTargetStage(reason: LockReason, view: View): StageId | null {
  const unlocked = view.derived.unlockedStageIds as readonly string[];
  if (reason.kind !== 'server' && unlocked.includes(reason.stageId)) return reason.stageId;
  return view.derived.nextStageId;
}

/** Câu lý do khoá bằng chữ. */
export function lockReasonText(reason: LockReason, content: ContentIndex): string {
  if (reason.kind === 'server') return t('meta.unlock.generic');
  const stage = content.stages[reason.stageId];
  if (!stage) return t('meta.unlock.generic');
  const code = stageCode(content, stage);
  if (reason.kind === 'boss') {
    return t('meta.unlock.boss', { boss: unitName(content, reason.bossId), code });
  }
  return t('meta.unlock.stage', { code, name: t(stage.nameKey) });
}

/**
 * Câu cho Đấu băng khi chưa mở: trung thực "mở theo tiến độ chiến dịch" + màn đang mở để đi tiếp
 * (điều kiện cụ thể chỉ server biết).
 */
export function arenaLockText(content: ContentIndex, view: View): string {
  const next = view.derived.nextStageId ? content.stages[view.derived.nextStageId] : undefined;
  return next ? t('meta.unlock.arena', { code: stageCode(content, next) }) : t('meta.unlock.arenaNoStage');
}
