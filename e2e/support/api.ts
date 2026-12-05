/**
 * Trình điều khiển API cho E2E: nói chuyện THẲNG với server thật bằng HTTP (lệnh) + SignalR
 * (trạng thái) theo hợp đồng `src/contracts/api.ts`, dùng token của chính tài khoản thử.
 * Dùng để TĂNG TỐC phần giữa của các hành trình dài (đánh auto, nâng cấp, ký hợp đồng) và để
 * đối chiếu hồ sơ; các bước cần kiểm giao diện vẫn đi qua UI thật.
 */
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import type { HubConnection } from '@microsoft/signalr';
import type {
  ApiError,
  AuthResponse,
  BattleEnded,
  BattleUpdate,
  ContentCatalog,
  ProfileView,
} from '../../src/contracts/api';
import type { PolicyId } from '../../src/contracts/battle';
import type { GuildDonationTier, GuildView, CreateGuildRequest, GuildSettingsPatch } from '../../src/contracts/guild';
import type { HeroId, StageId } from '../../src/contracts/content';
import type { BattleMode, BattleReport, FactionId, FormationSlots } from '../../src/contracts/profile';

export const API_URL = process.env.TCH_API_URL ?? 'http://localhost:5080';

export interface HttpResult<T = unknown> {
  status: number;
  data: T | null;
}

