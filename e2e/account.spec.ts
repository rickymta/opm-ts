import { expect, test } from '@playwright/test';
import { ApiSession } from './support/api';
import {
  apiFor,
  goHub,
  gotoHash,
  newCredentials,
  openLogin,
  registerViaUi,
  openHubProgress,
  resourceValue,
  screen,
  switchToRegister,
} from './support/app';

async function authInStorage(page: import('@playwright/test').Page): Promise<string | null> {
  return page.evaluate(() => window.localStorage.getItem('tch.auth'));
}

test.describe('tài khoản', () => {
  test('sai mật khẩu → lỗi, vẫn ở màn đăng nhập, không có phiên', async ({ page }) => {
    const creds = newCredentials();
    const api = await ApiSession.register(creds.username, creds.password);
    await api.dispose();
    await openLogin(page);
    await page.getByTestId('login-username').fill(creds.username);
    await page.getByTestId('login-password').fill(`${creds.password}-sai`);
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toBeVisible();
    await expect(page.getByTestId('login-error')).toHaveAttribute('role', 'alert');
    await expect(screen(page, 'login')).toBeVisible();
    expect(await authInStorage(page)).toBeNull();
  });

  test('tên trùng khi đăng ký → lỗi, vẫn ở màn đăng nhập', async ({ page }) => {
    const creds = newCredentials();
    const api = await ApiSession.register(creds.username, creds.password);
    await api.dispose();
    await openLogin(page);
    await switchToRegister(page);
    await page.getByTestId('login-username').fill(creds.username);
    await page.getByTestId('login-password').fill('MatKhau-hop-le-123');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toBeVisible();
    await expect(screen(page, 'login')).toBeVisible();
    expect(await authInStorage(page)).toBeNull();
  });

  test('kiểm tra sơ bộ phía client: tên/mật khẩu quá ngắn không gửi request', async ({ page }) => {
    const registerRequests: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/api/auth/register')) registerRequests.push(req.url());
    });
    await openLogin(page);
    await switchToRegister(page);

    await page.getByTestId('login-username').fill('ab');
    await page.getByTestId('login-password').fill('MatKhau-hop-le-123');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toBeVisible();

    await page.getByTestId('login-username').fill(newCredentials().username);
    await page.getByTestId('login-password').fill('12345');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toBeVisible();

    await expect(screen(page, 'login')).toBeVisible();
    // Chờ một nhịp mạng để chắc chắn không có request nào bị trễ.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));
    expect(registerRequests).toEqual([]);
  });

  test('thuộc tính autocomplete theo chế độ', async ({ page }) => {
    await openLogin(page);
    await expect(page.getByTestId('login-username')).toHaveAttribute('autocomplete', 'username');
    await expect(page.getByTestId('login-password')).toHaveAttribute('autocomplete', 'current-password');
    await switchToRegister(page);
    await expect(page.getByTestId('login-username')).toHaveAttribute('autocomplete', 'username');
    await expect(page.getByTestId('login-password')).toHaveAttribute('autocomplete', 'new-password');
  });

  test('đăng xuất rồi đăng nhập lại thấy đúng tiến độ; mật khẩu không bị lưu', async ({ page }) => {
    const creds = await registerViaUi(page);
    const api = await apiFor(page);
    let materials: number;
    let tokens: number;
    let deLevel: number;
    try {
      await api.skipTutorial();
      await api.playAuto('stage', 'z1s1');
      await api.levelUp('de_chan');
      materials = api.view.profile.resources.materials;
      tokens = api.view.profile.resources.tokens;
      deLevel = api.view.profile.roster['de_chan']?.level ?? 0;
      expect(deLevel).toBeGreaterThan(1);
    } finally {
      await api.dispose();
    }

    await page.reload();
    await expect(screen(page, 'login')).toBeHidden();
    await gotoHash(page, '#/settings');
    await expect(screen(page, 'settings')).toBeVisible();
    await page.getByTestId('setting-logout').click();
    await expect(screen(page, 'login')).toBeVisible();
    expect(await authInStorage(page)).toBeNull();

    await page.getByTestId('login-username').fill(creds.username);
    await page.getByTestId('login-password').fill(creds.password);
    await page.getByTestId('login-submit').click();
    // Đăng nhập giữ nguyên route hiện tại (#/settings); hồ sơ cũ không bị đưa vào Mở đầu.
    await expect(screen(page, 'login')).toBeHidden();
    await expect(screen(page, 'intro')).toBeHidden();
    await goHub(page);
    // Desktop (sân khấu): tiến độ ở tab "Hải trình" của hub.
    await openHubProgress(page);
    await expect(page.getByTestId('hub-progress')).toContainText('1');
    await expect.poll(() => resourceValue(page, 'materials')).toBe(materials);
    await expect.poll(() => resourceValue(page, 'tokens')).toBe(tokens);

    await gotoHash(page, '#/roster/de_chan');
    await expect(screen(page, 'hero')).toBeVisible();
    await expect(page.getByTestId('hero-level')).toContainText(String(deLevel));

    const stored = await page.evaluate(() => JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage }));
    expect(stored).not.toContain(creds.password);
  });
});
