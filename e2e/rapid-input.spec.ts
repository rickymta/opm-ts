import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  apiFor,
  autoPlayToResult,
  commandPanel,
  dismissCoach,
  gotoHash,
  playManualTurn,
  screen,
  setAuto,
  setFastSpeed,
  waitForPlayerInput,
} from './support/app';
import {
  RequestLog,
  enterBattle,
  expectNoDuplicateSeq,
  registerToFormation,
  selectToPending,
  watchErrors,
} from './support/battle-extra';

/** Dựng trận z1s1 tắt auto, có gom lỗi + log request. */
async function setup(page: Page, auto = false) {
  const errors = await watchErrors(page);
  const log = new RequestLog(page);
  await registerToFormation(page);
  await enterBattle(page, auto);
  return { errors, log };
}

async function noRejection(page: Page): Promise<void> {
  await expect(page.getByTestId('battle-rejection')).toHaveCount(0);
}

test('A: bấm dồn Xác nhận → đúng một hành động 202 cho lượt', async ({ page }) => {
  const { errors, log } = await setup(page);
  await waitForPlayerInput(page);
  await selectToPending(page);
  const confirm = page.getByTestId('confirm-action');
  await expect(confirm).toBeVisible();

  await confirm.click({ clickCount: 2, timeout: 2_000 }).catch(() => undefined);
  await confirm.dblclick({ timeout: 500 }).catch(() => undefined);
  await page
    .evaluate(() => {
      for (let i = 0; i < 5; i++) {
        document.querySelector<HTMLElement>('[data-testid="confirm-action"]')?.click();
      }
    })
    .catch(() => undefined);

  await expect.poll(async () => (await log.settle(), log.accepted.length)).toBeGreaterThanOrEqual(1);
  await log.settle();
  // Chờ lượt tiếp theo của người chơi (hành động đầu đã xử lý xong, diễn biến phát xong).
  await waitForPlayerInput(page);
  await log.settle();
  expect(log.accepted, 'đúng một hành động 202 cho lượt này').toHaveLength(1);
  for (const extra of log.actions.filter((a) => a.status !== 202)) {
    expect(extra.status).toBe(409);
    expect(extra.code).toBe('staleSeq');
  }
  expectNoDuplicateSeq(log);
  await noRejection(page);

  await playManualTurn(page);
  await expect.poll(async () => (await log.settle(), log.accepted.length)).toBe(2);
  await errors.expectClean();
});

/** Về trạng thái idle bằng nút Huỷ/Esc (pending → targeting → idle). */
async function resetSelection(page: Page): Promise<void> {
  const panel = commandPanel(page);
  for (let i = 0; i < 4 && (await panel.getAttribute('data-phase')) !== 'idle'; i++) {
    await page.keyboard.press('Escape');
  }
  await expect(panel).toHaveAttribute('data-phase', 'idle');
}

/** Bấm một kỹ năng; ở mobile (danh sách đổi thành skill-chosen) thì mở lại bằng `skill-change` trước. */
async function pickSkill(page: Page, testId: string): Promise<void> {
  const skill = page.getByTestId(testId);
  if (!(await skill.isVisible().catch(() => false))) {
    const change = page.getByTestId('skill-change');
    if (await change.isVisible().catch(() => false)) await change.click();
  }
  await skill.click();
}

/** Đánh tay các lượt cho tới khi có ≥ 2 kỹ năng dùng được (tối đa 8 lượt). */
async function reachTurnWithTwoSkills(page: Page, log: RequestLog): Promise<void> {
  for (let turn = 0; turn < 8; turn++) {
    await waitForPlayerInput(page);
    if ((await page.locator('[data-testid^="skill-"][data-usable="true"]').count()) >= 2) return;
    const before = log.accepted.length;
    await playManualTurn(page);
    await expect.poll(async () => (await log.settle(), log.accepted.length)).toBeGreaterThan(before);
  }
  throw new Error('Không có lượt nào có ≥ 2 kỹ năng dùng được trong 8 lượt');
}

/** Các giá trị `targetSlot` hợp lệ khi chọn ô có `slot` (kỹ năng đơn → slot; cột → slot%3; hàng → 0/3). */
function anchorsFor(slot: number): number[] {
  return [slot, slot % 3, slot < 3 ? 0 : 3];
}

