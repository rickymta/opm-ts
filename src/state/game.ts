/** Nối mọi store vào transport. */
import type { GameTransport } from '../api/transport';
import { createAuthStore } from './authStore';
import { createBattleStore } from './battleStore';
import type { Scheduler } from './battleStore';
import { createConnectionStore } from './connectionStore';
import { createContentStore } from './contentStore';
import { createGameCommands } from './gameCommands';
import { createGuildStore } from './guildStore';
import { createPrefsStore } from './prefsStore';
import { createProfileStore } from './profileStore';
import { createServerClock } from './serverClock';
import { createToastStore } from './toastStore';
import type { Game } from './types';

export interface GameDeps {
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  scheduler?: Scheduler;
  matchMedia?: (query: string) => { matches: boolean };
}

export function createGame(transport: GameTransport, deps: GameDeps = {}): Game {
  const toasts = createToastStore();
  const clock = createServerClock();
  const profile = createProfileStore();
  const guild = createGuildStore({ transport });
  const connection = createConnectionStore({ transport });
  const content = createContentStore({ transport });
  const commands = createGameCommands({
    transport,
    toasts,
    guildView: () => guild.get().view,
    settleGuildView: () =>
      new Promise<void>((resolve) => {
        const before = guild.get().view;
        let done = false;
        const finish = (): void => {
          if (done) return;
          done = true;
          unsub();
          clearTimeout(timer);
          resolve();
        };
        const unsub = guild.subscribe(() => {
          if (guild.get().view !== before) finish();
        });
        const timer = setTimeout(finish, 2000);
        transport.guildSync().catch(() => undefined);
      }),
  });

  const prefs = createPrefsStore({
    transport,
    toasts,
    storage: deps.storage,
    matchMedia: deps.matchMedia,
    isAuthenticated: () => auth.get().status === 'authenticated',
  });
  const battle = createBattleStore({ transport, prefs, toasts, scheduler: deps.scheduler });

  const auth = createAuthStore({
    transport,
    storage: deps.storage,
    onSignedIn: () => {
      // Mở hub; lỗi đã được transport xử lý (trạng thái kết nối + thử lại).
      transport.connect().catch(() => undefined);
    },
    onSignedOut: () => {
      transport.disconnect().catch(() => undefined);
      profile.reset();
      clock.reset();
      guild.reset();
      battle.reset();
      connection.reset();
      toasts.clear();
    },
  });

  transport.on('profileUpdated', (view) => {
    clock.adopt(view.serverNow);
    profile.set(view);
    prefs.adoptServer(view.profile.settings);
  });

  // Bang Hội: giờ server vào đồng hồ TRƯỚC khi gộp view (như `profileUpdated`); trận xong → view bang có thể cũ.
  transport.on('guildUpdated', (view) => {
    clock.adopt(view.serverNow);
    guild.adopt(view);
  });
  transport.on('battleEnded', () => guild.markStale());

  return { transport, auth, content, profile, prefs, connection, toasts, commands, battle, clock, guild };
}
