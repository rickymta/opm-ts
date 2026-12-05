/**
 * Bàn phím (chỉ desktop): mọi thao tác đang kiểm đều chỉ dùng `page.keyboard.press`.
 * Phần dẫn tới màn cần kiểm (đăng ký, vào trận) có thể dùng chuột/API.
 */
import { expect, test } from '@playwright/test';
import type { Page, Request } from '@playwright/test';
import { apiFor, commandPanel, deploy, gotoHash, passOnboarding, registerViaUi, screen, waitForPlayerInput } from './support/app';
import { activeTestId, expectVisibleFocus, tabUntil } from './support/journey';

/** Nhấn mũi tên tới khi ô `cell-ally-<slot>`/`cell-enemy-<slot>` (testid) được focus (đi theo hình học). */
async function arrowToCell(page: Page, testId: string): Promise<void> {
  for (let i = 0; i < 24; i++) {
    const delta = await page.evaluate((target) => {
      const active = document.activeElement;
      const dest = document.querySelector(`[data-testid="${target}"]`);
      if (!active || !dest) return null;
      if (active === dest) return { done: true, dx: 0, dy: 0 };
      const a = active.getBoundingClientRect();
      const b = dest.getBoundingClientRect();
      return { done: false, dx: b.left + b.width / 2 - (a.left + a.width / 2), dy: b.top + b.height / 2 - (a.top + a.height / 2) };
    }, testId);
    if (!delta) throw new Error(`Không tìm thấy ô ${testId} hoặc chưa có focus`);
    if (delta.done) return;
    const horizontal = Math.abs(delta.dx) >= Math.abs(delta.dy) && Math.abs(delta.dx) > 4;
    const key = horizontal ? (delta.dx > 0 ? 'ArrowRight' : 'ArrowLeft') : delta.dy > 0 ? 'ArrowDown' : 'ArrowUp';
    await page.keyboard.press(key);
  }
  throw new Error(`Không tới được ô ${testId} bằng mũi tên`);
}

test('A: một lượt trong trận chỉ bằng bàn phím (chọn kỹ năng → đích → xác nhận, Esc huỷ)', async ({ page }) => {
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.patchSettings({ autoBattle: false });
    await passOnboarding(page);
    await deploy(page);
    await waitForPlayerInput(page);

    const panel = commandPanel(page);
    await expect(panel).toHaveAttribute('data-phase', 'idle');

    // Kỹ năng dùng được đầu tiên → phím số tương ứng.
    const skills = page.locator('[data-skill-btn]');
    const count = await skills.count();
    let index = -1;
    for (let i = 0; i < count; i++) {
      if ((await skills.nth(i).getAttribute('data-usable')) === 'true') {
        index = i;
        break;
      }
    }
    expect(index, 'phải có ít nhất một kỹ năng dùng được').toBeGreaterThanOrEqual(0);
    const skillTestId = (await skills.nth(index).getAttribute('data-testid')) ?? '';
    const skillId = skillTestId.replace(/^skill-/, '');

    // Esc huỷ lựa chọn.
    await page.keyboard.press(String(index + 1));
    await expect(panel).not.toHaveAttribute('data-phase', 'idle');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveAttribute('data-phase', 'idle');

    // Chọn lại, đi tới đích bằng Tab + mũi tên.
    await page.keyboard.press(String(index + 1));
    await expect(panel).not.toHaveAttribute('data-phase', 'idle');
    if ((await panel.getAttribute('data-phase')) === 'targeting') {
      await tabUntil(page, '[data-slot-cell]', { max: 40 });
      await expectVisibleFocus(page);
      // mũi tên tới một ô đích hợp lệ (đi lần lượt các ô đích được đánh dấu)
      const targets = await page.locator('[data-slot-cell][data-targetable]').evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-testid') ?? ''),
      );
      expect(targets.length, 'phải có ô đích').toBeGreaterThan(0);
      await arrowToCell(page, targets[0] ?? '');
      await expect(page.locator(`[data-testid="${targets[0]}"]`)).toHaveAttribute('data-targetable', '');
      await expectVisibleFocus(page);
      await page.keyboard.press('Enter');
    }
    await expect(panel).toHaveAttribute('data-phase', 'pending');

    // Enter xác nhận → POST …/actions 202 mang đúng skillId.
    const sent = new Promise<Request>((resolve) => {
      page.on('request', (req) => {
        if (req.method() === 'POST' && /\/api\/battles\/[^/]+\/actions$/.test(req.url())) resolve(req);
      });
    });
    const responded = page.waitForResponse((r) => r.request().method() === 'POST' && /\/actions$/.test(r.url()));
    await page.keyboard.press('Enter');
    const req = await sent;
    const body = req.postDataJSON() as { skillId?: string; auto?: boolean };
    expect(body.skillId).toBe(skillId);
    expect((await responded).status()).toBe(202);
    // Trận tiếp tục: bảng lệnh khoá rồi (lượt địch / diễn biến) hoặc vòng sau; không kẹt ở pending.
    await expect(panel).not.toHaveAttribute('data-phase', 'pending');
  } finally {
    await api.dispose();
  }
});