test('B: bấm nhanh qua lại kỹ năng/đích → hành động gửi đúng lựa chọn cuối', async ({ page }) => {
  const { errors, log } = await setup(page);
  await reachTurnWithTwoSkills(page, log);
  const panel = commandPanel(page);
  const usable = page.locator('[data-testid^="skill-"][data-usable="true"]');
  const idA = (await usable.nth(0).getAttribute('data-testid')) ?? '';
  const idB = (await usable.nth(1).getAttribute('data-testid')) ?? '';
  const seqBefore = log.actions.length;

  // Qua lại nhanh giữa hai kỹ năng (bấm kỹ năng đang chọn dở có thể bỏ chọn — chỉ cần không lỗi).
  for (let i = 0; i < 3; i++) {
    await pickSkill(page, idA).catch(() => undefined);
    await pickSkill(page, idB).catch(() => undefined);
  }
  await resetSelection(page);

  // Chọn B, bấm nhanh qua lại hai ô đích (nếu cần đích), rồi huỷ, chọn lại, xác nhận ở ô cuối.
  await pickSkill(page, idB);
  let finalSlot: number | null = null;
  let firstSlot: number | null = null;
  if ((await panel.getAttribute('data-phase')) === 'targeting') {
    const targets = page.locator('[data-testid^="cell-"][data-targetable]');
    const n = await targets.count();
    const first = targets.nth(0);
    const last = targets.nth(n - 1);
    firstSlot = Number(await first.getAttribute('data-slot'));
    finalSlot = Number(await last.getAttribute('data-slot'));
    // bấm một ô (→ pending), hủy (→ targeting), bấm ô khác...
    await first.click();
    await expect(panel).toHaveAttribute('data-phase', 'pending');
    await page.getByTestId('cancel-action').click();
    await expect(panel).toHaveAttribute('data-phase', 'targeting');
    await last.click();
  }
  await expect(panel).toHaveAttribute('data-phase', 'pending');
  await page.getByTestId('confirm-action').click();

  await expect.poll(async () => (await log.settle(), log.accepted.length)).toBe(seqBefore + 1);
  const body = log.accepted[log.accepted.length - 1]?.body;
  expect(body?.skillId).toBe(idB.replace(/^skill-/, ''));
  if (finalSlot !== null && firstSlot !== null) {
    expect(anchorsFor(finalSlot), `targetSlot ${String(body?.targetSlot)} phải theo ô cuối`).toContain(body?.targetSlot);
    const onlyFirst = anchorsFor(firstSlot).filter((a) => !anchorsFor(finalSlot).includes(a));
    expect(onlyFirst).not.toContain(body?.targetSlot);
  }
  await noRejection(page);
  await errors.expectClean();
});

test('B2: chọn, huỷ, chọn lại kỹ năng khác rồi xác nhận → gửi đúng lựa chọn sau cùng', async ({ page }) => {
  const { errors, log } = await setup(page);
  await reachTurnWithTwoSkills(page, log);
  const panel = commandPanel(page);
  const usable = page.locator('[data-testid^="skill-"][data-usable="true"]');
  const idA = (await usable.nth(0).getAttribute('data-testid')) ?? '';
  const idB = (await usable.nth(1).getAttribute('data-testid')) ?? '';
  const before = log.accepted.length;

  await pickSkill(page, idA);
  await expect(panel).not.toHaveAttribute('data-phase', 'idle');
  await resetSelection(page);
  await pickSkill(page, idB);
  if ((await panel.getAttribute('data-phase')) === 'targeting') {
    await page.locator('[data-testid^="cell-"][data-targetable]').first().click();
  }
  await expect(panel).toHaveAttribute('data-phase', 'pending');
  await page.getByTestId('confirm-action').click();
  await expect.poll(async () => (await log.settle(), log.accepted.length)).toBe(before + 1);
  expect(log.accepted[log.accepted.length - 1]?.body.skillId).toBe(idB.replace(/^skill-/, ''));
  await noRejection(page);
  await errors.expectClean();
});

