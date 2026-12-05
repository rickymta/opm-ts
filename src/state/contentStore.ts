import type { ContentCatalog } from '../contracts/api';
import type { Stats } from '../contracts/battle';
import { isApiFailure } from '../api/transport';
import type { GameTransport } from '../api/transport';
import { createStore } from './createStore';
import type { ContentIndex, ContentState, ContentStore } from './types';

function byId<T extends { id: string }>(list: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of list) out[item.id] = item;
  return out;
}

export function buildContentIndex(catalog: ContentCatalog): ContentIndex {
  const heroes = byId(catalog.heroes);
  const enemies = byId(catalog.enemies);
  return {
    catalog,
    heroes,
    enemies,
    zones: byId(catalog.zones),
    stages: byId(catalog.stages),
    contracts: byId(catalog.contracts),
    challenges: byId(catalog.challenges),
    bots: byId(catalog.arenaBots),
    skill: (skillId) => catalog.skills[skillId],
    unitDef: (defId) => heroes[defId] ?? enemies[defId],
    heroStats: (heroId, level) =>
      (catalog.heroStats as Record<string, Stats[] | undefined>)[heroId]?.[level],
  };
}

export function createContentStore(deps: { transport: GameTransport }): ContentStore {
  const store = createStore<ContentState>({ status: 'idle', index: null, error: null });
  let inflight: Promise<void> | null = null;

  return {
    get: store.get,
    subscribe: store.subscribe,
    load() {
      if (inflight) return inflight;
      store.set((s) => ({ ...s, status: 'loading', error: null }));
      inflight = deps.transport
        .getContent()
        .then((catalog) => {
          store.set({ status: 'ready', index: buildContentIndex(catalog), error: null });
        })
        .catch((error: unknown) => {
          store.set((s) => ({
            ...s,
            status: 'error',
            error: isApiFailure(error) ? error.code : 'internal',
          }));
        })
        .finally(() => {
          inflight = null;
        });
      return inflight;
    },
  };
}
