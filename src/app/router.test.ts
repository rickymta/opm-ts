import { describe, expect, it } from 'vitest';
import { formatRoute, parseHash } from './router';
import type { Route } from './route';

describe('parseHash', () => {
  it.each(['', '#', '#/', '/', '#//'])('"%s" → hub', (h) => {
    expect(parseHash(h)).toEqual({ name: 'hub' });
  });

  it('parses simple routes, trailing slash and query', () => {
    expect(parseHash('#/roster')).toEqual({ name: 'roster' });
    expect(parseHash('#/roster/')).toEqual({ name: 'roster' });
    expect(parseHash('#/roster?x=1')).toEqual({ name: 'roster' });
    expect(parseHash('#/settings/?a=b')).toEqual({ name: 'settings' });
    expect(parseHash('#/login')).toEqual({ name: 'login' });
    expect(parseHash('#/drill')).toEqual({ name: 'drill' });
    expect(parseHash('#/drill/x').name).toBe('notFound');
    expect(parseHash('#/supply')).toEqual({ name: 'supply' });
    expect(parseHash('#/supply/x').name).toBe('notFound');
  });

  it('Bang Hội: #/guild và sub-route theo tab', () => {
    expect(parseHash('#/guild')).toEqual({ name: 'guild' });
    expect(parseHash('#/guild/')).toEqual({ name: 'guild' });
    for (const tab of ['hall', 'members', 'quests', 'boss', 'shop', 'log'] as const) {
      expect(parseHash(`#/guild/${tab}`)).toEqual({ name: 'guild', tab });
    }
    expect(parseHash('#/guild/boss?x=1')).toEqual({ name: 'guild', tab: 'boss' });
    expect(parseHash('#/guild/xyz')).toEqual({ name: 'notFound', path: '/guild/xyz' });
    expect(parseHash('#/guild/boss/x').name).toBe('notFound');
    expect(parseHash('#/guild/directory').name).toBe('notFound');
  });

  it('parses ids, including URL-encoded', () => {
    expect(parseHash('#/roster/de_chan')).toEqual({ name: 'hero', heroId: 'de_chan' });
    expect(parseHash('#/campaign/z1s1')).toEqual({ name: 'campaign', stageId: 'z1s1' });
    expect(parseHash('#/roster/a%20b')).toEqual({ name: 'hero', heroId: 'a b' });
  });

  it('validates formation mode', () => {
    expect(parseHash('#/formation/stage/z1s1')).toEqual({ name: 'formation', mode: 'stage', contentId: 'z1s1' });
    expect(parseHash('#/formation/arena/bot1')).toEqual({ name: 'formation', mode: 'arena', contentId: 'bot1' });
    expect(parseHash('#/formation/foo/x').name).toBe('notFound');
    expect(parseHash('#/formation/stage').name).toBe('notFound');
  });

  it('returns notFound for unknown / malformed', () => {
    expect(parseHash('#/nope')).toEqual({ name: 'notFound', path: '/nope' });
    expect(parseHash('#/battle/extra').name).toBe('notFound');
    expect(parseHash('#/roster/%E0%A4%A').name).toBe('notFound');
  });
});

describe('formatRoute', () => {
  const routes: Route[] = [
    { name: 'login' },
    { name: 'intro' },
    { name: 'hub' },
    { name: 'campaign' },
    { name: 'campaign', stageId: 'z1s2' },
    { name: 'roster' },
    { name: 'hero', heroId: 'a b/c' },
    { name: 'formation', mode: 'challenge', contentId: 'ch 1' },
    { name: 'battle' },
    { name: 'result' },
    { name: 'contracts' },
    { name: 'arena' },
    { name: 'settings' },
    { name: 'ending' },
    { name: 'drill' },
    { name: 'supply' },
    { name: 'guild' },
    { name: 'guild', tab: 'boss' },
    { name: 'notFound', path: '/zzz/yyy' },
  ];

  it('round-trips route → hash → route', () => {
    for (const r of routes) expect(parseHash(formatRoute(r))).toEqual(r);
  });

  it('round-trips hash → route → hash', () => {
    for (const h of ['#/', '#/roster/de_chan', '#/formation/stage/z1s1', '#/campaign', '#/foo/bar']) {
      expect(formatRoute(parseHash(h))).toBe(h);
    }
  });

  it('formats the hub as #/', () => {
    expect(formatRoute({ name: 'hub' })).toBe('#/');
  });

  it('formats guild routes', () => {
    expect(formatRoute({ name: 'guild' })).toBe('#/guild');
    expect(formatRoute({ name: 'guild', tab: 'boss' })).toBe('#/guild/boss');
  });
});
