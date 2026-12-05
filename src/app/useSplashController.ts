import { useEffect, useState } from 'react';
import { useConnection, useGame, useStore } from '../state/hooks';

export const SPLASH_SLOW_MS = 6000;

/** Logic chung của màn chờ (Splash cũ và SplashScene): đồng hồ "chậm", thử lại (đồng bộ hoặc nạp nội dung), đăng xuất. */
export function useSplashController() {
  const game = useGame();
  const content = useStore(game.content);
  const conn = useConnection();
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0); // đổi giá trị = khởi động lại đồng hồ chậm

  useEffect(() => {
    setSlow(false);
    const id = window.setTimeout(() => setSlow(true), SPLASH_SLOW_MS);
    return () => window.clearTimeout(id);
  }, [round]);

  const contentReady = content.status === 'ready';
  const contentError = content.status === 'error';

  const retry = (): void => {
    if (busy) return;
    setBusy(true);
    const run = contentReady ? game.commands.sync() : game.content.load();
    void Promise.resolve(run).finally(() => {
      setBusy(false);
      setRound((n) => n + 1);
    });
  };

  const logout = (): void => game.auth.logout();

  return {
    content, conn, busy, contentReady, contentError, showBlock: slow || contentError, retry, logout,
    statusKey: contentReady ? 'app.syncing' : 'app.loadingContent',
    connKey: `conn.${conn.state === 'idle' ? 'connecting' : conn.state}`,
    errorKey: `error.${content.error ?? 'network'}`,
  };
}