test('B: đổi đội hình chỉ bằng bàn phím + chọn chính sách', async ({ page }) => {
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.skipTutorial();
    await api.playAuto('stage', 'z1s1');
    await expect.poll(() => api.view.profile.roster['canh_vit'] !== undefined).toBe(true);
    await gotoHash(page, '#/formation/stage/z1s2');
    await expect(screen(page, 'formation')).toBeVisible();

    // Bản đồ tên → id nhân vật (từ băng dự bị) để đọc lưới.
    const benchIds = await page.locator('[data-testid^="bench-"]').evaluateAll((els) =>
      els.map((el) => ({ id: el.getAttribute('data-hero') ?? '', name: el.querySelector('.mt-formation__benchname')?.textContent ?? '' })),
    );
    expect(benchIds.length).toBeGreaterThanOrEqual(4);
    const nameToId = new Map(benchIds.map((b) => [b.name, b.id]));
    const readGrid = async (): Promise<(string | null)[]> => {
      const names = await page.locator('[data-testid^="formation-slot-"]').evaluateAll((els) =>
        els.map((el) => ({
          n: Number((el.getAttribute('data-testid') ?? '').replace('formation-slot-', '')),
          name: el.classList.contains('mt-formation__cell--empty') ? null : el.querySelector('.mt-formation__name')?.textContent ?? null,
        })),
      );
      const out: (string | null)[] = [null, null, null, null, null, null];
      for (const { n, name } of names) out[n] = name === null ? null : nameToId.get(name) ?? `?${name}`;
      return out;
    };
    const serverGrid = async (): Promise<(string | null)[]> => {
      await api.sync();
      return [...api.view.profile.formations.campaign];
    };

    const count = page.getByTestId('formation-count');
    const countNow = async (): Promise<number> => Number(((await count.innerText()).match(/(\d+)\s*\//) ?? [])[1]);
    const bench = page.getByTestId('bench-canh_vit');
    await expect(bench).toHaveAttribute('data-placed', 'false');
    const before = await countNow();
    expect(before, 'phải còn ô trống').toBeLessThan(6);

    // 1) Tab tới thẻ băng dự bị → Enter chọn.
    await page.locator('main, body').first().evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await tabUntil(page, '[data-testid="bench-canh_vit"]', { max: 120 });
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    await expect(bench).toHaveAttribute('aria-pressed', 'true');

    // 2) Shift+Tab về lưới ta, mũi tên tới một ô trống, Enter đặt.
    await tabUntil(page, '[data-testid^="cell-ally-"]', { shift: true, max: 40 });
    await expectVisibleFocus(page);
    const emptyCell = await page.locator('[data-testid^="cell-ally-"][data-empty]').first().getAttribute('data-testid');
    expect(emptyCell, 'phải có ô trống').not.toBeNull();
    await arrowToCell(page, emptyCell ?? '');
    await page.keyboard.press('Enter');
    await expect(bench).toHaveAttribute('data-placed', 'true');
    await expect(bench).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(countNow).toBe(before + 1);
    await expect.poll(async () => (await serverGrid()).filter((x) => x !== null).length).toBe(before + 1);
    expect(await serverGrid()).toContain('canh_vit');

    // 3) Đổi chỗ hai ô có người: chọn ô A (Enter), mũi tên sang ô B, Enter.
    const gridBefore = await readGrid();
    const occupied = gridBefore.flatMap((id, n) => (id !== null ? [n] : []));
    expect(occupied.length).toBeGreaterThanOrEqual(2);
    const [a, b] = [occupied[0] ?? 0, occupied[1] ?? 1];
    await arrowToCell(page, `cell-ally-${a}`);
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cell-ally-${a}`)).toHaveAttribute('aria-pressed', 'true');
    await arrowToCell(page, `cell-ally-${b}`);
    await page.keyboard.press('Enter');
    await expect.poll(readGrid).toEqual(gridBefore.map((id, n) => (n === a ? gridBefore[b] ?? null : n === b ? gridBefore[a] ?? null : id)));
    await expect.poll(serverGrid).toEqual(await readGrid());

    // 4) Delete trên ô có người → gỡ, focus vẫn trong lưới.
    const gridSwapped = await readGrid();
    const victim = gridSwapped.findIndex((id) => id !== null);
    const countBeforeDelete = await countNow();
    await arrowToCell(page, `cell-ally-${victim}`);
    await page.keyboard.press('Delete');
    await expect.poll(countNow).toBe(countBeforeDelete - 1);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.matches('[data-slot-cell]') === true), { message: 'focus phải còn trong lưới' })
      .toBe(true);
    await expectVisibleFocus(page);
    await expect.poll(async () => (await serverGrid()).filter((x) => x !== null).length).toBe(countBeforeDelete - 1);

    // 5) Esc bỏ chọn.
    const stillOccupied = (await readGrid()).findIndex((id) => id !== null);
    await arrowToCell(page, `cell-ally-${stillOccupied}`);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cell-ally-${stillOccupied}`)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(`cell-ally-${stillOccupied}`)).toHaveAttribute('aria-pressed', 'false');

    // 6) Lệnh Thuyền Trưởng nằm trong bảng nổi (popover) đóng: Tab tới nút `formation-policy-toggle` (cụm trái, đứng TRƯỚC lưới
    //    trong DOM nên đi ngược bằng Shift+Tab), Enter mở; rồi Tab tới radio, mũi tên đổi aria-checked.
    await expect(page.getByTestId('policy-reserve')).toBeHidden();
    await tabUntil(page, '[data-testid="formation-policy-toggle"]', { shift: true, max: 60 });
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('policy-reserve')).toBeVisible();
    await tabUntil(page, '[data-testid^="policy-"]', { max: 10 });
    await expectVisibleFocus(page);
    const current = (await activeTestId(page)) ?? '';
    const other = current === 'policy-reserve' ? 'policy-fortify' : 'policy-reserve';
    await expect(page.getByTestId(current)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId(other)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId(current)).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId(current)).toHaveAttribute('aria-checked', 'true');
  } finally {
    await api.dispose();
  }
});

