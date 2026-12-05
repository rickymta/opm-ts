import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import type { FactionId } from '../src/contracts/profile';
import { ApiSession } from './support/api';
import { expectNoHorizontalScroll, expectTapTarget, gotoHash, loginViaUi, newCredentials, screen } from './support/app';
import type { Credentials } from './support/app';

const IMAGES = ['idle', 'run', 'attack', 'skill', 'skill-fx'];

const actorLeft = (locator: Locator) => locator.evaluate((element) => Number.parseFloat((element as HTMLElement).style.left));

async function createProfile(prefix: string, faction: FactionId | null, clearedFirstStage = false): Promise<Credentials> {
  const credentials = newCredentials(prefix);
  const api = await ApiSession.register(credentials.username, credentials.password);
  try {
    await api.skipTutorial({ faction });
    if (clearedFirstStage) {
      await api.playAuto('stage', 'z1s1');
      await api.sync();
    }
  } finally {
    await api.dispose();
  }
  return credentials;
}

test('Thao trường: Akainu có đủ bốn trạng thái, đúng luật chuyển trạng thái', async ({ page }) => {
  const credentials = await createProfile('drill', 'marine');
  await loginViaUi(page, credentials);

  // Lối vào từ tổng quan (phe Hải quân).
  await gotoHash(page, '#/');
  await page.getByTestId('hub-drill-link').click();
  await expect(screen(page, 'drill')).toBeVisible();
  await expect(page).toHaveTitle(/Thao trường Hải quân/);

  const drill = screen(page, 'drill');
  const avatar = drill.getByTestId('drill-akainu');
  const idle = avatar.getByTestId('drill-idle');
  const run = avatar.getByTestId('drill-run');
  const fx = avatar.getByTestId('drill-fx');
  const sprite = avatar.locator('.mt-drill__sprite');
  const view = drill.locator('.mt-drill__viewport');
  const status = drill.getByTestId('drill-status');
  const left = drill.getByRole('button', { name: 'Chạy sang trái' });
  const right = drill.getByRole('button', { name: 'Chạy sang phải' });
  const scroll = () => view.evaluate((element) => element.scrollLeft);

  // Cả năm ảnh tải được.
  for (const name of IMAGES) {
    const image = page.locator(`img[src$="art/akainu-${name}.webp"]`);
    await expect.poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth), { message: name }).toBeGreaterThan(0);
  }

  // Idle: chính diện, thở, các lớp khác ẩn.
  await expect(avatar).toHaveAttribute('data-state', 'idle');
  await expect(status).toContainText('Đứng thở');
  await expect(idle).toBeVisible();
  await expect(idle).toHaveCSS('animation-name', 'mt-drill-breathe');
  await expect(run).toBeHidden();
  await expect(fx).toBeHidden();
  await expect(sprite).toHaveCSS('transform', 'none');
  const world = await drill.locator('.mt-drill__world').boundingBox();
  const frame = await view.boundingBox();
  expect(world!.width).toBeGreaterThan(frame!.width);

  // Chạy sang trái: lật, camera đổi, status đổi, dừng thì về chính diện.
  const startScroll = await scroll();
  await left.click();
  await expect(avatar).toHaveAttribute('data-running', 'true');
  await expect(avatar).toHaveAttribute('data-state', 'run');
  await expect(status).toContainText('Đang chạy');
  await expect(run).toBeVisible();
  await expect(run).toHaveCSS('animation-name', 'mt-drill-run');
  await expect(idle).toBeHidden();
  await expect(sprite).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)');
  await expect(avatar).toHaveAttribute('data-running', 'false');
  await expect(avatar).toHaveAttribute('data-facing', 'left');
  await expect(avatar).toHaveAttribute('data-state', 'idle');
  await expect(run).toBeHidden();
  await expect(idle).toBeVisible();
  await expect(sprite).toHaveCSS('transform', 'none');
  expect(await scroll()).toBeLessThan(startScroll);

  // Chạy sang phải bằng phím mũi tên.
  const beforeKey = await scroll();
  await page.keyboard.press('ArrowRight');
  await expect(avatar).toHaveAttribute('data-facing', 'right');
  await expect(avatar).toHaveAttribute('data-running', 'false');
  expect(await scroll()).toBeGreaterThan(beforeKey);

  // Bấm vào sân phía TRÁI nhân vật: quay trái và vị trí giảm.
  const beforeClick = await actorLeft(avatar);
  const box = (await avatar.boundingBox())!;
  const ground = drill.getByTestId('drill-world');
  const worldBox = (await ground.boundingBox())!;
  await ground.click({ position: { x: box.x + box.width / 2 - worldBox.x - 120, y: 20 } });
  await expect(avatar).toHaveAttribute('data-facing', 'left');
  await expect(avatar).toHaveAttribute('data-running', 'false');
  expect(await actorLeft(avatar)).toBeLessThan(beforeClick);

  // Hai đòn one-shot, rồi về idle.
  for (const [action, name] of [['attack', 'Đánh thường'], ['skill', 'Kỹ năng dung nham']] as const) {
    const clip = avatar.locator(`[data-clip="${action}"]`);
    await drill.getByRole('button', { name, exact: true }).click();
    await expect(avatar).toHaveAttribute('data-action', action);
    await expect(avatar).toHaveAttribute('data-state', action);
    await expect(clip).toBeVisible();
    await expect(clip).toHaveCSS('animation-name', 'mt-drill-action');
    await expect(idle).toBeHidden();
    if (action === 'skill') {
      await expect(fx).toBeVisible();
      await expect(fx).toHaveCSS('animation-name', 'mt-drill-action');
    } else {
      await expect(fx).toBeHidden();
    }
    await expect(avatar).not.toHaveAttribute('data-action', /.+/);
    await expect(avatar).toHaveAttribute('data-state', 'idle');
    await expect(idle).toBeVisible();
    await expect(clip).toBeHidden();
    await expect(fx).toBeHidden();
  }

  // Công tắc lớp dung nham: tắt thì lớp fx không hiện.
  const fxSwitch = drill.getByRole('switch', { name: /Lớp dung nham/ });
  await expect(fxSwitch).toHaveAttribute('aria-checked', 'true');
  await fxSwitch.click();
  await expect(fxSwitch).toHaveAttribute('aria-checked', 'false');
  // Tắt fx → bấm kỹ năng → bật fx giữa chừng; mọi thao tác và lần đọc nằm trong MỘT evaluate để không phụ thuộc độ trễ của runner.
  const midToggle = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="drill-akainu"]')!;
    const fxImg = root.querySelector('[data-testid="drill-fx"]')!;
    const clipImg = root.querySelector('[data-clip="skill"]')!;
    const skill = document.querySelector<HTMLElement>('[data-testid="drill-skill"]')!;
    const toggle = document.querySelector<HTMLElement>('[data-testid="drill-toggle-fx"]')!;
    skill.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const hiddenWhileOff = getComputedStyle(fxImg).visibility === 'hidden';
    await new Promise((resolve) => setTimeout(resolve, 400));
    toggle.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return {
      active: root.getAttribute('data-action'),
      hiddenWhileOff,
      visibleAfter: getComputedStyle(fxImg).visibility === 'visible',
      fx: getComputedStyle(fxImg).transform,
      clip: getComputedStyle(clipImg).transform,
    };
  });
  expect(midToggle.active, 'kỹ năng vẫn đang phát lúc bật fx').toBe('skill');
  expect(midToggle.hiddenWhileOff).toBe(true);
  expect(midToggle.visibleAfter).toBe(true);
  expect(midToggle.fx).toBe(midToggle.clip);
  expect(midToggle.clip).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
  await expect(fxSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(avatar).not.toHaveAttribute('data-action', /.+/);

  // Công tắc nền tương phản: nền phẳng, cảnh tự vẽ ẩn.
  const contrast = drill.getByRole('switch', { name: /Nền tương phản/ });
  await contrast.click();
  await expect(contrast).toHaveAttribute('aria-checked', 'true');
  await expect(drill.locator('.mt-drill__scenery')).toBeHidden();
  await expect(drill.getByTestId('drill-world')).toHaveCSS('background-color', 'rgb(25, 211, 138)');
  await contrast.click();
  await expect(drill.locator('.mt-drill__scenery')).toBeVisible();

  // Di chuyển giữa lúc phát đòn thì huỷ đòn.
  await drill.getByRole('button', { name: 'Kỹ năng dung nham', exact: true }).click();
  await expect(avatar).toHaveAttribute('data-action', 'skill');
  await left.click();
  await expect(avatar).not.toHaveAttribute('data-action', /.+/, { timeout: 300 });
  await expect(avatar).toHaveAttribute('data-state', 'run');
  await expect(avatar.locator('[data-clip="skill"]')).toBeHidden();
  await expect(fx).toBeHidden();
  await expect(avatar).toHaveAttribute('data-running', 'false');

  // Bắt đầu đòn thì dừng chạy.
  await right.click();
  await expect(avatar).toHaveAttribute('data-running', 'true');
  await drill.getByRole('button', { name: 'Đánh thường', exact: true }).click();
  await expect(avatar).toHaveAttribute('data-running', 'false');
  await expect(avatar).toHaveAttribute('data-state', 'attack');
  const frozenAt = await actorLeft(avatar);
  await page.waitForTimeout(250);
  expect(await actorLeft(avatar)).toBe(frozenAt);
  await expect(avatar).toHaveAttribute('data-state', 'idle');
  expect(await actorLeft(avatar)).toBe(frozenAt);

  // Vùng chạm và bố cục.
  for (const control of [left, right, drill.getByTestId('drill-attack'), drill.getByTestId('drill-skill'), fxSwitch, contrast]) {
    await expectTapTarget(control);
  }
  await expectNoHorizontalScroll(page);

  // Giảm chuyển động (media): nhảy tới đích ngay, tắt thở, giữ khung impact.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(idle).toHaveCSS('animation-name', 'none');
  await expectReducedBehaviour(avatar, 'left');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(idle).toHaveCSS('animation-name', 'mt-drill-breathe');

  // Giảm chuyển động (cài đặt của game): thuộc tính trên html.
  await page.evaluate(() => {
    document.documentElement.dataset.motion = 'reduced';
  });
  await expect(idle).toHaveCSS('animation-name', 'none');
  await expectReducedBehaviour(avatar, 'right');
});

