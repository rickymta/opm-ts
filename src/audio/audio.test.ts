import { afterEach, describe, expect, it } from 'vitest';
import { __resetAudioForTests, audio, RECIPES, SFX_NAMES, sfxForSkill } from './index';

class FakeParam {
  value = 1;
  ramps: number[] = [];
  setValueAtTime(v: number): void {
    this.value = v;
  }
  linearRampToValueAtTime(v: number): void {
    this.ramps.push(v);
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number): void {
    this.value = v;
  }
  cancelScheduledValues(): void {}
}

class FakeNode {
  connect(): void {}
  disconnect(): void {}
}

let nodesCreated = 0;
const created = { contexts: 0, gains: [] as FakeGain[] };

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeCtx {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = new FakeNode();
  constructor() {
    created.contexts++;
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  createGain(): FakeGain {
    nodesCreated++;
    const g = new FakeGain();
    created.gains.push(g);
    return g;
  }
  createDynamicsCompressor(): FakeNode {
    nodesCreated++;
    return new FakeNode();
  }
  createOscillator() {
    nodesCreated++;
    return Object.assign(new FakeNode(), {
      frequency: new FakeParam(),
      type: 'sine',
      start() {},
      stop() {},
    });
  }
  createBiquadFilter() {
    nodesCreated++;
    return Object.assign(new FakeNode(), { frequency: new FakeParam(), Q: new FakeParam(), type: 'lowpass' });
  }
  createBufferSource() {
    nodesCreated++;
    return Object.assign(new FakeNode(), { buffer: null, loop: false, start() {}, stop() {} });
  }
  createBuffer(_c: number, len: number): { getChannelData: () => Float32Array } {
    return { getChannelData: () => new Float32Array(len) };
  }
}

const g = globalThis as unknown as { AudioContext?: unknown };

afterEach(() => {
  delete g.AudioContext;
  __resetAudioForTests();
  created.contexts = 0;
  created.gains = [];
  nodesCreated = 0;
});

describe('audio without AudioContext', () => {
  it('never throws and stays locked', () => {
    expect(() => audio.play('tap')).not.toThrow();
    expect(() => audio.unlock()).not.toThrow();
    expect(audio.isUnlocked()).toBe(false);
    expect(() => audio.play('victory')).not.toThrow();
    expect(() => audio.setMuted(true)).not.toThrow();
    expect(() => audio.setVolume(0.3)).not.toThrow();
  });
});

describe('sfxForSkill', () => {
  it('maps basic and vfx', () => {
    expect(sfxForSkill('basic', null)).toBe('basic');
    expect(sfxForSkill('basic', undefined)).toBe('basic');
    expect(sfxForSkill('basic', 'strike')).toBe('basic');
    expect(sfxForSkill('basic', 'beam')).toBe('skillBeam');
    expect(sfxForSkill('active', 'strike')).toBe('skillStrike');
    expect(sfxForSkill('active', 'slam')).toBe('skillSlam');
    expect(sfxForSkill('active', 'heal')).toBe('skillHeal');
    expect(sfxForSkill('scripted', null)).toBe('skillStrike');
    expect(sfxForSkill('active', 'bogus' as never)).toBe('skillStrike');
  });
});

describe('recipes', () => {
  it('every SfxName has a recipe with layers', () => {
    expect(SFX_NAMES.length).toBe(34);
    for (const n of SFX_NAMES) expect(RECIPES[n].layers.length).toBeGreaterThan(0);
  });
});

describe('with fake AudioContext', () => {
  it('unlock creates exactly one context; nodes only after unlock', () => {
    g.AudioContext = FakeCtx;
    audio.play('tap');
    expect(nodesCreated).toBe(0);
    audio.unlock();
    audio.unlock();
    expect(created.contexts).toBe(1);
    expect(audio.isUnlocked()).toBe(true);
    const before = nodesCreated;
    audio.play('tap');
    expect(nodesCreated).toBeGreaterThan(before);
  });

  it('mute drives master gain to 0; volume clamps', () => {
    g.AudioContext = FakeCtx;
    audio.unlock();
    const master = created.gains[0];
    audio.setVolume(5);
    expect(master.gain.value).toBe(1);
    audio.setVolume(-2);
    expect(master.gain.value).toBe(0);
    audio.setVolume(0.5);
    audio.setMuted(true);
    expect(master.gain.value).toBe(0);
    audio.setMuted(false);
    expect(master.gain.value).toBe(0.5);
  });

  it('throttles rapid re-triggers of the same sound', () => {
    g.AudioContext = FakeCtx;
    audio.unlock();
    audio.play('hit');
    const after = nodesCreated;
    audio.play('hit');
    expect(nodesCreated).toBe(after);
  });
});
