/** Fixture viết tay cho test battle store: builder view/update/event, scheduler thủ công, prefs/toasts giả. */
import type { BattleUpdate, BattleView, UnitView } from '../../contracts/api';
import type { BattleEvent, UnitSnapshot } from '../../contracts/battle';
import type { Settings } from '../../contracts/profile';
import type { PrefsState, PrefsStore, Toast, ToastStore } from '../types';
import type { Scheduler } from '../battleStore';

export function makeUnit(overrides: Partial<UnitView> = {}): UnitView {
  return {
    uid: 'a1',
    defId: 'de_chan',
    nameKey: 'hero.de_chan.name',
    side: 'ally',
    slot: 0,
    role: 'striker',
    level: 1,
    isBoss: false,
    inert: false,
    summoned: false,
    tags: [],
    alive: true,
    maxHp: 100,
    hp: 100,
    shield: 0,
    atk: 20,
    def: 5,
    spd: 10,
    statuses: [],
    covered: false,
    skillIds: ['basic_a'],
    cooldowns: {},
    intent: null,
    ...overrides,
  };
}

export function allyUnit(overrides: Partial<UnitView> = {}): UnitView {
  return makeUnit(overrides);
}

export function enemyUnit(overrides: Partial<UnitView> = {}): UnitView {
  return makeUnit({
    uid: 'e1',
    defId: 'day_leo',
    nameKey: 'enemy.day_leo.name',
    side: 'enemy',
    slot: 0,
    role: 'minion',
    maxHp: 50,
    hp: 50,
    ...overrides,
  });
}

export function makeView(overrides: Partial<BattleView> = {}): BattleView {
  return {
    round: 1,
    maxRounds: 15,
    wave: 1,
    totalWaves: 1,
    units: [allyUnit(), enemyUnit()],
    order: ['a1', 'e1'],
    orderIndex: 0,
    activeUid: 'a1',
    upcoming: [],
    energy: { ally: 2, enemy: 2 },
    energyCap: 8,
    policies: { ally: null, enemy: null },
    fortifyUsed: { ally: false, enemy: false },
    objective: {},
    phase: 'awaitAction',
    result: null,
    options: [],
    ...overrides,
  };
}

export function makeUpdate(overrides: Partial<BattleUpdate> = {}): BattleUpdate {
  return {
    battleId: 'b1',
    mode: 'stage',
    contentId: 'z1s1',
    runId: 'r1',
    baseSeq: 0,
    seq: 1,
    events: [],
    view: makeView(),
    ...overrides,
  };
}

export function snap(u: UnitView): UnitSnapshot {
  return {
    uid: u.uid,
    defId: u.defId,
    nameKey: u.nameKey,
    side: u.side,
    slot: u.slot,
    role: u.role,
    level: u.level,
    isBoss: u.isBoss,
    inert: u.inert,
    tags: u.tags,
    maxHp: u.maxHp,
    hp: u.hp,
    shield: u.shield,
  };
}

/** Sự kiện mở trận: battleStart, waveStart, roundStart, turnStart(a1) — 4 nhịp (700+900+650+220 ms). */
export function openingEvents(view: BattleView = makeView()): BattleEvent[] {
  const allies = view.units.filter((u) => u.side === 'ally');
  const enemies = view.units.filter((u) => u.side === 'enemy');
  return [
    { type: 'battleStart', allies: allies.map(snap), totalWaves: view.totalWaves },
    { type: 'waveStart', wave: 1, totalWaves: view.totalWaves, units: enemies.map(snap) },
    { type: 'roundStart', round: 1, order: view.order },
    { type: 'turnStart', uid: 'a1', round: 1 },
  ];
}

export function openingUpdate(overrides: Partial<BattleUpdate> = {}): BattleUpdate {
  const view = overrides.view ?? makeView();
  return makeUpdate({ events: openingEvents(view), view, ...overrides });
}