/** Khung impact: ô 3 của attack = translate(-75%, 0), ô 5 của skill = translate(-25%, -50%) trên sheet 400% × 200%. */
async function expectReducedBehaviour(avatar: Locator, direction: 'left' | 'right'): Promise<void> {
  const page = avatar.page();
  const drill = screen(page, 'drill');
  const before = await actorLeft(avatar);
  await drill.getByRole('button', { name: direction === 'left' ? 'Chạy sang trái' : 'Chạy sang phải' }).click();
  // Nhảy tới đích ngay: vị trí đổi và không bao giờ vào trạng thái chạy.
  const jumped = await avatar.evaluate((element) => ({ left: Number.parseFloat((element as HTMLElement).style.left), running: element.getAttribute('data-running') }));
  if (direction === 'left') expect(jumped.left).toBeLessThan(before);
  else expect(jumped.left).toBeGreaterThan(before);
  expect(jumped.running).toBe('false');

  for (const [action, name, frame] of [['attack', 'Đánh thường', 3], ['skill', 'Kỹ năng dung nham', 5]] as const) {
    await drill.getByRole('button', { name, exact: true }).click();
    const sample = await avatar.evaluate((element, id) => {
      const clip = element.querySelector(`[data-clip="${id}"]`)!;
      const fxImg = element.querySelector('[data-testid="drill-fx"]')!;
      const read = (node: Element) => ({ name: getComputedStyle(node).animationName, transform: getComputedStyle(node).transform });
      return { clip: read(clip), fx: id === 'skill' ? read(fxImg) : null, w: (clip as HTMLElement).offsetWidth, h: (clip as HTMLElement).offsetHeight };
    }, action);
    // Ô `frame` (0-based, lưới 4 × 2): dịch -(col × cell) và -(row × cell), cell = w / 4.
    const cell = sample.w / 4;
    const col = frame % 4;
    const row = Math.floor(frame / 4);
    const expected = [-col * cell, -row * (sample.h / 2)];
    const parse = (transform: string): number[] => transform.replace(/^matrix\(|\)$/g, '').split(',').map(Number);
    expect(sample.clip.name).toBe('mt-drill-impact');
    const clipMatrix = parse(sample.clip.transform);
    expect(clipMatrix.slice(0, 4)).toEqual([1, 0, 0, 1]);
    expect(Math.abs(clipMatrix[4]! - expected[0]!), JSON.stringify(sample)).toBeLessThan(1);
    expect(Math.abs(clipMatrix[5]! - expected[1]!), JSON.stringify(sample)).toBeLessThan(1);
    if (sample.fx) {
      expect(sample.fx.name).toBe('mt-drill-impact');
      expect(sample.fx.transform).toBe(sample.clip.transform);
    }
    await expect(avatar).not.toHaveAttribute('data-action', /.+/);
  }
}

