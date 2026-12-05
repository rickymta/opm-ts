/**
 * Kiểm cơ chế ảnh chân dung thay thế. Không có DOM nên dây nối sự kiện `onError` của React
 * KHÔNG được bắn thật; test gọi thẳng `markPortraitImageFailed` (hàm mà `onError` gọi) rồi render lại.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Portrait, portraitSourceOf } from './Portrait';
import type { PortraitProps } from './Portrait';
import { MENTOR_IDS } from './types';
import { DEFAULT_PORTRAIT_FOCUS, PORTRAIT_IMAGES, markPortraitImageFailed, portraitImageFor, portraitMetaFor, resetPortraitImageFailures } from './portraitImages';

const render = (p: PortraitProps): string => renderToStaticMarkup(createElement(Portrait, p));
const URL1 = '/img/de_chan.webp';
const URL2 = '/img/de_chan_2.webp';

const shippedPortraits = { ...PORTRAIT_IMAGES };

function clearTestPortraits(): void {
  for (const k of Object.keys(PORTRAIT_IMAGES)) delete PORTRAIT_IMAGES[k];
  resetPortraitImageFailures();
}

beforeEach(clearTestPortraits);
afterEach(() => {
  clearTestPortraits();
  Object.assign(PORTRAIT_IMAGES, shippedPortraits);
});

describe('Portrait ảnh thay thế', () => {
  it('bảng rỗng → SVG art, không có <img', () => {
    const h = render({ defId: 'de_chan' });
    expect(h).toContain('<svg');
    expect(h).toContain('data-portrait-source="art"');
    expect(h).not.toContain('<img');
    expect(portraitSourceOf('de_chan')).toBe('art');
  });

  it('có mục → <img> đủ thuộc tính', () => {
    PORTRAIT_IMAGES.de_chan = URL1;
    const h = render({ defId: 'de_chan', label: 'Đế Chân' });
    expect(h).toContain('<img');
    expect(h).toContain(`src="${URL1}"`);
    expect(h).toContain('alt="Đế Chân"');
    expect(h).toContain('loading="lazy"');
    expect(h).toContain('decoding="async"');
    expect(h).toContain('data-portrait-source="image"');
    expect(portraitSourceOf('de_chan')).toBe('image');
  });

  it('không label → alt rỗng và aria-hidden', () => {
    PORTRAIT_IMAGES.de_chan = URL1;
    const h = render({ defId: 'de_chan' });
    expect(h).toContain('alt=""');
    expect(h).toContain('aria-hidden="true"');
  });

  it('ảnh lỗi → quay về SVG art; đổi URL → lại là ảnh', () => {
    PORTRAIT_IMAGES.de_chan = URL1;
    markPortraitImageFailed(URL1);
    const h = render({ defId: 'de_chan' });
    expect(h).not.toContain('<img');
    expect(h).toContain('data-portrait-source="art"');
    expect(portraitSourceOf('de_chan')).toBe('art');
    PORTRAIT_IMAGES.de_chan = URL2;
    expect(render({ defId: 'de_chan' })).toContain(`src="${URL2}"`);
  });

  it('id lạ: fallback; có trong bảng → ảnh; ảnh lỗi → fallback', () => {
    expect(render({ defId: 'khong_co' })).toContain('data-portrait-source="fallback"');
    expect(portraitSourceOf('khong_co')).toBe('fallback');
    PORTRAIT_IMAGES.khong_co = URL1;
    expect(render({ defId: 'khong_co' })).toContain('data-portrait-source="image"');
    expect(portraitSourceOf('khong_co')).toBe('image');
    markPortraitImageFailed(URL1);
    expect(render({ defId: 'khong_co' })).toContain('data-portrait-source="fallback"');
    expect(portraitSourceOf('khong_co')).toBe('fallback');
  });

  it('khoá kế thừa không bị coi là có ảnh', () => {
    for (const k of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      expect(portraitImageFor(k)).toBeNull();
      expect(portraitSourceOf(k)).not.toBe('image');
    }
  });

  it('nhánh ảnh giữ lớp cỡ/phe/boss và className', () => {
    PORTRAIT_IMAGES.de_chan = URL1;
    const h = render({ defId: 'de_chan', size: 'md', side: 'enemy', boss: true, className: 'extra' });
    for (const c of ['portrait--md', 'portrait--enemy', 'portrait--boss', 'portrait--img', 'extra']) {
      expect(h).toContain(c);
    }
    expect(h).toContain('portrait__boss-ring');
  });

  it('ba người hướng dẫn là defId hợp lệ: chân dung SVG, khung phe ta, đủ cỡ; thay được bằng ảnh', () => {
    for (const id of MENTOR_IDS) {
      expect(portraitSourceOf(id)).toBe('art');
      for (const size of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
        const h = render({ defId: id, size, label: id });
        expect(h).toContain('data-portrait-source="art"');
        expect(h).toContain(`portrait--${size}`);
        expect(h).toContain('portrait--ally');
        expect(h).toContain(`aria-label="${id}"`);
      }
    }
    PORTRAIT_IMAGES.mentor_marine = URL1;
    expect(portraitSourceOf('mentor_marine')).toBe('image');
    expect(render({ defId: 'mentor_marine' })).toContain('portrait--ally portrait--img');
    expect(portraitSourceOf('mentor_pirate')).toBe('art');
  });
});

describe('Portrait: hình dạng + điểm lấy nét', () => {
  it('mục chuỗi → full, lấy nét giữa; <img> mang data-portrait-shape + --portrait-focus', () => {
    PORTRAIT_IMAGES.de_chan = URL1;
    expect(portraitMetaFor('de_chan')).toEqual({ shape: 'full', focus: DEFAULT_PORTRAIT_FOCUS });
    const h = render({ defId: 'de_chan' });
    expect(h).toContain('data-portrait-shape="full"');
    expect(h).toContain('--portrait-focus:50% 50%');
    expect(portraitImageFor('de_chan')).toBe(URL1);
  });

  it('mục đối tượng → bust + focus riêng; url vẫn tra được và đánh dấu lỗi vẫn rơi về SVG', () => {
    PORTRAIT_IMAGES.de_chan = { url: URL1, shape: 'bust', focus: '30% 20%' };
    expect(portraitImageFor('de_chan')).toBe(URL1);
    expect(portraitMetaFor('de_chan')).toEqual({ shape: 'bust', focus: '30% 20%' });
    expect(render({ defId: 'de_chan' })).toContain('data-portrait-shape="bust"');
    markPortraitImageFailed(URL1);
    expect(portraitImageFor('de_chan')).toBeNull();
    expect(render({ defId: 'de_chan' })).not.toContain('data-portrait-shape');
  });

  it('id không có → full mặc định', () => {
    expect(portraitMetaFor('khong_co')).toEqual({ shape: 'full', focus: DEFAULT_PORTRAIT_FOCUS });
  });
});

describe('bảng ảnh phát hành', () => {
  it('mọi mục đều có shape + focus hợp lệ; ảnh cận mặt (ngang/vuông) là bust', () => {
    const bustIds = ['de_chan', 'mentor_common', 'mentor_marine', 'mentor_pirate'];
    for (const [id, source] of Object.entries(shippedPortraits)) {
      expect(typeof source, id).toBe('object');
      if (typeof source !== 'object' || source === null) continue;
      expect(source.focus, id).toMatch(/^\d{1,3}% \d{1,3}%$/);
      expect(source.shape, id).toBe(bustIds.includes(id) ? 'bust' : 'full');
    }
  });
});
