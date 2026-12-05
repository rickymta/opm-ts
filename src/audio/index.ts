import type { SkillDef, SkillKind } from '../contracts/battle';
import { RECIPES, SFX_NAMES } from './recipes';
import type { Layer, SfxName } from './recipes';

export type { SfxName } from './recipes';
export { RECIPES, SFX_NAMES } from './recipes';

const MAX_VOICES = 10;
const THROTTLE_S = 0.04;
const RAMP_S = 0.015;
const DEFAULT_VOLUME = 0.8;
const FLOOR = 0.0001;

interface Engine {
  ctx: AudioContext;
  master: GainNode;
  noise: AudioBuffer | null;
}

let engine: Engine | null = null;
let muted = false;
let volume = DEFAULT_VOLUME;
let voices = 0;
const lastPlayed = new Map<SfxName, number>();

function getCtor(): (new () => AudioContext) | null {
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function targetGain(): number {
  return muted ? 0 : volume;
}

/** Đặt gain master với đường dốc ~15ms để tránh tiếng click. */
function applyMaster(): void {
  if (!engine) return;
  try {
    const { ctx, master } = engine;
    const now = ctx.currentTime;
    const g = master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(targetGain(), now + RAMP_S);
  } catch {
    /* bỏ qua */
  }
}

function makeNoise(ctx: AudioContext): AudioBuffer | null {
  try {
    const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate)), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  } catch {
    return null;
  }
}

function resumeCtx(): void {
  const ctx = engine?.ctx;
  if (ctx && ctx.state === 'suspended') {
    try {
      void ctx.resume()?.catch?.(() => undefined);
    } catch {
      /* bỏ qua */
    }
  }
}

function envelope(g: GainNode, t: number, dur: number, peak: number, a: number, hold: number): void {
  const p = g.gain;
  p.setValueAtTime(FLOOR, t);
  p.linearRampToValueAtTime(Math.max(peak, FLOOR), t + a);
  if (hold > 0) p.setValueAtTime(Math.max(peak, FLOOR), t + Math.max(a, dur * hold));
  p.exponentialRampToValueAtTime(FLOOR, t + dur);
}

/** Dựng một layer; trả về nguồn và thời điểm kết thúc. */
function renderLayer(e: Engine, layer: Layer, base: number): number {
  const { ctx, master } = e;
  const t = base + layer.t0;
  const end = t + layer.dur + 0.02;
  const env = ctx.createGain();
  envelope(env, t, layer.dur, layer.gain, layer.a ?? 0.004, layer.hold ?? 0);
  env.connect(master);

  if (layer.kind === 'tone') {
    const osc = ctx.createOscillator();
    osc.type = layer.wave;
    osc.frequency.setValueAtTime(layer.f0, t);
    if (layer.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(layer.f1, t + layer.dur);
    let out: AudioNode = osc;
    if (layer.lp !== undefined) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = layer.lp;
      out.connect(lp);
      out = lp;
    }
    if (layer.am) {
      const amp = ctx.createGain();
      amp.gain.value = 1 - layer.am.depth / 2;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = layer.am.rate;
      const depth = ctx.createGain();
      depth.gain.value = layer.am.depth / 2;
      lfo.connect(depth);
      depth.connect(amp.gain);
      lfo.start(t);
      lfo.stop(end);
      out.connect(amp);
      out = amp;
    }
    out.connect(env);
    osc.start(t);
    osc.stop(end);
  } else {
    if (!e.noise) return end;
    const src = ctx.createBufferSource();
    src.buffer = e.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = layer.filter;
    f.Q.value = layer.q0;
    f.frequency.setValueAtTime(layer.fq0, t);
    if (layer.fq1 !== undefined) f.frequency.exponentialRampToValueAtTime(layer.fq1, t + layer.dur);
    src.connect(f);
    f.connect(env);
    src.start(t);
    src.stop(end);
  }
  return end;
}

export const audio = {
  /** Gọi từ cử chỉ người dùng đầu tiên: tạo AudioContext (duy nhất một lần). */
  unlock(): void {
    if (engine) {
      resumeCtx();
      return;
    }
    const Ctor = getCtor();
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = targetGain();
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(ctx.destination);
      engine = { ctx, master, noise: makeNoise(ctx) };
      resumeCtx();
    } catch {
      engine = null;
    }
  },
  isUnlocked(): boolean {
    return engine !== null;
  },
  play(name: SfxName): void {
    if (!engine || muted) return;
    const recipe = RECIPES[name];
    if (!recipe) return;
    try {
      const e = engine;
      const now = e.ctx.currentTime;
      const last = lastPlayed.get(name);
      if (last !== undefined && now - last < THROTTLE_S) return;
      if (voices >= MAX_VOICES) return;
      lastPlayed.set(name, now);
      const base = now + 0.005;
      let end = base;
      for (const layer of recipe.layers) end = Math.max(end, renderLayer(e, layer, base));
      voices++;
      setTimeout(() => {
        voices = Math.max(0, voices - 1);
      }, Math.ceil((end - now) * 1000) + 50);
    } catch {
      /* âm thanh không bao giờ được làm hỏng game */
    }
  },
  setMuted(value: boolean): void {
    muted = value;
    applyMaster();
  },
  setVolume(value: number): void {
    volume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : volume;
    applyMaster();
  },
};

/** Chỉ dùng cho test: xoá trạng thái module. */
export function __resetAudioForTests(): void {
  engine = null;
  muted = false;
  volume = DEFAULT_VOLUME;
  voices = 0;
  lastPlayed.clear();
}

const VFX_SFX: Record<NonNullable<SkillDef['vfx']>, SfxName> = {
  strike: 'skillStrike',
  beam: 'skillBeam',
  spin: 'skillSpin',
  drill: 'skillDrill',
  wave: 'skillWave',
  mist: 'skillMist',
  heal: 'skillHeal',
  shield: 'skillShield',
  sweep: 'skillSweep',
  spore: 'skillSpore',
  pulse: 'skillPulse',
  slam: 'skillSlam',
};

export function sfxForSkill(kind: SkillKind, vfx: SkillDef['vfx'] | null | undefined): SfxName {
  if (kind === 'basic' && (!vfx || vfx === 'strike')) return 'basic';
  return (vfx && VFX_SFX[vfx]) || 'skillStrike';
}

/** Mở khoá âm thanh ở cử chỉ đầu tiên; trả về hàm gỡ listener. */
export function installAudioUnlock(target?: Window): () => void {
  const win = target ?? (typeof window !== 'undefined' ? window : undefined);
  if (!win) return () => undefined;
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  let removedGestures = false;
  const removeGestures = (): void => {
    if (removedGestures) return;
    removedGestures = true;
    for (const ev of events) win.removeEventListener(ev, onGesture);
  };
  function onGesture(): void {
    audio.unlock();
    // Đã có context đang chạy → không cần nghe nữa.
    if (engine && engine.ctx.state !== 'suspended') removeGestures();
  }
  const onVisible = (): void => {
    if (win.document?.visibilityState === 'visible') resumeCtx();
  };
  for (const ev of events) win.addEventListener(ev, onGesture, { passive: true });
  win.document?.addEventListener('visibilitychange', onVisible);
  return () => {
    removeGestures();
    win.document?.removeEventListener('visibilitychange', onVisible);
  };
}

// Giữ tham chiếu để SFX_NAMES luôn được dùng bởi bundler/test.
void SFX_NAMES;
