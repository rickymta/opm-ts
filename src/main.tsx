import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme/tokens.css';
import './ui/theme/base.css';
import { createRealTransport } from './api/realTransport';
import type { GameTransport } from './api/transport';
import { createGame } from './state/game';
import { GameProvider } from './state/hooks';
import { App } from './app/App';
import { AppRootBoundary } from './app/ErrorBoundary';

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const useMock = import.meta.env.DEV && params.has('mock');
  let transport: GameTransport;
  if (import.meta.env.DEV && params.has('mock')) {
    const { createMockTransport } = await import('./api/mock');
    transport = createMockTransport();
  } else {
    transport = createRealTransport();
  }
  const game = createGame(transport);
  if (import.meta.env.DEV) (window as unknown as { __tch?: typeof game }).__tch = game;

  // Khôi phục phiên đúng một lần (trước khi render).
  game.auth.restore();
  // Dev + mock: tự đăng nhập để người xem vào thẳng game (giữ nguyên hash).
  if (useMock && game.auth.get().status === 'anonymous' && params.get('autologin') !== '0') {
    await game.auth.login('ky_su_thu', 'mat-khau-gia');
  }
  // Mock: nếu phiên bị coi là hết hạn ngay sau khi khởi động, tự đăng nhập lại.
  if (useMock && params.get('autologin') !== '0') {
    const bootAt = Date.now();
    let relogging = false;
    game.auth.subscribe(() => {
      const a = game.auth.get();
      if (relogging || a.status !== 'anonymous' || a.notice !== 'sessionExpired' || Date.now() - bootAt > 5000) return;
      relogging = true;
      void game.auth.login('ky_su_thu', 'mat-khau-gia').finally(() => { relogging = false; });
    });
  }

  const container = document.getElementById('root');
  if (!container) throw new Error('Thiếu #root');
  createRoot(container).render(
    <StrictMode>
      <AppRootBoundary>
        <GameProvider game={game}>
          <App />
        </GameProvider>
      </AppRootBoundary>
    </StrictMode>,
  );
}

void boot();
