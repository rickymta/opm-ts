/**
 * Trợ giúp riêng cho các spec hành trình / bàn phím / bố cục 360px:
 * điều hướng bằng phím Tab, kiểm vòng focus, đánh một màn qua GIAO DIỆN.
 */
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ApiSession } from './api';
import { autoPlayToResult, gotoHash, screen } from './app';

/** Bấm Tab (hoặc Shift+Tab) tới khi phần tử đang focus khớp `selector`; giới hạn `max` lần. */
export async function tabUntil(page: Page, selector: string, opts: { max?: number; shift?: boolean } = {}): Promise<number> {
  const max = opts.max ?? 80;
  for (let i = 0; i <= max; i++) {
    const hit = await page.evaluate((sel) => document.activeElement?.matches(sel) === true, selector);
    if (hit) return i;
    await page.keyboard.press(opts.shift ? 'Shift+Tab' : 'Tab');
  }
  const where = await page.evaluate(() => {
    const el = document.activeElement;
    return el ? `${el.tagName}[data-testid=${el.getAttribute('data-testid') ?? ''}]` : 'null';
  });
  throw new Error(`Không Tab tới được "${selector}" sau ${max} lần (đang ở ${where})`);
}

export interface FocusRing {
  outlineStyle: string;
  outlineWidth: number;
  description: string;
}

/**
 * Đo viền focus của phần tử đang focus. Màn cũ vẽ `outline` ngay trên phần tử; các điều khiển của sân khấu
 * (`stage.css`) thì vẽ viền trên phần tử con (`.st-tile:focus-visible .st-tile__art`) hoặc bằng `box-shadow inset`
 * (`.st-cta:focus-visible`). Lấy viền dày nhất trong phần tử và con cháu của nó; riêng `.st-cta` chấp nhận
 * `box-shadow: inset …` (chỉ có khi :focus-visible).
 */
export async function focusRing(page: Page): Promise<FocusRing> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return { outlineStyle: 'none', outlineWidth: 0, description: 'null' };
    const description = `${el.tagName}[data-testid=${el.getAttribute('data-testid') ?? ''}]`;
    let best = { outlineStyle: 'none', outlineWidth: 0 };
    for (const node of [el, ...Array.from(el.querySelectorAll('*'))]) {
      const cs = getComputedStyle(node);
      const width = parseFloat(cs.outlineWidth);
      if (cs.outlineStyle !== 'none' && width > best.outlineWidth) best = { outlineStyle: cs.outlineStyle, outlineWidth: width };
    }
    if (best.outlineWidth < 2 && el.classList.contains('st-cta') && getComputedStyle(el).boxShadow.includes('inset')) {
      best = { outlineStyle: 'inset-shadow', outlineWidth: 2 };
    }
    return { ...best, description };
  });
}

/** Phần tử đang focus phải có viền nhìn thấy được (outline ≥ 2px, không `none`). */
export async function expectVisibleFocus(page: Page): Promise<void> {
  const ring = await focusRing(page);
  expect(ring.outlineStyle, `outline-style của ${ring.description}`).not.toBe('none');
  expect(ring.outlineWidth, `outline-width của ${ring.description}`).toBeGreaterThanOrEqual(2);
}

export async function activeTestId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
}

export type StageOutcome = 'victory' | 'defeat' | 'draw';

/** Từ màn Bố trí đã mở: bấm Xuất kích, auto tới kết quả, trả kết quả. */
export async function fightAuto(page: Page): Promise<StageOutcome> {
  await page.getByTestId('formation-start').click();
  await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
  await autoPlayToResult(page);
  const outcome = await page.getByTestId('result-outcome').getAttribute('data-outcome');
  return outcome as StageOutcome;
}

/** Mở màn chiến dịch qua UI, xếp đội theo đề xuất (formation-auto) và đánh auto. */
export async function playStageViaUi(page: Page, stageId: string): Promise<StageOutcome> {
  await gotoHash(page, `#/campaign/${stageId}`);
  await expect(page.getByTestId('stage-detail')).toBeVisible();
  await page.getByTestId('stage-deploy').click();
  await expect(screen(page, 'formation')).toBeVisible();
  await page.getByTestId('formation-auto').click();
  return fightAuto(page);
}

/** Ký hợp đồng đủ thẻ + nâng đều bằng API (trang tự nhận `profileUpdated`). */
export async function prepareViaApi(api: ApiSession): Promise<void> {
  await api.signAffordableContracts();
  await api.upgradeEvenly();
}

export interface FightOptions {
  stageId: string;
  /** Số lần xuất kích tối đa (kể cả lần đầu). */
  maxAttempts: number;
  /** Chạy giữa hai lần (sau khi thua): nâng cấp/kiếm Vật Liệu bằng API. */
  between: (attempt: number) => Promise<void>;
  /** Chạy MỘT lần ngay sau khi vào trận ở lần đầu (trước khi bật auto). */
  onFirstBattle?: () => Promise<void>;
}

/**
 * Từ màn Bố trí (đã xếp đội) của `stageId`: xuất kích, auto tới kết quả; thua thì `between` rồi chơi lại
 * qua UI. Trả số lần đã đánh; hết `maxAttempts` mà vẫn thua → NÉM LỖI nêu rõ màn (không nới điều kiện).
 */
export async function fightUntilVictory(page: Page, opts: FightOptions): Promise<number> {
  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    await expect(screen(page, 'formation')).toBeVisible();
    await page.getByTestId('formation-start').click();
    await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
    if (attempt === 1 && opts.onFirstBattle) await opts.onFirstBattle();
    await autoPlayToResult(page);
    const outcome = await page.getByTestId('result-outcome').getAttribute('data-outcome');
    if (outcome === 'victory') return attempt;
    if (attempt === opts.maxAttempts) {
      throw new Error(`Màn ${opts.stageId}: thua ${attempt}/${opts.maxAttempts} lần (kết quả cuối: ${outcome}) dù đã nâng cấp`);
    }
    await opts.between(attempt);
    const replay = page.getByTestId('result-replay');
    if (await replay.isVisible().catch(() => false)) await replay.click();
    else await gotoHash(page, `#/formation/stage/${opts.stageId}`);
    await expect(screen(page, 'formation')).toBeVisible();
  }
  throw new Error(`Màn ${opts.stageId}: không đánh được lần nào`);
}
