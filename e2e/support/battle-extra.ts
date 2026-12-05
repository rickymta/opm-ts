/** Trợ giúp riêng cho các spec thua/thưởng/bấm dồn: gom lỗi trang, theo dõi request hành động, dựng trận z1s1. */
import { expect } from '@playwright/test';
import type { Page, Response } from '@playwright/test';
import { dismissCoach, passOnboarding, registerViaUi, screen, setAuto } from './app';
import type { Credentials } from './app';

export interface PageErrors {
  /** Lỗi JS chưa bắt + `console.error` (đã lọc). */
  list: string[];
  /** Bộ lọc: bỏ qua `Failed to load resource` (lỗi tải tài nguyên/HTTP 4xx do cố ý bấm dồn, vd 409). */
  expectClean(): Promise<void>;
}

/**
 * Gom lỗi: `pageerror` + `console` mức error. Bộ lọc: bỏ dòng "Failed to load resource" (Chrome ghi mọi
 * phản hồi HTTP 4xx như 409 staleSeq cố ý) — các phản hồi này được kiểm riêng qua `ActionLog`.
 * Đồng thời cài bộ quan sát DOM: nếu `toast` hoặc `conn-banner` từng xuất hiện thì `expectClean` thất bại.
 * Phải gọi TRƯỚC khi điều hướng.
 */
export async function watchErrors(page: Page): Promise<PageErrors> {
  const list: string[] = [];
  page.on('pageerror', (e) => list.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (text.startsWith('Failed to load resource')) return;
    list.push(`console.error: ${text}`);
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __bad?: string[] };
    w.__bad = [];
    const scan = (): void => {
      for (const id of ['toast', 'conn-banner']) {
        if (document.querySelector(`[data-testid="${id}"]`) && !w.__bad?.includes(id)) w.__bad?.push(id);
      }
    };
    new MutationObserver(scan).observe(document, { childList: true, subtree: true });
  });
  return {
    list,
    async expectClean() {
      const bad = await page.evaluate(() => (window as unknown as { __bad?: string[] }).__bad ?? []);
      expect(list, 'lỗi trang (pageerror/console.error)').toEqual([]);
      expect(bad, 'không được thấy toast lỗi / conn-banner').toEqual([]);
    },
  };
}

export interface ActionRecord {
  status: number;
  code: string | null;
  body: { expectedSeq?: number; auto?: boolean; skillId?: string; targetSlot?: number; [k: string]: unknown };
}

/** Theo dõi mọi `POST /api/battles/*\/actions` và `POST /api/battles`. */
export class RequestLog {
  readonly actions: ActionRecord[] = [];
  readonly starts: { status: number; code: string | null }[] = [];
  private readonly pending: Promise<void>[] = [];

  constructor(page: Page) {
    page.on('response', (res: Response) => {
      const req = res.request();
      if (req.method() !== 'POST') return;
      const url = new URL(res.url());
      const isAction = /^\/api\/battles\/[^/]+\/actions$/.test(url.pathname);
      const isStart = url.pathname === '/api/battles';
      if (!isAction && !isStart) return;
      this.pending.push(
        (async () => {
          let code: string | null = null;
          try {
            const data = (await res.json()) as { code?: string };
            code = data.code ?? null;
          } catch {
            code = null;
          }
          if (isStart) {
            this.starts.push({ status: res.status(), code });
          } else {
            let body: ActionRecord['body'] = {};
            try {
              body = JSON.parse(req.postData() ?? '{}') as ActionRecord['body'];
            } catch {
              body = {};
            }
            this.actions.push({ status: res.status(), code, body });
          }
        })(),
      );
    });
  }

  async settle(): Promise<void> {
    await Promise.all(this.pending);
  }

  get accepted(): ActionRecord[] {
    return this.actions.filter((a) => a.status === 202);
  }
}

/** Không có hai hành động 202 trùng `expectedSeq`. */
export function expectNoDuplicateSeq(log: RequestLog): void {
  const seqs = log.accepted.map((a) => a.body.expectedSeq);
  expect(new Set(seqs).size, `hành động 202 trùng expectedSeq: ${JSON.stringify(seqs)}`).toBe(seqs.length);
}

/** Đăng ký → Mở đầu → Bố trí z1s1 (chưa xuất kích). */
export async function registerToFormation(page: Page): Promise<Credentials> {
  const creds = await registerViaUi(page);
  await passOnboarding(page);
  await expect(screen(page, 'formation')).toBeVisible();
  await expect(page).toHaveURL(/#\/formation\/stage\/z1s1$/);
  return creds;
}

/** Bấm Xuất kích và chờ vào màn trận; tắt auto nếu cần. */
export async function enterBattle(page: Page, auto = false): Promise<void> {
  await page.getByTestId('formation-start').click();
  await expect(screen(page, 'battle')).toBeVisible({ timeout: 30_000 });
  await dismissCoach(page);
  await setAuto(page, auto);
}

/** Chọn kỹ năng dùng được đầu tiên và đích đầu tiên tới pha `pending`. Trả `{ skill, slot }` (slot null nếu không cần đích). */
export async function selectToPending(page: Page): Promise<{ skillTestId: string; slot: string | null }> {
  const skill = page.locator('[data-testid^="skill-"][data-usable="true"]').first();
  await expect(skill).toBeVisible();
  const skillTestId = (await skill.getAttribute('data-testid')) ?? '';
  await skill.click();
  const panel = page.getByTestId('command-panel');
  await expect(panel).not.toHaveAttribute('data-phase', 'idle');
  let slot: string | null = null;
  if ((await panel.getAttribute('data-phase')) === 'targeting') {
    const cell = page.locator('[data-testid^="cell-"][data-targetable]').first();
    slot = await cell.getAttribute('data-slot');
    await cell.click();
  }
  await expect(panel).toHaveAttribute('data-phase', 'pending');
  return { skillTestId, slot };
}