export function damageEv(
  targetUid: string,
  hpAfter: number,
  extra: Partial<Extract<BattleEvent, { type: 'damage' }>> = {},
): BattleEvent {
  return {
    type: 'damage',
    sourceUid: 'a1',
    targetUid,
    amount: 10,
    shieldAbsorbed: 0,
    hpLost: 10,
    hpAfter,
    shieldAfter: 0,
    cause: 'skill',
    marked: false,
    ...extra,
  };
}

/** Phiên bản mặc định của Settings. */
export function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    muted: false,
    volume: 1,
    reducedMotion: 'off',
    battleSpeed: 'normal',
    autoBattle: false,
    logCollapsed: false,
    ...overrides,
  };
}

/** Scheduler thủ công: mọi `wait` treo cho tới khi test resolve. */
export class ManualScheduler implements Scheduler {
  readonly pending: Array<{ ms: number; resolve: () => void }> = [];
  /** Mọi thời lượng đã được yêu cầu, theo thứ tự. */
  readonly requested: number[] = [];

  wait(ms: number): Promise<void> {
    this.requested.push(ms);
    return new Promise<void>((resolve) => {
      this.pending.push({ ms, resolve });
    });
  }

  /** Resolve wait cũ nhất; trả về ms của nó (undefined nếu không có). */
  async next(): Promise<number | undefined> {
    const item = this.pending.shift();
    if (!item) return undefined;
    item.resolve();
    await flush();
    return item.ms;
  }

  /** Resolve wait có thời lượng đúng `ms` (cũ nhất). */
  async resolveMs(ms: number): Promise<boolean> {
    const i = this.pending.findIndex((p) => p.ms === ms);
    if (i < 0) return false;
    const [item] = this.pending.splice(i, 1);
    item.resolve();
    await flush();
    return true;
  }

  /** Resolve lần lượt cho tới khi không còn wait nào (tối đa `limit`). Bỏ qua wait watchdog (4000/1500) nếu `skipWatchdog`. */
  async drain(opts: { skipWatchdog?: boolean; limit?: number } = {}): Promise<void> {
    const limit = opts.limit ?? 200;
    for (let n = 0; n < limit; n++) {
      const i = this.pending.findIndex((p) => !(opts.skipWatchdog && (p.ms === 4000 || p.ms === 1500)));
      if (i < 0) return;
      const [item] = this.pending.splice(i, 1);
      item.resolve();
      await flush();
    }
    throw new Error('ManualScheduler.drain: quá nhiều wait');
  }
}

/** Nhường các microtask chờ. */
export async function flush(times = 12): Promise<void> {
  for (let i = 0; i < times; i++) await Promise.resolve();
}

export interface FakePrefs extends PrefsStore {
  patches: Array<Partial<Settings>>;
}

export function makeFakePrefs(settings: Partial<Settings> = {}): FakePrefs {
  let state: PrefsState = { settings: makeSettings(settings), motionReduced: false };
  const listeners = new Set<() => void>();
  const patches: Array<Partial<Settings>> = [];
  return {
    patches,
    get: () => state,
    subscribe(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    set(patch) {
      patches.push(patch);
      state = { ...state, settings: { ...state.settings, ...patch } };
      for (const l of [...listeners]) l();
    },
  };
}

export interface FakeToasts extends ToastStore {
  pushed: Array<Omit<Toast, 'id'>>;
}

export function makeFakeToasts(): FakeToasts {
  let state: { toasts: Toast[] } = { toasts: [] };
  let nextId = 1;
  const listeners = new Set<() => void>();
  const pushed: Array<Omit<Toast, 'id'>> = [];
  const emit = () => {
    for (const l of [...listeners]) l();
  };
  return {
    pushed,
    get: () => state,
    subscribe(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    push(toast) {
      pushed.push(toast);
      const id = nextId++;
      state = { toasts: [...state.toasts, { ...toast, id }] };
      emit();
      return id;
    },
    dismiss(id) {
      state = { toasts: state.toasts.filter((x) => x.id !== id) };
      emit();
    },
    clear() {
      state = { toasts: [] };
      emit();
    },
  };
}