/** Gom `max` điểm dừng Tab liên tiếp, mỗi điểm ghi `data-testid` (hoặc lớp / tên thẻ khi không có testid). */
async function recordTabStops(page: Page, max: number, key: 'Tab' | 'Shift+Tab'): Promise<string[]> {
  const stops: string[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(key);
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        if (!el) return 'null';
        return el.getAttribute('data-testid') ?? (el.className ? `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}` : el.tagName.toLowerCase());
      }),
    );
  }
  return stops;
}

test('C0: thứ tự focus của khung cảnh (SceneFrame) — cụm đầu cảnh (tắt tiếng → Cài đặt → [về bến] → quay lại) rồi mới tới nội dung', async ({ page }) => {
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.skipTutorial();
    // Mọi màn ngoài hub / bố trí / trận dùng SceneFrame (không còn thanh trên Shell): kiểm khung ở Thuỷ thủ đoàn.
    await gotoHash(page, '#/roster');
    await expect(screen(page, 'roster')).toBeVisible();
    await expect(page.getByTestId('topbar')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('main-content');

    // Từ vùng chính (`#main-content`) Tab xuôi: cụm đầu cảnh đứng TRƯỚC thân cảnh trong DOM.
    const stops = await recordTabStops(page, 8, 'Tab');
    const header = ['mute-toggle', 'nav-settings', 'nav-hub', 'scene-back'].filter((id) => stops.includes(id));
    expect(header, 'cụm đầu cảnh có tắt tiếng, Cài đặt và nút quay lại').toEqual(expect.arrayContaining(['mute-toggle', 'nav-settings', 'scene-back']));
    expect(stops.filter((id) => header.includes(id)), 'thứ tự cụm đầu cảnh').toEqual(header);
    const lastHeader = Math.max(...header.map((id) => stops.indexOf(id)));
    // Ngay sau cụm đầu cảnh là điểm dừng của thân cảnh (không quay lại nút khung).
    const afterHeader = stops[lastHeader + 1] ?? '';
    expect(afterHeader.length, `có điểm dừng thân cảnh sau cụm đầu cảnh, các điểm dừng: ${stops.join(' → ')}`).toBeGreaterThan(0);
    expect(['mute-toggle', 'nav-settings', 'nav-hub', 'scene-back'], 'điểm dừng kế tiếp nằm trong thân cảnh').not.toContain(afterHeader);
    expect(lastHeader, 'cụm đầu cảnh đứng trước (3 điểm dừng đầu)').toBeLessThanOrEqual(3);
    // Mỗi nút của cụm đầu cảnh có viền focus nhìn thấy.
    for (const id of [...header].reverse()) {
      await tabUntil(page, `[data-testid="${id}"]`, { shift: true, max: 12 });
      await expectVisibleFocus(page);
    }
  } finally {
    await api.dispose();
  }
});

