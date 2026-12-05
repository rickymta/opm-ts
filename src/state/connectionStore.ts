import type { GameTransport } from '../api/transport';
import { createStore } from './createStore';
import type { ConnectionStore, ConnectionView } from './types';

export interface ConnectionStoreController extends ConnectionStore {
  reset(): void;
  dispose(): void;
}

export function createConnectionStore(deps: { transport: GameTransport }): ConnectionStoreController {
  const { transport } = deps;
  const initial = (): ConnectionView => ({ state: transport.getConnectionState(), everConnected: false });
  const store = createStore<ConnectionView>(initial());
  const off = transport.onConnectionState((state) => {
    store.set((v) => ({ state, everConnected: v.everConnected || state === 'connected' }));
  });
  return {
    get: store.get,
    subscribe: store.subscribe,
    reset: () => store.set(initial()),
    dispose: off,
  };
}
