/**
 * Công tắc "Nhận thành viên mới" (Thuyền trưởng + Phó bang, 2.6) — dùng chung cho tab Sảnh bang và tab Thành viên.
 * Lệnh `updateGuildSettings({ open })`; lỗi nghiệp vụ (vd. `guildForbidden` khi vai trò vừa đổi) hiện cạnh công tắc.
 */
import { useGame } from '../../_shared/platform';
import { useGuildAction } from '../useGuildAction';

export function useOpenToggle() {
  const game = useGame();
  const action = useGuildAction();
  return {
    busy: action.busy,
    error: action.error,
    clear: action.clear,
    setOpen: (open: boolean) => action.run(() => game.commands.updateGuildSettings({ open })),
  };
}

export type OpenToggle = ReturnType<typeof useOpenToggle>;