test('C0b: cảnh sân khấu ở hub — không có khung Shell; Tab đi qua tab Hải trình, bốn lối vào, tắt tiếng, Cài đặt, mỗi điểm dừng có viền focus', async ({ page }) => {
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.skipTutorial();
    await gotoHash(page, '#/');
    await expect(screen(page, 'hub')).toBeVisible();
    await expect(page.getByTestId('topbar')).toHaveCount(0);
    await expect(page.getByTestId('nav-hub')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('main-content');

    const required = ['hub-voyage', 'hub-shortcut-formation', 'hub-shortcut-roster', 'hub-shortcut-contracts', 'hub-shortcut-campaign', 'mute-toggle', 'nav-settings'];
    const stops: string[] = [];
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      const id = (await activeTestId(page)) ?? '';
      stops.push(id);
      // Mỗi điểm dừng bấm được của cảnh phải có viền focus nhìn thấy.
      if (required.includes(id)) await expectVisibleFocus(page);
    }
    for (const id of required) expect(stops, `Tab phải đi qua ${id}`).toContain(id);
    // Thứ tự: bảng nhiệm vụ / hải trình đứng trước các lối vào.
    expect(stops.indexOf('hub-voyage')).toBeLessThan(stops.indexOf('hub-shortcut-formation'));
  } finally {
    await api.dispose();
  }
});

