import { describe, expect, it, vi } from 'vitest';
import { ApiFailure } from './transport';
import { createCommands } from './commands';
import { createHttp } from './http';

function setup(respond: (url: string, init: RequestInit) => Response | Promise<Response>, token: string | null = 'tok') {
  const calls: { url: string; init: RequestInit }[] = [];
  const onUnauthorized = vi.fn();
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond(String(url), init ?? {});
  }) as typeof fetch;
  const http = createHttp({ fetchImpl, getToken: () => token, onUnauthorized });
  return { http, calls, onUnauthorized };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function failure(p: Promise<unknown>): Promise<ApiFailure> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiFailure);
    return e as ApiFailure;
  }
  throw new Error('expected rejection');
}

describe('onboarding commands', () => {
  it('hit the right paths with the right body', async () => {
    const { http, calls } = setup(() => new Response(null, { status: 202 }));
    const commands = createCommands(http);
    await commands.onboardingCommonSeen();
    await commands.chooseFaction('pirate');
    await commands.onboardingMentorSeen();
    expect(calls.map((c) => [c.init.method, c.url.replace(/^.*(?=\/api)/, '')])).toEqual([
      ['POST', '/api/onboarding/common-seen'],
      ['POST', '/api/onboarding/faction'],
      ['POST', '/api/onboarding/mentor-seen'],
    ]);
    expect(calls[0]!.init.body).toBeUndefined();
    expect(calls[1]!.init.body).toBe('{"faction":"pirate"}');
    expect(calls[2]!.init.body).toBeUndefined();
  });
});

describe('http', () => {
  it('sends bearer token and JSON body', async () => {
    const { http, calls } = setup(() => json({ a: 1 }));
    const res = await http.request<{ a: number }>('POST', '/api/x', { b: 2 });
    expect(res).toEqual({ a: 1 });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok');
    expect(headers['Content-Type']).toBe('application/json');
    expect(calls[0]!.init.body).toBe('{"b":2}');
    expect(calls[0]!.init.method).toBe('POST');
  });

  it('auth:false omits Authorization', async () => {
    const { http, calls } = setup(() => json({}));
    await http.request('GET', '/api/content', undefined, { auth: false });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it('202 with empty body resolves undefined', async () => {
    const { http } = setup(() => new Response(null, { status: 202 }));
    await expect(http.request('POST', '/api/session/sync')).resolves.toBeUndefined();
  });

  it('maps ApiError body', async () => {
    const { http } = setup(() => json({ code: 'notEnoughMaterials', detail: 'd' }, 400));
    const f = await failure(http.request('POST', '/x'));
    expect(f.code).toBe('notEnoughMaterials');
    expect(f.status).toBe(400);
    expect(f.error?.detail).toBe('d');
  });

  it.each([
    [400, 'validation'],
    [401, 'unauthorized'],
    [403, 'locked'],
    [404, 'notFound'],
    [409, 'internal'],
    [429, 'rateLimited'],
    [502, 'network'],
    [503, 'network'],
    [504, 'network'],
    [500, 'internal'],
    [418, 'internal'],
  ])('status %i without body → %s', async (status, code) => {
    const { http } = setup(() => new Response('', { status }));
    const f = await failure(http.request('GET', '/x', undefined, { auth: false }));
    expect(f.code).toBe(code);
    expect(f.error).toBeNull();
  });

  it('fetch throwing → network', async () => {
    const { http } = setup(() => {
      throw new TypeError('offline');
    });
    const f = await failure(http.request('GET', '/x'));
    expect(f.code).toBe('network');
    expect(f.status).toBe(0);
  });

  it('invalid JSON success body → network', async () => {
    const { http } = setup(() => new Response('<html>', { status: 200 }));
    expect((await failure(http.request('GET', '/x'))).code).toBe('network');
  });

  it('401 calls onUnauthorized except invalidCredentials or auth:false', async () => {
    const a = setup(() => json({ code: 'unauthorized' }, 401));
    await failure(a.http.request('POST', '/x'));
    expect(a.onUnauthorized).toHaveBeenCalledTimes(1);

    const b = setup(() => json({ code: 'invalidCredentials' }, 401));
    expect((await failure(b.http.request('POST', '/api/auth/login', {}))).code).toBe('invalidCredentials');
    expect(b.onUnauthorized).not.toHaveBeenCalled();

    const c = setup(() => json({ code: 'unauthorized' }, 401));
    await failure(c.http.request('POST', '/x', {}, { auth: false }));
    expect(c.onUnauthorized).not.toHaveBeenCalled();
  });
});
