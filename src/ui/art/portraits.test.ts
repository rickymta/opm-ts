/**
 * Kiểm quy ước của tầng chân dung: đủ ID, kết xuất được ở cả hai mức chi tiết, không tài nguyên ngoài,
 * id SVG không trùng khi nhiều chân dung cùng trang.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ENEMY_IDS, HERO_IDS } from '../../contracts/content';
import { enemyPortraits } from './enemies';
import { heroPortraits } from './heroes';
import { MENTOR_PORTRAITS } from './mentors';
import { MENTOR_IDS } from './types';
import type { PortraitArt } from './types';

const all: [string, PortraitArt][] = [
  ...Object.entries(heroPortraits),
  ...Object.entries(enemyPortraits),
  ...Object.entries(MENTOR_PORTRAITS),
];
const render = (Art: PortraitArt, detail: 'low' | 'high'): string =>
  renderToStaticMarkup(createElement('svg', null, createElement(Art, { detail })));

describe('chân dung', () => {
  it('có đủ và chỉ đúng các ID trong hợp đồng nội dung', () => {
    expect(Object.keys(heroPortraits).sort()).toEqual([...HERO_IDS].sort());
    expect(Object.keys(enemyPortraits).sort()).toEqual([...ENEMY_IDS].sort());
    expect(Object.keys(MENTOR_PORTRAITS).sort()).toEqual([...MENTOR_IDS].sort());
  });

  it.each(all)('%s kết xuất được ở low/high, không chữ, không tài nguyên ngoài', (_id, Art) => {
    const low = render(Art, 'low');
    const high = render(Art, 'high');
    for (const svg of [low, high]) {
      expect(svg.length).toBeGreaterThan(200);
      expect(svg).not.toMatch(/NaN|undefined|<text|<image|<foreignObject|href=|url\(["']?(?!#)/);
    }
    // 'low' bỏ chi tiết chứ không thêm.
    expect(low.length).toBeLessThanOrEqual(high.length);
  });

  it('id SVG là duy nhất và mọi url(#…) đều trỏ tới id có thật khi vẽ nhiều chân dung cùng lúc', () => {
    const twice = [...all, ...all].map(([id, Art], i) => createElement(Art, { key: `${id}-${i}`, detail: 'high' }));
    const svg = renderToStaticMarkup(createElement('svg', null, twice));
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const refs = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
    for (const ref of refs) expect(ids).toContain(ref);
  });
});
