/**
 * `GameTransport` giả cho Vitest: ghi lại mọi lời gọi, cho phép điều khiển phản hồi từng lệnh
 * và tự phát thông điệp hub. KHÔNG dùng trong mã chạy thật.
 */
import type { AuthResponse, ContentCatalog, HubServerToClient } from '../../contracts/api';
import type { ConnectionState, GameTransport } from '../transport';

type MethodName = Exclude<
  keyof GameTransport,
  'setToken' | 'onUnauthorized' | 'on' | 'getConnectionState' | 'onConnectionState'
>;

export interface FakeCall {
  name: MethodName;
  args: unknown[];
}

/** Promise điều khiển tay — để giữ một request "đang bay" trong test. */
export interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(reason: unknown): void;
}

export function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Responder = (...args: unknown[]) => unknown;

export class FakeTransport implements GameTransport {
  readonly calls: FakeCall[] = [];
  token: string | null = null;
  tokenExpiresAt: number | null = null;
  /** Ghi đè phản hồi theo tên lệnh; mặc định resolve `undefined`. Trả Promise để giữ request đang bay. */
  readonly responders: Partial<Record<MethodName, Responder>> = {};

  private state: ConnectionState = 'idle';
  private readonly stateHandlers = new Set<(state: ConnectionState) => void>();
  private readonly unauthorizedHandlers = new Set<() => void>();
  private readonly hubHandlers: { [K in keyof HubServerToClient]: Set<HubServerToClient[K]> } = {
    profileUpdated: new Set(),
    battleUpdated: new Set(),
    battleEnded: new Set(),
    guildUpdated: new Set(),
  };

  // ── Điều khiển từ test ──
  callsOf(name: MethodName): FakeCall[] {
    return this.calls.filter((call) => call.name === name);
  }

  emit<K extends keyof HubServerToClient>(event: K, ...args: Parameters<HubServerToClient[K]>): void {
    for (const handler of [...this.hubHandlers[event]]) {
      (handler as (...a: Parameters<HubServerToClient[K]>) => void)(...args);
    }
  }

  setConnectionState(state: ConnectionState): void {
    this.state = state;
    for (const handler of [...this.stateHandlers]) handler(state);
  }

  fireUnauthorized(): void {
    for (const handler of [...this.unauthorizedHandlers]) handler();
  }

  private invoke<T>(name: MethodName, args: unknown[]): Promise<T> {
    this.calls.push({ name, args });
    const responder = this.responders[name];
    try {
      return Promise.resolve(responder ? responder(...args) : undefined) as Promise<T>;
    } catch (error) {
      return Promise.reject(error);
    }
  }

  // ── GameTransport ──
  setToken(token: string | null, expiresAt?: number | null): void {
    this.token = token;
    this.tokenExpiresAt = expiresAt ?? null;
  }

  onUnauthorized(handler: () => void): () => void {
    this.unauthorizedHandlers.add(handler);
    return () => this.unauthorizedHandlers.delete(handler);
  }

