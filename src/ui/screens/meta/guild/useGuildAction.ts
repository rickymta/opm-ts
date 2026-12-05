/**
 * Chạy một lệnh bang và giữ lỗi NGHIỆP VỤ để hiện cạnh nút đã bấm (`guild-action-error`).
 * Lỗi thử-lại-được (mạng / lưu / nội bộ) đã có toast "Thử lại" của `gameCommands` → không hiện thêm ở đây.
 * Dùng chung cho mọi tab: mỗi controller tạo MỘT `useGuildAction()` (hoặc nhiều nếu cần lỗi riêng cho từng nút).
 */
import { useCallback, useState } from 'react';
import type { CommandResult } from '../_shared/platform';
import { errorText, isRetryable } from '../_shared/text';

export interface GuildAction {
  /** Câu lỗi nghiệp vụ của lần chạy gần nhất; null khi chưa lỗi hoặc đã xoá. */
  error: string | null;
  /** Mã lỗi của lần chạy gần nhất (để màn chọn khoá chuyên biệt, vd. `guildNameTaken`); null khi không lỗi. */
  code: string | null;
  busy: boolean;
  /** Chạy lệnh; trả kết quả. `onOk` chạy khi thành công. */
  run(fn: () => Promise<CommandResult>, onOk?: () => void): Promise<CommandResult>;
  clear(): void;
}

export function useGuildAction(): GuildAction {
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<CommandResult>, onOk?: () => void): Promise<CommandResult> => {
    setBusy(true);
    setError(null);
    setCode(null);
    const result = await fn();
    setBusy(false);
    if (result.ok) onOk?.();
    else if (!isRetryable(result.code)) {
      setCode(result.code);
      setError(errorText(result.code));
    }
    return result;
  }, []);
  const clear = useCallback(() => {
    setError(null);
    setCode(null);
  }, []);
  return { error, code, busy, run, clear };
}
