/**
 * Quét mã nguồn: mọi khoá `t('…')` TĨNH trong `src/` phải có trong
 * `locales/vi/{common,battle,meta}.json` (namespace do client sở hữu).
 * Khoá nội dung do server sở hữu (`content.json` / `report.json`) chỉ được gọi tĩnh nếu nằm
 * trong danh sách cho phép bên dưới — và được kiểm với tệp của server khi tệp đó đã có nội dung.
 * (`src/ui/screens/meta/**` có test riêng của nó: `meta/i18nKeys.test.ts`.)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import viBattle from '../../locales/vi/battle.json';
import viCommon from '../../locales/vi/common.json';
import viContent from '../../locales/vi/content.json';
import viMeta from '../../locales/vi/meta.json';
import viReport from '../../locales/vi/report.json';

const SRC = join(__dirname, '..');
const SKIP_DIRS = ['contracts', join('api', 'mock'), join('ui', 'screens', 'meta')];

/** Khoá thuộc namespace của server mà client được phép gọi bằng chuỗi tĩnh. */
const SERVER_OWNED_STATIC_KEYS = new Set<string>([
  'game.title',
  'game.tagline',
  'story.prologue.title',
  'story.prologue.body',
  'story.ending.title',
  'story.ending.body',
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(SRC, full);
    if (SKIP_DIRS.some((skip) => rel === skip || rel.startsWith(skip + '/'))) continue;
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(full);
  }
  return out;
}

function staticKeys(source: string): string[] {
  const keys: string[] = [];
  // Chỉ lấy chuỗi nguyên vẹn (theo sau là `,` hoặc `)`) — bỏ qua khoá ghép động như t('error.' + code).
  const pattern = /(?<![\w.])t\(\s*(['"])([^'"`$]+)\1\s*[,)]/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) keys.push(match[2]!);
  return keys;
}

describe('khoá i18n tĩnh trong src/', () => {
  const clientKeys = new Set([...Object.keys(viCommon), ...Object.keys(viBattle), ...Object.keys(viMeta)]);
  const serverKeys = new Set([...Object.keys(viContent), ...Object.keys(viReport)]);
  const usages = walk(SRC).flatMap((file) =>
    staticKeys(readFileSync(file, 'utf8')).map((key) => ({ key, file: relative(SRC, file) })),
  );

  it('tìm thấy lời gọi t() để quét', () => {
    expect(usages.length).toBeGreaterThan(50);
  });

  it('mọi khoá tĩnh đều có trong common/battle/meta.json', () => {
    const missing = usages
      .filter(({ key }) => !clientKeys.has(key) && !SERVER_OWNED_STATIC_KEYS.has(key))
      .map(({ key, file }) => `${file}: ${key}`);
    expect([...new Set(missing)].sort()).toEqual([]);
  });

  it('khoá của server được gọi tĩnh có trong content/report.json (khi server đã viết)', () => {
    if (serverKeys.size === 0) return; // backend chưa ghi nội dung
    const used = usages.map(({ key }) => key).filter((key) => SERVER_OWNED_STATIC_KEYS.has(key));
    expect([...new Set(used)].filter((key) => !serverKeys.has(key))).toEqual([]);
  });

  it('không có chuỗi rỗng trong các tệp locale của client', () => {
    const empty = Object.entries({ ...viCommon, ...viBattle, ...viMeta } as Record<string, string>)
      .filter(([, value]) => typeof value !== 'string' || value.trim() === '')
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });
});