export async function http<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<HttpResult<T>> {
  const res = await fetch(API_URL + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: T | null = null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

let catalogCache: Promise<ContentCatalog> | null = null;

export function getCatalog(): Promise<ContentCatalog> {
  catalogCache ??= http<ContentCatalog>('GET', '/api/content').then((r) => {
    if (r.status !== 200 || !r.data) throw new Error(`GET /api/content → ${r.status}`);
    return r.data;
  });
  return catalogCache;
}

/** Tên tài khoản thử ngẫu nhiên, hợp lệ theo luật 3–20 ký tự [A-Za-z0-9_]. */
export function randomUsername(prefix = 'e2e'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36).slice(-5);
  return `${prefix}_${stamp}${rand}`.slice(0, 20);
}

/** Mật khẩu thử sinh trong test (≥ 8 ký tự). */
export function randomPassword(): string {
  return `Pw-${Math.random().toString(36).slice(2, 12)}-${Date.now().toString(36)}`;
}

export interface AutoBattleOutcome {
  report: BattleReport;
  actions: number;
}

export interface PlayOptions {
  slots?: FormationSlots;
  policy?: PolicyId;
}

/** Một phiên API + hub của MỘT tài khoản thử. Nhớ `dispose()` khi xong. */
export class ApiSession {
  profile: ProfileView | null = null;
  battle: BattleUpdate | null = null;
  ended: BattleEnded | null = null;
  /** Bản mới nhất của `guildUpdated` (null tới khi `guildSync`/`session/sync` đẩy về). */
  guild: GuildView | null = null;
  /** Thời điểm (ms) các lệnh Bang Hội đã gửi trong 60 s qua — để né giới hạn 30 lệnh/phút/người (429). */
  private readonly guildSent: number[] = [];

  private readonly waiters = new Set<() => void>();

  private constructor(
    readonly token: string,
    readonly catalog: ContentCatalog,
    private readonly hub: HubConnection,
  ) {}

  /** Mở hub bằng token có sẵn (vd. lấy từ `localStorage['tch.auth']` của trang) rồi đồng bộ hồ sơ. */
  static async connect(token: string): Promise<ApiSession> {
    const catalog = await getCatalog();
    const hub = new HubConnectionBuilder()
      .withUrl(`${API_URL}/hubs/game`, { accessTokenFactory: () => token })
      .configureLogging(LogLevel.Error)
      .build();
    const session = new ApiSession(token, catalog, hub);
    hub.on('profileUpdated', (view: ProfileView) => {
      session.profile = view;
      session.wake();
    });
    hub.on('guildUpdated', (view: GuildView) => {
      session.guild = view;
      session.wake();
    });
    hub.on('battleUpdated', (update: BattleUpdate) => {
      session.battle = update;
      session.wake();
    });
    hub.on('battleEnded', (ended: BattleEnded) => {
      session.ended = ended;
      session.wake();
    });
    await hub.start();
    await session.sync();
    return session;
  }

  /** Đăng ký tài khoản mới bằng API rồi mở phiên. */
  static async register(username = randomUsername(), password = randomPassword()): Promise<ApiSession> {
    const res = await http<AuthResponse>('POST', '/api/auth/register', { username, password });
    if (res.status !== 200 || !res.data) throw new Error(`register → ${res.status} ${JSON.stringify(res.data)}`);
    return ApiSession.connect(res.data.token);
  }

  async dispose(): Promise<void> {
    await this.hub.stop().catch(() => undefined);
  }

  private wake(): void {
    for (const waiter of [...this.waiters]) waiter();
  }

  /** Chờ tới khi `predicate()` đúng (được đánh thức bởi mỗi thông điệp hub; có kiểm định kỳ). */
  async until(predicate: () => boolean, what: string, timeoutMs = 15_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error(`Hết thời gian chờ: ${what}`);
      await new Promise<void>((resolve) => {
        const done = (): void => {
          this.waiters.delete(done);
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(done, 250);
        this.waiters.add(done);
      });
    }
  }

  get view(): ProfileView {
    if (!this.profile) throw new Error('Chưa có hồ sơ (chưa sync)');
    return this.profile;
  }

  private async command(method: string, path: string, body?: unknown): Promise<HttpResult<ApiError>> {
    return http<ApiError>(method, path, body, this.token);
  }

  /** Gửi lệnh, đòi 202 (ném lỗi kèm thân phản hồi nếu khác). */
  private async must(method: string, path: string, body?: unknown): Promise<void> {
    const res = await this.command(method, path, body);
    if (res.status !== 202) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(res.data)}`);
  }

  async sync(): Promise<void> {
    this.profile = null;
    await this.must('POST', '/api/session/sync');
    await this.until(() => this.profile !== null, 'profileUpdated sau sync');
  }

  /**
   * Đồng hồ thử của server (docs/DAC-TA-TRAM-TIEP-TE.md 0.6): lệch giờ RIÊNG tài khoản này rồi đồng bộ để
   * trang (cùng tài khoản) và phiên API nhận `profileUpdated` mới. Server phải chạy ở Development/Testing.
   */
  async advanceClock(ms: number): Promise<void> {
    const before = this.profile?.serverNow ?? null;
    const res = await http<{ offsetMs: number; serverNow: string }>('POST', '/api/test/clock/advance', { ms }, this.token);
    if (res.status === 404) throw new Error('Server chưa bật TestClock (chạy API ở Development)');
    if (res.status !== 200) throw new Error(`POST /api/test/clock/advance → ${res.status} ${JSON.stringify(res.data)}`);
    await this.sync();
    await this.until(() => this.view.serverNow !== before, 'serverNow đổi sau advanceClock');
  }

  /** `POST /api/supply/collect` (không chờ hồ sơ; dùng để kiểm mã lỗi). */
  async collectSupply(): Promise<HttpResult<ApiError>> {
    return this.command('POST', '/api/supply/collect');
  }

  /** `POST /api/supply/daily`. */
  async claimSupplyDaily(): Promise<HttpResult<ApiError>> {
    return this.command('POST', '/api/supply/daily');
  }

  // ── Bang Hội (docs/DAC-TA-BANG-HOI.md mục 4) ──
  /** Giữ ≤ 25 lệnh bang / 60 s cho tài khoản này (server chặn lệnh hành động 30/phút/người, đọc 60/phút, bằng 429). */
  private async guildPace(): Promise<void> {
    for (;;) {
      const now = Date.now();
      while (this.guildSent.length > 0 && now - (this.guildSent[0] ?? 0) > 60_000) this.guildSent.shift();
      if (this.guildSent.length < 25) break;
      await new Promise<void>((resolve) => setTimeout(resolve, 1_000));
    }
    this.guildSent.push(Date.now());
  }

  private async guildCommand(method: string, path: string, body?: unknown): Promise<HttpResult<ApiError>> {
    await this.guildPace();
    return this.command(method, path, body);
  }

  get guildView(): GuildView {
    if (!this.guild) throw new Error('Chưa có guildUpdated (chưa guildSync)');
    return this.guild;
  }

  /** Chờ tới khi `predicate(guildView)` đúng (đánh thức bởi mọi thông điệp hub). */
  async untilGuild(predicate: (view: GuildView) => boolean, what: string, timeoutMs = 15_000): Promise<void> {
    await this.until(() => this.guild !== null && predicate(this.guild), what, timeoutMs);
  }

  /** `POST /api/guild/sync` rồi chờ `guildUpdated`. */
  async guildSync(): Promise<GuildView> {
    this.guild = null;
    const res = await this.guildCommand('POST', '/api/guild/sync');
    if (res.status !== 202) throw new Error(`guild/sync → ${res.status} ${JSON.stringify(res.data)}`);
    await this.until(() => this.guild !== null, 'guildUpdated sau guildSync');
    return this.guildView;
  }

  /** Lập bang bằng API; ném lỗi nếu không 202; chờ view có `hall`. */
  async createGuild(request: CreateGuildRequest): Promise<GuildView> {
    const res = await this.guildCommand('POST', '/api/guilds', request);
    if (res.status !== 202) throw new Error(`createGuild → ${res.status} ${JSON.stringify(res.data)}`);
    await this.untilGuild((v) => v.hall !== null, 'guildUpdated có hall sau lập bang');
    return this.guildView;
  }

  /** Trả mã HTTP (để kiểm lỗi); thành công thì chờ view có `hall` của bang đó. */
  async joinGuild(guildId: string): Promise<HttpResult<ApiError>> {
    const res = await this.guildCommand('POST', `/api/guilds/${guildId}/join`);
    if (res.status === 202) await this.untilGuild((v) => v.personal.guildId === guildId && v.hall !== null, 'đã vào bang');
    return res;
  }

  async donate(tier: GuildDonationTier): Promise<HttpResult<ApiError>> {
    return this.guildCommand('POST', '/api/guild/donate', { tier });
  }

  /** Đánh boss (tự sinh `requestId`); trả `requestId` cùng kết quả HTTP. */
  async raid(requestId: string = crypto.randomUUID()): Promise<{ requestId: string; res: HttpResult<ApiError> }> {
    const res = await this.guildCommand('POST', '/api/guild/boss/raid', { requestId });
    return { requestId, res };
  }

  async claimGuildQuest(questId: string): Promise<HttpResult<ApiError>> {
    return this.guildCommand('POST', `/api/guild/quests/${questId}/claim`);
  }

  async leaveGuild(): Promise<HttpResult<ApiError>> {
    return this.guildCommand('POST', '/api/guild/leave');
  }

  async disbandGuild(): Promise<HttpResult<ApiError>> {
    return this.guildCommand('POST', '/api/guild/disband', { confirm: true });
  }

  async patchGuild(patch: GuildSettingsPatch): Promise<HttpResult<ApiError>> {
    return this.guildCommand('PATCH', '/api/guild/settings', patch);
  }

  async guildMemberAction(action: 'promote' | 'demote' | 'kick' | 'transfer', userId: string): Promise<HttpResult<ApiError>> {
    return this.guildCommand('POST', `/api/guild/members/${userId}/${action}`);
  }

  /** `PATCH /api/settings` (vd. tắt `autoBattle` còn bật từ trận trước) và chờ hồ sơ phản ánh. */
  async patchSettings(patch: Partial<ProfileView['profile']['settings']>): Promise<void> {
    await this.must('PATCH', '/api/settings', patch);
    await this.until(
      () =>
        (Object.keys(patch) as (keyof typeof patch)[]).every(
          (key) => this.view.profile.settings[key] === patch[key],
        ),
      'cài đặt đã lưu',
    );
  }

  // ── Mở đầu tân thủ theo phe ──
  async onboardingCommonSeen(): Promise<void> {
    await this.must('POST', '/api/onboarding/common-seen');
    await this.until(() => this.view.profile.onboarding !== 'common', 'onboarding rời bước common');
  }

  /** Lưu phe (chỉ khi chưa có phe; gửi lại đúng phe đã lưu vẫn 202). Trả mã HTTP + thân lỗi. */
  async chooseFaction(faction: FactionId): Promise<HttpResult<ApiError>> {
    const res = await this.command('POST', '/api/onboarding/faction', { faction });
    if (res.status === 202) await this.until(() => this.view.profile.faction === faction, `đã lưu phe ${faction}`);
    return res;
  }

  async onboardingMentorSeen(): Promise<void> {
    await this.must('POST', '/api/onboarding/mentor-seen');
    await this.until(() => this.view.profile.onboarding !== 'mentor', 'onboarding rời bước mentor');
  }

  /** Đi hết phần mở đầu bằng API (common → chọn phe → mentor → done). Hồ sơ đã có phe thì giữ phe đó. */
  async finishOnboarding(faction: FactionId = 'marine'): Promise<void> {
    if (this.view.profile.onboarding === 'common') await this.onboardingCommonSeen();
    if (this.view.profile.faction === null) {
      const res = await this.chooseFaction(faction);
      if (res.status !== 202) throw new Error(`chooseFaction → ${res.status} ${JSON.stringify(res.data)}`);
    }
    if (this.view.profile.onboarding === 'mentor') await this.onboardingMentorSeen();
    await this.until(() => this.view.profile.onboarding === 'done', 'onboarding = done');
  }

  /**
   * Bỏ qua hướng dẫn. Mặc định đi hết phần mở đầu trước (chọn phe `faction`) để hồ sơ không bị đưa
   * về màn Mở đầu; truyền `{ faction: null }` để GIỮ hồ sơ chưa chọn phe (server đặt onboarding = 'faction').
   */
  async skipTutorial(options: { faction?: FactionId | null } = {}): Promise<void> {
    const faction = options.faction === undefined ? 'marine' : options.faction;
    if (faction !== null) await this.finishOnboarding(faction);
    if (this.view.profile.tutorial === 'done') return;
    await this.must('POST', '/api/tutorial/skip');
    await this.until(() => this.view.profile.tutorial === 'done', 'tutorial = done');
  }

  async levelUp(heroId: HeroId): Promise<void> {
    const before = this.view.profile.roster[heroId]?.level ?? 0;
    await this.must('POST', `/api/roster/${heroId}/level-up`);
    await this.until(() => (this.view.profile.roster[heroId]?.level ?? 0) > before, `lên cấp ${heroId}`);
  }

  async setFormation(kind: 'campaign' | 'arena', slots: FormationSlots): Promise<void> {
    await this.must('PUT', `/api/formations/${kind}`, { slots });
    await this.until(
      () => JSON.stringify(this.view.profile.formations[kind]) === JSON.stringify(slots),
      `đội hình ${kind} đã lưu`,
    );
  }

  async signContract(contractId: string): Promise<void> {
    await this.must('POST', `/api/contracts/${contractId}/sign`);
    await this.until(() => this.view.profile.contracts.includes(contractId), `đã ký ${contractId}`);
  }

  /** Ký mọi hợp đồng đang mở mà đủ Thẻ Điều Phối. */
  async signAffordableContracts(): Promise<string[]> {
    const signed: string[] = [];
    for (const id of [...this.view.derived.availableContractIds]) {
      const def = this.catalog.contracts.find((c) => c.id === id);
      if (!def || this.view.profile.resources.tokens < def.costTokens) continue;
      await this.signContract(id);
      signed.push(id);
    }
    return signed;
  }

  /** Nâng đều: lặp lại việc nâng nhân vật cấp thấp nhất còn nâng được (theo `derived.levelUp` của server). */
  async upgradeEvenly(maxSteps = 200): Promise<number> {
    let steps = 0;
    for (; steps < maxSteps; steps++) {
      const candidates = (Object.keys(this.view.derived.levelUp) as HeroId[])
        .filter((id) => this.view.derived.levelUp[id]?.ok === true)
        .sort((a, b) => (this.view.profile.roster[a]?.level ?? 0) - (this.view.profile.roster[b]?.level ?? 0));
      const next = candidates[0];
      if (!next) break;
      await this.levelUp(next);
    }
    return steps;
  }

  /** Đội hình đơn giản: tối đa `limit` nhân vật cấp cao nhất, xếp theo `recommendedRow`. */
  suggestSlots(limit = 6): FormationSlots {
    const roster = this.view.profile.roster;
    const heroes = this.catalog.heroes
      .filter((hero) => roster[hero.id] !== undefined)
      .sort((a, b) => (roster[b.id]?.level ?? 0) - (roster[a.id]?.level ?? 0))
      .slice(0, limit);
    const slots: FormationSlots = [null, null, null, null, null, null];
    const front = [1, 0, 2];
    const back = [4, 3, 5];
    for (const hero of heroes) {
      const order = hero.recommendedRow === 'front' ? [...front, ...back] : [...back, ...front];
      const free = order.find((index) => slots[index] === null);
      if (free !== undefined) slots[free] = hero.id;
    }
    return slots;
  }

  /** Bắt đầu một trận (không đánh). Trả mã HTTP + thân lỗi nếu bị từ chối. */
  async startBattle(mode: BattleMode, contentId: string, options: PlayOptions = {}): Promise<HttpResult<ApiError>> {
    this.battle = null;
    this.ended = null;
    const res = await this.command('POST', '/api/battles', {
      mode,
      contentId,
      slots: options.slots ?? this.suggestSlots(mode === 'arena' ? 3 : 6),
      policy: options.policy ?? 'reserve',
    });
    if (res.status === 202) await this.until(() => this.battle !== null, 'battleUpdated mở trận');
    return res;
  }

  /** Gửi tối đa `maxActions` hành động auto cho trận đang mở; dừng khi trận kết thúc. */
  async autoActions(maxActions = 10_000): Promise<number> {
    let sent = 0;
    while (!this.ended && sent < maxActions) {
      const current = this.battle;
      if (!current) throw new Error('Không có trận đang mở');
      const seq = current.seq;
      const res = await this.command('POST', `/api/battles/${current.battleId}/actions`, {
        expectedSeq: seq,
        auto: true,
      });
      if (res.status !== 202) {
        if (this.ended) break;
        // staleSeq: một kết nối khác (trang đang mở, auto của UI) vừa đi trước — chờ bản cập nhật rồi thử lại.
        if (res.data?.code === 'staleSeq') {
          await this.until(() => this.ended !== null || this.battle?.seq !== seq, 'bản cập nhật sau staleSeq');
          continue;
        }
        throw new Error(`action → ${res.status} ${JSON.stringify(res.data)}`);
      }
      await this.until(() => this.ended !== null || this.battle?.seq !== seq, 'battleUpdated sau hành động');
      sent++;
    }
    return sent;
  }

  /** Đánh trọn một trận bằng auto của server; trả báo cáo trận. */
  async playAuto(mode: BattleMode, contentId: string, options: PlayOptions = {}): Promise<AutoBattleOutcome> {
    const started = await this.startBattle(mode, contentId, options);
    if (started.status !== 202) {
      throw new Error(`startBattle ${mode}/${contentId} → ${started.status} ${JSON.stringify(started.data)}`);
    }
    const actions = await this.autoActions();
    const ended = this.ended as BattleEnded | null;
    if (!ended) throw new Error('Trận chưa kết thúc');
    await this.until(() => this.view.activeBattleId === null, 'hồ sơ hết trận dở');
    return { report: ended.report, actions };
  }

  async forfeit(): Promise<void> {
    const current = this.battle;
    if (!current) throw new Error('Không có trận đang mở');
    await this.must('POST', `/api/battles/${current.battleId}/forfeit`);
    await this.until(() => this.ended !== null, 'battleEnded sau bỏ cuộc');
  }

  /**
   * Đi chiến dịch bằng auto cho tới khi `stopBefore` là màn kế (không đánh màn đó), hoặc hết chiến dịch.
   * Chiến lược đơn giản trước mỗi màn: ký hợp đồng đủ thẻ → nâng đều → xếp đội theo tuyến đề xuất.
   * Thua thì chơi lại màn đã qua gần nhất để kiếm Vật Liệu rồi thử lại; quá `maxRetries` lần cho một
   * màn thì NÉM LỖI nêu rõ màn (không nới điều kiện).
   */
  async advanceCampaign(stopBefore: StageId | null, maxRetries = 4): Promise<{ stage: StageId; attempts: number }[]> {
    const log: { stage: StageId; attempts: number }[] = [];
    await this.skipTutorial();
    for (;;) {
      const stage = this.view.derived.nextStageId;
      if (stage === null || stage === stopBefore) return log;
      let attempts = 0;
      for (;;) {
        attempts++;
        await this.signAffordableContracts();
        await this.upgradeEvenly();
        const { report } = await this.playAuto('stage', stage);
        if (report.result.outcome === 'victory') break;
        if (attempts > maxRetries) {
          throw new Error(
            `AI auto không qua được màn ${stage} sau ${attempts} lần (kết quả cuối: ${report.result.outcome}/${report.result.reason})`,
          );
        }
        const cleared = this.catalog.stages.filter((s) => (this.view.profile.stages[s.id]?.clears ?? 0) > 0);
        const farm = cleared[cleared.length - 1];
        if (farm) await this.playAuto('stage', farm.id);
      }
      log.push({ stage, attempts });
    }
  }
}