test('Thao trường: đòn tự kết thúc bằng timer dự phòng và idle vẫn hiện khi ảnh đòn lỗi', async ({ page }) => {
  const credentials = await createProfile('drillimg', 'marine');
  await page.route('**/art/akainu-attack.webp', (route) => route.abort());
  await loginViaUi(page, credentials);
  await gotoHash(page, '#/drill');
  // Chặn animation thật: `animationend` sẽ không bao giờ tới, chỉ còn timer dự phòng.
  await page.addStyleTag({ content: '[data-clip]{animation:none!important}' });
  const avatar = screen(page, 'drill').getByTestId('drill-akainu');
  const idle = avatar.getByTestId('drill-idle');
  await expect(avatar).toHaveAttribute('data-state', 'idle');
  await page.getByTestId('drill-attack').click();
  await expect(avatar).toHaveAttribute('data-action', 'attack');
  // Ảnh đòn lỗi: idle vẫn hiện làm nền dự phòng trong lúc "phát đòn".
  await expect(idle).toBeVisible();
  // Thời lượng 720 ms + 120 ms dự phòng: hết trong 1,5 s.
  await expect(avatar).not.toHaveAttribute('data-action', /.+/, { timeout: 1_500 });
  await expect(avatar).toHaveAttribute('data-state', 'idle');
  // Điều khiển không kẹt: đòn khác vẫn phát được.
  await page.getByTestId('drill-skill').click();
  await expect(avatar).toHaveAttribute('data-action', 'skill');
  await expect(avatar).not.toHaveAttribute('data-action', /.+/, { timeout: 2_500 });
});

test('Thao trường: hồ sơ Hải quân thấy lối vào ở tổng quan, hồ sơ phe khác hoặc chưa chọn phe thì không', async ({ page }) => {
  test.setTimeout(240_000);
  const pirate = await createProfile('drillp', 'pirate');
  await loginViaUi(page, pirate);
  await gotoHash(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
  await expect(page.getByTestId('harbor-promenade')).toBeVisible();
  await expect(page.getByTestId('hub-drill-link')).toHaveCount(0);
  // Gõ thẳng URL vẫn mở được vì là màn thử.
  await gotoHash(page, '#/drill');
  await expect(screen(page, 'drill')).toBeVisible();

  const undecided = await createProfile('drilln', null, true);
  await page.evaluate(() => window.localStorage.clear());
  await loginViaUi(page, undecided);
  await gotoHash(page, '#/');
  await expect(screen(page, 'hub')).toBeVisible();
  await expect(page.getByTestId('hub-choose-faction')).toBeVisible();
  await expect(page.getByTestId('hub-drill-link')).toHaveCount(0);
});
