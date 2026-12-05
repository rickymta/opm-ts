/**
 * Xuất bộ sprite Akainu (nền trong suốt) từ rig vector `akainu-rig.js`.
 *
 *   node scripts/art/akainu-sprites.mjs [--preview <thư mục>]
 *
 * Ghi vào `public/art/`: akainu-idle.webp (1 ô), akainu-run.webp, akainu-attack.webp, akainu-skill.webp và
 * lớp hiệu ứng akainu-skill-fx.webp (4 × 2). Cần Chromium của Playwright (đã có trong devDependencies) và `cwebp`.
 * `--preview` ghi thêm PNG trên nền tương phản, có lưới ô và đường chân, để soát bằng mắt.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../../public/art');
const BASE = Math.round(512 * 0.93); // đường chân của ô 512 = 476
const FEET_TOLERANCE = 4;

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

// Phân tích cờ: chỉ có --preview <thư mục>; cờ lạ hoặc thiếu giá trị thì báo lỗi.
let previewDir = null;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--preview') {
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) fail('--preview cần một thư mục đi kèm');
    previewDir = resolve(value);
    i += 1;
  } else {
    fail(`cờ không hợp lệ: ${args[i]} (chỉ hỗ trợ --preview <thư mục>)`);
  }
}

try {
  execFileSync('cwebp', ['-version'], { stdio: 'ignore' });
} catch {
  fail('không chạy được `cwebp` (cài libwebp, ví dụ `brew install webp`) — chưa ghi gì vào public/art');
}

const decode = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

const browser = await chromium.launch();
let result;
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><meta charset="utf-8"><title>Akainu rig</title>');
  await page.addScriptTag({ content: readFileSync(join(here, 'akainu-rig.js'), 'utf8') });
  result = await page.evaluate(() => window.AkainuRig.render());
} finally {
  await browser.close();
}

let failed = false;
for (const [name, cells] of Object.entries(result.audit)) {
  for (const cell of cells) {
    if (cell.edge > 0) {
      failed = true;
      console.error(`✗ ${name} ô ${cell.index}: ${cell.edge} điểm ảnh chạm mép ô`);
    }
    // Đường chân: mọi ô không rỗng của thân nhân vật phải có đáy trong BASE..BASE+4 (lớp fx không áp).
    if (name !== 'akainu-skill-fx' && !cell.empty && (cell.box[3] < BASE || cell.box[3] > BASE + FEET_TOLERANCE)) {
      failed = true;
      console.error(`✗ ${name} ô ${cell.index}: đáy ${cell.box[3]} ngoài khoảng ${BASE}..${BASE + FEET_TOLERANCE}`);
    }
  }
}
// Audit hỏng thì dừng TRƯỚC khi ghi.
if (failed) fail('audit không đạt — không ghi gì vào public/art');

// Mã hoá cả 5 tệp vào thư mục tạm; tất cả thành công mới chép sang public/art.
const work = mkdtempSync(join(tmpdir(), 'akainu-'));
try {
  const encoded = [];
  for (const [name, dataUrl] of Object.entries(result.files)) {
    const png = join(work, `${name}.png`);
    const webp = join(work, `${name}.webp`);
    writeFileSync(png, decode(dataUrl));
    try {
      execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-exact', png, '-o', webp]);
    } catch (error) {
      rmSync(work, { recursive: true, force: true }); // `fail` thoát ngay nên `finally` không kịp dọn
      fail(`cwebp lỗi ở ${name}: ${error.message} — chưa ghi gì vào public/art`);
    }
    encoded.push([name, webp]);
  }
  mkdirSync(outDir, { recursive: true });
  for (const [name, webp] of encoded) {
    const target = join(outDir, `${name}.webp`);
    copyFileSync(webp, target);
    const feet = result.audit[name].filter((cell) => !cell.empty).map((cell) => cell.box[3]);
    console.log(`✓ ${target}  (đáy thấp nhất mỗi ô: ${feet.join(', ')})`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (previewDir) {
  mkdirSync(previewDir, { recursive: true });
  for (const [name, dataUrl] of Object.entries(result.previews)) {
    writeFileSync(join(previewDir, `${name}.png`), decode(dataUrl));
  }
  console.log(`Ảnh soát: ${previewDir}`);
}

console.log(`Hợp đồng khung: ${JSON.stringify(result.contract)}`);
