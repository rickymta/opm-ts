/**
 * Dữ liệu của LỐI VÀO Bang Hội ở sảnh (toà nhà `HubWorld` + ô lối tắt `HubScreen`): đã mở chưa, lý do khoá, câu trạng thái, huy hiệu.
 * Vào sảnh khi view bang "cũ" (sau trận) → gọi `guildSync` (5.4). Chỉ đọc store; không gọi lệnh nào khác.
 */
import type { ProfileView } from '../../../../contracts/api';
import { useGuildBadge, useGuildSyncWhenStale, useGuildUnlocked, useGuildView } from '../../../../state/hooks';
import type { ContentIndex } from '../../../../state/types';
import { t } from '../_shared/platform';
import { lockReasonText, requirementLockReason } from '../_shared/unlock';

export interface GuildHubModel {
  unlocked: boolean;
  /** Lý do khoá bằng chữ; '' khi đã mở. */
  lockText: string;
  /** "{name} · cấp {level}" hoặc "Chưa vào bang nào". */
  status: string;
  /** Số việc chờ ở bang (thưởng chờ nhận + nhiệm vụ chờ nhận + còn lượt boss); 0 = không huy hiệu. */
  badge: number;
}

export function useGuildHubModel(view: ProfileView, content: ContentIndex): GuildHubModel {
  useGuildSyncWhenStale();
  const guild = useGuildView();
  const unlocked = useGuildUnlocked();
  const badge = useGuildBadge();
  // Server cũ chưa có `catalog.guild`: tính năng chưa có (không ném lỗi).
  const unlockStageId = (content.catalog.guild as { unlockStageId?: string } | undefined)?.unlockStageId;
  const lockText = unlocked ? '' : unlockStageId ? lockReasonText(requirementLockReason(unlockStageId as never, view), content) : t('hub.stage.closed');
  const hall = guild?.hall ?? null;
  const status = hall ? t('hub.status.guild', { name: hall.name, level: hall.level }) : t('hub.status.guildNone');
  return { unlocked, lockText, status, badge };
}
