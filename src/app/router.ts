/** Router theo hash. */
import { useSyncExternalStore } from 'react';
import { GUILD_TABS } from '../contracts/guild';
import type { GuildTab } from '../contracts/guild';
import type { BattleMode } from '../contracts/profile';
import type { Route } from './route';

const MODES: readonly BattleMode[] = ['stage', 'challenge', 'arena'];

function isMode(value: string): value is BattleMode {
  return (MODES as readonly string[]).includes(value);
}

function isGuildTab(value: string): value is GuildTab {
  return (GUILD_TABS as readonly string[]).includes(value);
}

export function parseHash(hash: string): Route {
  let raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const q = raw.indexOf('?');
  if (q >= 0) raw = raw.slice(0, q);
  const notFound = (): Route => ({ name: 'notFound', path: raw.startsWith('/') ? raw : `/${raw}` });

  const rawSegs = raw.split('/').filter((s) => s.length > 0);
  let segs: string[];
  try {
    segs = rawSegs.map((s) => decodeURIComponent(s));
  } catch {
    return notFound();
  }
  const [head, a, b] = segs;
  const n = segs.length;

  if (n === 0) return { name: 'hub' };
  switch (head) {
    case 'login':
    case 'intro':
    case 'battle':
    case 'result':
    case 'contracts':
    case 'arena':
    case 'settings':
    case 'ending':
    case 'drill':
    case 'supply':
      return n === 1 ? { name: head } : notFound();
    case 'campaign':
      if (n === 1) return { name: 'campaign' };
      return n === 2 && a ? { name: 'campaign', stageId: a } : notFound();
    case 'guild':
      if (n === 1) return { name: 'guild' };
      return n === 2 && a && isGuildTab(a) ? { name: 'guild', tab: a } : notFound();
    case 'roster':
      if (n === 1) return { name: 'roster' };
      return n === 2 && a ? { name: 'hero', heroId: a } : notFound();
    case 'formation':
      return n === 3 && a && b && isMode(a) ? { name: 'formation', mode: a, contentId: b } : notFound();
    default:
      return notFound();
  }
}

export function formatRoute(route: Route): string {
  const e = encodeURIComponent;
  switch (route.name) {
    case 'hub':
      return '#/';
    case 'campaign':
      return route.stageId ? `#/campaign/${e(route.stageId)}` : '#/campaign';
    case 'guild':
      return route.tab ? `#/guild/${route.tab}` : '#/guild';
    case 'hero':
      return `#/roster/${e(route.heroId)}`;
    case 'formation':
      return `#/formation/${route.mode}/${e(route.contentId)}`;
    case 'notFound':
      return `#${route.path.startsWith('/') ? route.path : `/${route.path}`}`;
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route, opts?: { replace?: boolean }): void {
  const hash = formatRoute(route);
  if (opts?.replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new Event('hashchange'));
  } else {
    location.hash = hash;
  }
}

// ── React ──
const SERVER_ROUTE: Route = { name: 'hub' };
let cache: { hash: string; route: Route } | null = null;

function snapshot(): Route {
  const hash = location.hash;
  if (!cache || cache.hash !== hash) cache = { hash, route: parseHash(hash) };
  return cache.route;
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER_ROUTE);
}