test('C: bật/tắt auto liên tục — trạng thái cuối khớp, hành vi đúng', async ({ page }) => {
  const { errors, log } = await setup(page);
  const toggle = page.getByTestId('auto-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // 14 lần (chẵn) ⇒ kết thúc TẮT; sau đó 1 lần nữa ⇒ BẬT (lẻ) ở nửa sau.
  for (let i = 0; i < 14; i++) await toggle.click({ delay: 0 });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  // Trạng thái TẮT: dừng chờ người chơi, không tự gửi hành động.
  await waitForPlayerInput(page);
  await expect(commandPanel(page)).not.toHaveAttribute('data-locked', /.*/);
  const sentBefore = (await log.settle(), log.actions.length);
  await page.waitForTimeout(2_000); // quan sát âm tính: không có hành động nào được gửi khi auto TẮT
  await log.settle();
  expect(log.actions.length, 'auto TẮT: không tự gửi hành động').toBe(sentBefore);
  await playManualTurn(page);

  // Bật lại bằng 13 lần bấm (lẻ) ⇒ BẬT.
  await waitForPlayerInput(page);
  for (let i = 0; i < 13; i++) await toggle.click({ delay: 0 });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await setFastSpeed(page);
  const result = screen(page, 'result');
  await expect(async () => {
    await dismissCoach(page);
    const skip = page.getByTestId('skip-playback');
    if (await skip.isVisible().catch(() => false)) await skip.click({ timeout: 500 }).catch(() => undefined);
    await expect(result).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 120_000, intervals: [150] });
  await log.settle();
  expectNoDuplicateSeq(log);
  await errors.expectClean();
});

test('D: đổi tốc độ + bỏ qua diễn biến dồn dập → trận kết thúc bình thường', async ({ page }) => {
  const { errors, log } = await setup(page);
  await setAuto(page, true);
  const speed = page.getByTestId('speed-toggle');
  const result = screen(page, 'result');
  await expect(async () => {
    await dismissCoach(page);
    if (await speed.isVisible().catch(() => false)) await speed.click({ timeout: 300 }).catch(() => undefined);
    const skip = page.getByTestId('skip-playback');
    if (await skip.isVisible().catch(() => false)) {
      await skip.click({ timeout: 300 }).catch(() => undefined);
      await skip.click({ timeout: 300 }).catch(() => undefined);
    }
    await expect(result).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 150_000, intervals: [60] });
  await expect(page.getByTestId('result-outcome')).toHaveAttribute('data-outcome', /^(victory|defeat|draw)$/);
  const api = await apiFor(page);
  try {
    await expect.poll(async () => (await api.sync(), api.view.activeBattleId)).toBeNull();
  } finally {
    await api.dispose();
  }
  await log.settle();
  expectNoDuplicateSeq(log);
  await errors.expectClean();
});

test('E: bấm đúp Xuất kích → chỉ một trận được tạo', async ({ page }) => {
  const errors = await watchErrors(page);
  const log = new RequestLog(page);
  await registerToFormation(page);
  const start = page.getByTestId('formation-start');
  await start.click({ clickCount: 2 }).catch(() => undefined);
  await start.click({ timeout: 300 }).catch(() => undefined);
  await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
  await expect(commandPanel(page)).toBeVisible();
  await log.settle();
  const ok = log.starts.filter((s) => s.status === 202);
  expect(ok, 'đúng một POST /api/battles 202').toHaveLength(1);
  for (const extra of log.starts.filter((s) => s.status !== 202)) {
    expect(extra.status).toBe(409);
    expect(extra.code).toBe('battleInProgress');
  }
  await expect(page.getByTestId('dialog')).toHaveCount(0);
  const api = await apiFor(page);
  try {
    expect(api.view.activeBattleId).not.toBeNull();
  } finally {
    await api.dispose();
  }
  await dismissCoach(page);
  await setAuto(page, false);
  await playManualTurn(page);
  await errors.expectClean();
});

test('F: rời màn giữa lúc auto → auto không đánh ngoài màn trận; quay lại chạy tiếp', async ({ page }) => {
  const { errors, log } = await setup(page);
  await setAuto(page, true);
  await expect.poll(async () => (await log.settle(), log.accepted.length)).toBeGreaterThanOrEqual(1);
  await gotoHash(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
  await expect(page.getByTestId('hub-continue-battle')).toBeVisible();
  // Cho phép các yêu cầu đang bay hạ cánh, rồi đếm trong ~2 giây.
  await page.waitForTimeout(500);
  await log.settle();
  const settled = log.actions.length;
  await page.waitForTimeout(2_000); // quan sát âm tính
  await log.settle();
  expect(log.actions.length, 'ngoài màn trận auto không được gửi hành động').toBe(settled);

  await page.getByTestId('hub-continue-battle').click();
  await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
  await autoPlayToResult(page);
  await log.settle();
  expect(log.actions.length).toBeGreaterThan(settled);
  expectNoDuplicateSeq(log);
  await errors.expectClean();
});
