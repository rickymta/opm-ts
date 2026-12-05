import type { ProfileView } from '../contracts/api';
import { createStore } from './createStore';
import type { ProfileState, ProfileStore } from './types';

export interface ProfileStoreController extends ProfileStore {
  /** Gọi với mỗi `profileUpdated`. */
  set(view: ProfileView): void;
  /** Khi đăng xuất. */
  reset(): void;
}

export function createProfileStore(): ProfileStoreController {
  const store = createStore<ProfileState>({ view: null });
  return {
    get: store.get,
    subscribe: store.subscribe,
    set: (view) => store.set({ view }),
    reset: () => store.set({ view: null }),
  };
}