test('C: điều hướng chính, nút màn roving tabindex, Esc đóng chi tiết, Cài đặt + hộp thoại bằng bàn phím', async ({ page }) => {
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.skipTutorial();
    await gotoHash(page, '#/');
    await expect(screen(page, 'hub')).toBeVisible();

    // Trạm (cảnh sân khấu: không có thanh nav) → Hải đồ bằng ô lối vào `hub-shortcut-campaign`.
    await page.locator('body').evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await tabUntil(page, '[data-testid="hub-shortcut-campaign"]', { max: 60 });
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    await expect(screen(page, 'campaign')).toBeVisible();

    // Mỗi khu có đúng MỘT điểm dừng Tab trong tuyến nút màn (roving tabindex).
    // Cảnh Hải đồ chỉ dựng khu đang mở → bấm tab từng khu rồi kiểm; kết thúc ở khu 1 (khu có `stage-node-z1s1`).
    const zoneIds = ['vuon_noi', 'vanh_dai', 'ben_day_neo'];
    for (const zoneId of zoneIds) {
      await page.getByTestId(`zone-tab-${zoneId}`).click();
      await expect(
        page.getByTestId(`zone-${zoneId}`).locator('a[data-testid^="stage-node-"][tabindex="0"]'),
        `khu ${zoneId}: một điểm dừng Tab`,
      ).toHaveCount(1);
    }

    // Tab tới nút màn đầu tiên của khu 1; ←/→ đổi nút trong khu; Enter mở chi tiết.
    await tabUntil(page, '[data-testid^="stage-node-"]', { max: 60 });
    await expectVisibleFocus(page);
    const first = (await activeTestId(page)) ?? '';
    expect(first).toBe('stage-node-z1s1');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeTestId(page)).toBe('stage-node-z1s2');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeTestId(page)).toBe('stage-node-z1s3');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => activeTestId(page)).toBe('stage-node-z1s2');
    await expect(page.getByTestId('zone-ben_day_neo').locator('a[data-testid^="stage-node-"][tabindex="0"]')).toHaveCount(1);
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.url()).toMatch(/#\/campaign\/z1s2$/);
    const detail = page.getByTestId('stage-detail');
    await expect(detail).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.activeElement;
          const box = document.querySelector('[data-testid="stage-detail"]');
          return !!el && !!box && box.contains(el);
        }),
      )
      .toBe(true);

    // Esc đóng chi tiết → về #/campaign, focus trả về nút màn.
    await page.keyboard.press('Escape');
    await expect.poll(() => page.url()).toMatch(/#\/campaign$/);
    await expect(detail).toHaveCount(0);
    await expect.poll(() => activeTestId(page)).toBe('stage-node-z1s2');

    // Cài đặt: Shift+Tab ngược tới nút Cài đặt trên thanh trên → Enter.
    await tabUntil(page, '[data-testid="nav-settings"]', { shift: true, max: 80 });
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    await expect(screen(page, 'settings')).toBeVisible();
    await expect(page.getByTestId('nav-settings')).toHaveAttribute('aria-current', 'page');

    // Hộp đặt lại (vào từ nav-settings) bẫy focus.
    await page.locator('body').evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await tabUntil(page, '[data-testid="setting-reset"]', { max: 80 });
    await expectVisibleFocus(page);
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const insideDialog = (): Promise<boolean> =>
      page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return !!d && !!document.activeElement && d.contains(document.activeElement);
      });
    await expect.poll(insideDialog).toBe(true);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      expect(await insideDialog(), `Tab lần ${i + 1} không được thoát hộp thoại`).toBe(true);
    }
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(await insideDialog(), `Shift+Tab lần ${i + 1} không được thoát hộp thoại`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(() => activeTestId(page)).toBe('setting-reset');

    // Hồ sơ không bị đặt lại.
    await api.sync();
    expect(api.view.profile.tutorial).toBe('done');
  } finally {
    await api.dispose();
  }
});

// Phím số chọn kỹ năng phải đưa focus vào ô đích đầu tiên; Esc về idle trả focus về nút kỹ năng.
test('A2: phím số chuyển focus vào ô đích đầu tiên; Esc trả focus về nút kỹ năng', async ({ page }) => {
  await registerViaUi(page);
  const api = await apiFor(page);
  try {
    await api.patchSettings({ autoBattle: false });
    await passOnboarding(page);
    await deploy(page);
    await waitForPlayerInput(page);
    const first = page.locator('[data-skill-btn][data-usable="true"]').first();
    const skillTestId = (await first.getAttribute('data-testid')) ?? '';
    const index = await page.locator('[data-skill-btn]').evaluateAll((els, id) => els.findIndex((el) => el.getAttribute('data-testid') === id), skillTestId);
    await page.keyboard.press(String(index + 1));
    await expect(commandPanel(page)).toHaveAttribute('data-phase', 'targeting');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.matches('[data-slot-cell][data-targetable]') === true))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(commandPanel(page)).toHaveAttribute('data-phase', 'idle');
    await expect.poll(() => activeTestId(page)).toBe(skillTestId);
    await expectVisibleFocus(page);
  } finally {
    await api.dispose();
  }
});
