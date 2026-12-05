import { expect, test } from '@playwright/test';
import { ApiSession } from './support/api';
import { gotoHash, loginViaUi, newCredentials, screen } from './support/app';

test('Foosha: Coby di chuyển, camera bám theo và biển chỉ đường mở đúng màn', async ({ page }) => {
  const credentials = newCredentials('harbor');
  const api = await ApiSession.register(credentials.username, credentials.password);
  try {
    await api.skipTutorial();
  } finally {
    await api.dispose();
  }

  await loginViaUi(page, credentials);
  await gotoHash(page, '#/');
  const harbor = page.getByTestId('harbor-promenade');
  const avatar = harbor.getByTestId('harbor-coby');
  const idle = avatar.locator('.mt-promenade__idle');
  const run = avatar.locator('.mt-promenade__run');
  const view = harbor.locator('.mt-promenade__viewport');

  await expect(harbor).toContainText('Làng cối xay gió Foosha');
  await expect(harbor.getByRole('combobox')).toHaveCount(0);
  await expect(avatar).toContainText('Coby');
  await expect(idle).toBeVisible();
  await expect(idle).toHaveCSS('animation-name', 'mt-promenade-breathe');
  await expect(run).toBeHidden();
  await expect.poll(() => idle.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const initialScroll = await view.evaluate((element) => element.scrollLeft);
  expect(initialScroll).toBeGreaterThan(0);
  await harbor.getByRole('button', { name: 'Chạy sang trái' }).click();
  await expect(avatar).toHaveAttribute('data-running', 'true');
  await expect(run).toHaveCSS('animation-name', 'mt-promenade-run');
  await expect(avatar).toHaveAttribute('data-running', 'false');
  await expect(avatar).toHaveAttribute('data-facing', 'left');
  await expect(run).toBeHidden();
  await expect(idle).toBeVisible();
  await expect(avatar.locator('.mt-promenade__sprite')).toHaveCSS('transform', 'none');
  await expect(idle).toHaveCSS('animation-name', 'mt-promenade-breathe');
  expect(await view.evaluate((element) => element.scrollLeft)).toBeLessThan(initialScroll);

  const beforeKey = await view.evaluate((element) => element.scrollLeft);
  await harbor.getByRole('button', { name: 'Chạy sang phải' }).press('ArrowRight');
  await expect(avatar).toHaveAttribute('data-running', 'false');
  await expect(avatar).toHaveAttribute('data-facing', 'right');
  expect(await view.evaluate((element) => element.scrollLeft)).toBeGreaterThan(beforeKey);

  for (const [action, name] of [['attack', 'Đánh thường'], ['skill', 'Dùng kỹ năng']]) {
    const clip = avatar.locator(`[data-clip="${action}"]`);
    await expect.poll(() => clip.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await harbor.getByRole('button', { name, exact: true }).click();
    await expect(avatar).toHaveAttribute('data-action', action);
    await expect(clip).toBeVisible();
    await expect(clip).toHaveCSS('animation-name', 'mt-promenade-action');
    await expect(idle).toBeHidden();
    await expect(idle).toBeVisible();
    await expect(clip).toBeHidden();
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await harbor.getByRole('button', { name: 'Chạy sang phải' }).click();
  await expect(avatar).toHaveAttribute('data-running', 'false');
  await expect(idle).toBeVisible();
  await expect(idle).toHaveCSS('animation-name', 'none');
  await harbor.getByRole('button', { name: 'Dùng kỹ năng' }).click();
  await expect(avatar.locator('[data-clip="skill"]')).toHaveCSS('animation-name', 'mt-promenade-impact');
  await expect(idle).toBeVisible();
  const destination = harbor.getByRole('link', { name: 'Đấu trường' });
  await destination.click();
  await expect(screen(page, 'arena')).toBeVisible();
});

test('Sảnh: chọn nhân vật — mở hộp chọn, xem thử, huỷ giữ nguyên, xác nhận đổi nhân vật và nhớ sau khi tải lại', async ({ page }) => {
  const credentials = newCredentials('picker');
  const api = await ApiSession.register(credentials.username, credentials.password);
  try {
    await api.skipTutorial();
  } finally {
    await api.dispose();
  }
  await loginViaUi(page, credentials);
  await gotoHash(page, '#/');
  const avatar = page.getByTestId('harbor-promenade').getByTestId('harbor-coby');
  await expect(avatar).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  const before = await avatar.getAttribute('data-character');
  expect(before, 'harbor-coby có data-character').toBeTruthy();

  const picker = page.getByTestId('hub-character-picker');
  const cards = page.locator('[data-testid^="hub-character-"][data-character-id]');
  const pickable = async (): Promise<string> => {
    const ids = await cards.evaluateAll((els) =>
      els.filter((el) => el.getAttribute('aria-disabled') !== 'true').map((el) => el.getAttribute('data-character-id') ?? ''),
    );
    const other = ids.find((id) => id !== before);
    if (!other) throw new Error(`Không có nhân vật khác chọn được (có: ${ids.join(', ')})`);
    return other;
  };

  // Huỷ: chọn thử rồi huỷ thì nhân vật không đổi.
  await page.getByTestId('hub-avatar').click();
  await expect(picker).toBeVisible();
  await expect(page.getByTestId('hub-character-preview')).toBeVisible();
  await expect(page.getByTestId('hub-character-confirm')).toHaveAttribute('disabled', '');
  const next = await pickable();
  await page.getByTestId(`hub-character-${next}`).click();
  await expect(page.getByTestId(`hub-character-${next}`)).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('hub-character-play-idle').click();
  await expect(page.getByTestId('hub-character-confirm')).toBeEnabled();
  await page.getByTestId('hub-character-cancel').click();
  await expect(picker).toBeHidden();
  await expect(avatar).toHaveAttribute('data-character', before ?? '');

  // Phím Esc cũng đóng hộp mà không đổi.
  await page.getByTestId('hub-avatar').click();
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(avatar).toHaveAttribute('data-character', before ?? '');

  // Xác nhận: đổi ngay và nhớ sau khi tải lại (localStorage theo tài khoản).
  await page.getByTestId('hub-avatar').click();
  await page.getByTestId(`hub-character-${next}`).click();
  await page.getByTestId('hub-character-confirm').click();
  await expect(picker).toBeHidden();
  await expect(avatar).toHaveAttribute('data-character', next);
  await page.reload();
  await expect(page.getByTestId('harbor-promenade').getByTestId('harbor-coby')).toHaveAttribute('data-character', next);
});