  register: GameTransport['register'] = (req) => this.invoke<AuthResponse>('register', [req]);
  login: GameTransport['login'] = (req) => this.invoke<AuthResponse>('login', [req]);
  getContent: GameTransport['getContent'] = () => this.invoke<ContentCatalog>('getContent', []);
  sync: GameTransport['sync'] = () => this.invoke('sync', []);
  levelUp: GameTransport['levelUp'] = (heroId) => this.invoke('levelUp', [heroId]);
  setFormation: GameTransport['setFormation'] = (kind, slots) => this.invoke('setFormation', [kind, slots]);
  setPolicy: GameTransport['setPolicy'] = (kind, policy) => this.invoke('setPolicy', [kind, policy]);
  signContract: GameTransport['signContract'] = (id) => this.invoke('signContract', [id]);
  patchSettings: GameTransport['patchSettings'] = (patch) => this.invoke('patchSettings', [patch]);
  tutorialRewardSeen: GameTransport['tutorialRewardSeen'] = () => this.invoke('tutorialRewardSeen', []);
  tutorialSkip: GameTransport['tutorialSkip'] = () => this.invoke('tutorialSkip', []);
  endingSeen: GameTransport['endingSeen'] = () => this.invoke('endingSeen', []);
  onboardingCommonSeen: GameTransport['onboardingCommonSeen'] = () => this.invoke('onboardingCommonSeen', []);
  chooseFaction: GameTransport['chooseFaction'] = (faction) => this.invoke('chooseFaction', [faction]);
  onboardingMentorSeen: GameTransport['onboardingMentorSeen'] = () => this.invoke('onboardingMentorSeen', []);
  resetProfile: GameTransport['resetProfile'] = () => this.invoke('resetProfile', []);
  collectSupply: GameTransport['collectSupply'] = () => this.invoke('collectSupply', []);
  claimSupplyDaily: GameTransport['claimSupplyDaily'] = () => this.invoke('claimSupplyDaily', []);
  startBattle: GameTransport['startBattle'] = (req) => this.invoke('startBattle', [req]);
  searchGuilds: GameTransport['searchGuilds'] = (q, page, onlyOpen) => this.invoke('searchGuilds', [q, page, onlyOpen]);
  getGuild: GameTransport['getGuild'] = (id) => this.invoke('getGuild', [id]);
  getGuildLog: GameTransport['getGuildLog'] = (beforeId) => this.invoke('getGuildLog', [beforeId]);
  guildSync: GameTransport['guildSync'] = () => this.invoke('guildSync', []);
  createGuild: GameTransport['createGuild'] = (req) => this.invoke('createGuild', [req]);
  joinGuild: GameTransport['joinGuild'] = (id) => this.invoke('joinGuild', [id]);
  leaveGuild: GameTransport['leaveGuild'] = () => this.invoke('leaveGuild', []);
  disbandGuild: GameTransport['disbandGuild'] = () => this.invoke('disbandGuild', []);
  updateGuildSettings: GameTransport['updateGuildSettings'] = (patch) => this.invoke('updateGuildSettings', [patch]);
  promoteMember: GameTransport['promoteMember'] = (userId) => this.invoke('promoteMember', [userId]);
  demoteMember: GameTransport['demoteMember'] = (userId) => this.invoke('demoteMember', [userId]);
  kickMember: GameTransport['kickMember'] = (userId) => this.invoke('kickMember', [userId]);
  transferLeadership: GameTransport['transferLeadership'] = (userId) => this.invoke('transferLeadership', [userId]);
  donate: GameTransport['donate'] = (tier) => this.invoke('donate', [tier]);
  claimGuildQuest: GameTransport['claimGuildQuest'] = (questId) => this.invoke('claimGuildQuest', [questId]);
  raidGuildBoss: GameTransport['raidGuildBoss'] = (requestId) => this.invoke('raidGuildBoss', [requestId]);
  buyGuildOffer: GameTransport['buyGuildOffer'] = (offerId) => this.invoke('buyGuildOffer', [offerId]);
  claimGuildReward: GameTransport['claimGuildReward'] = (id) => this.invoke('claimGuildReward', [id]);
  battleAction: GameTransport['battleAction'] = (battleId, req) => this.invoke('battleAction', [battleId, req]);
  forfeit: GameTransport['forfeit'] = (battleId) => this.invoke('forfeit', [battleId]);

  connect: GameTransport['connect'] = async () => {
    await this.invoke('connect', []);
    this.setConnectionState('connected');
  };

  disconnect: GameTransport['disconnect'] = async () => {
    await this.invoke('disconnect', []);
    this.setConnectionState('idle');
  };

  on<K extends keyof HubServerToClient>(event: K, handler: HubServerToClient[K]): () => void {
    this.hubHandlers[event].add(handler);
    return () => this.hubHandlers[event].delete(handler);
  }

  getConnectionState(): ConnectionState {
    return this.state;
  }

  onConnectionState(handler: (state: ConnectionState) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }
}
