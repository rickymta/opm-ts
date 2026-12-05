// Bảng công thức âm thanh (khai báo). Engine ở index.ts render từng layer.

export type SfxName =
  | 'tap' | 'confirm' | 'cancel' | 'error' | 'basic' | 'skillStrike' | 'skillBeam' | 'skillSpin'
  | 'skillDrill' | 'skillWave' | 'skillMist' | 'skillHeal' | 'skillShield' | 'skillSweep' | 'skillSpore'
  | 'skillPulse' | 'skillSlam' | 'hit' | 'shieldUp' | 'shieldBreak' | 'heal' | 'statusBad' | 'statusGood'
  | 'ko' | 'bossIntent' | 'energy' | 'roundStart' | 'waveStart' | 'victory' | 'defeat' | 'draw'
  | 'unlockHero' | 'levelUp' | 'reward';

export interface ToneLayer {
  kind: 'tone';
  wave: OscillatorType;
  f0: number;
  /** tần số cuối (trượt theo hàm mũ); bỏ trống = giữ nguyên */
  f1?: number;
  t0: number;
  dur: number;
  gain: number;
  /** attack (s), mặc định 0.004 */
  a?: number;
  /** phần thời lượng giữ nguyên mức đỉnh trước khi tắt dần (0..1) */
  hold?: number;
  /** low-pass cắt (Hz) */
  lp?: number;
  /** điều biên (rotor/tremolo) */
  am?: { rate: number; depth: number };
}

export interface NoiseLayer {
  kind: 'noise';
  filter: BiquadFilterType;
  q0: number;
  fq0: number;
  fq1?: number;
  t0: number;
  dur: number;
  gain: number;
  a?: number;
  hold?: number;
}

export type Layer = ToneLayer | NoiseLayer;
export interface Recipe {
  layers: Layer[];
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

function tone(
  wave: OscillatorType, f0: number, f1: number | undefined, t0: number, dur: number, gain: number,
  extra: Partial<ToneLayer> = {},
): ToneLayer {
  return { kind: 'tone', wave, f0, f1, t0, dur, gain, ...extra };
}

function noise(
  filter: BiquadFilterType, fq0: number, fq1: number | undefined, t0: number, dur: number, gain: number,
  extra: Partial<NoiseLayer> = {}, q = 1,
): NoiseLayer {
  return { kind: 'noise', filter, fq0, fq1, q0: q, t0, dur, gain, ...extra };
}

/** Chuỗi nốt (MIDI) cách nhau `step` giây. */
function arp(
  wave: OscillatorType, notes: number[], step: number, dur: number, gain: number, t0 = 0,
  extra: Partial<ToneLayer> = {},
): ToneLayer[] {
  return notes.map((n, i) => tone(wave, hz(n), undefined, t0 + i * step, dur, gain, extra));
}

export const RECIPES: Record<SfxName, Recipe> = {
  tap: { layers: [tone('sine', 1800, 1200, 0, 0.05, 0.16)] },
  confirm: { layers: [tone('triangle', 660, undefined, 0, 0.09, 0.2), tone('triangle', 990, undefined, 0.07, 0.15, 0.2)] },
  cancel: { layers: [tone('triangle', 620, undefined, 0, 0.09, 0.18), tone('triangle', 410, undefined, 0.07, 0.15, 0.18)] },
  error: {
    layers: [
      tone('sawtooth', 110, undefined, 0, 0.12, 0.16, { lp: 700 }),
      tone('sawtooth', 104, undefined, 0.15, 0.14, 0.16, { lp: 700 }),
    ],
  },
  basic: {
    layers: [
      noise('bandpass', 2500, undefined, 0, 0.04, 0.25, {}, 1.5),
      tone('square', 900, 300, 0, 0.07, 0.1, { lp: 2500 }),
      tone('sine', 200, 90, 0, 0.1, 0.25),
    ],
  },
  skillStrike: {
    layers: [
      noise('highpass', 3000, undefined, 0, 0.04, 0.28),
      tone('sine', 180, 55, 0, 0.2, 0.5),
      tone('triangle', 420, 150, 0, 0.08, 0.2),
    ],
  },
  skillBeam: {
    layers: [
      tone('sine', 300, 1400, 0, 0.38, 0.2, { hold: 0.6, a: 0.03 }),
      tone('sine', 600, 2800, 0, 0.38, 0.06, { hold: 0.6, a: 0.03 }),
    ],
  },
  skillSpin: {
    layers: [
      tone('triangle', 320, 560, 0, 0.42, 0.22, { hold: 0.65, a: 0.05, am: { rate: 28, depth: 1 } }),
      noise('bandpass', 1500, 2200, 0, 0.4, 0.08, { a: 0.08 }, 1),
    ],
  },
  skillDrill: {
    layers: [
      tone('sawtooth', 90, 260, 0, 0.42, 0.18, { lp: 1400, a: 0.03, hold: 0.7, am: { rate: 40, depth: 0.8 } }),
      noise('bandpass', 1800, 900, 0.05, 0.3, 0.06, {}, 2),
    ],
  },
  skillWave: { layers: [noise('bandpass', 300, 2500, 0, 0.46, 0.36, { a: 0.14, hold: 0.2 }, 0.9)] },
  skillMist: { layers: [noise('bandpass', 6000, 1200, 0, 0.42, 0.2, { a: 0.06 }, 0.8)] },
  skillHeal: {
    layers: [
      ...arp('sine', [72, 76, 79, 84], 0.075, 0.28, 0.17),
      ...arp('triangle', [60, 64, 67, 72], 0.075, 0.2, 0.06),
    ],
  },
  skillShield: {
    layers: [
      tone('sine', 1568, undefined, 0, 0.42, 0.2),
      tone('sine', 2350, undefined, 0, 0.36, 0.07),
      tone('sine', 1574, undefined, 0.02, 0.4, 0.1, { am: { rate: 8, depth: 0.7 } }),
    ],
  },
  skillSweep: { layers: [noise('bandpass', 800, 4000, 0, 0.24, 0.3, { a: 0.05 }, 2)] },
  skillSpore: {
    layers: [
      [0, 320, 700], [0.07, 420, 880], [0.13, 280, 640], [0.2, 500, 1000], [0.27, 360, 760],
    ].map(([t, a, b]) => tone('sine', a, b, t, 0.07, 0.2, { a: 0.003 })),
  },
  skillPulse: {
    layers: [
      tone('sine', 120, 50, 0, 0.22, 0.45),
      tone('sawtooth', 1800, 300, 0, 0.1, 0.1, { lp: 3000 }),
      noise('highpass', 4000, undefined, 0, 0.04, 0.12),
    ],
  },
  skillSlam: {
    layers: [tone('sine', 90, 34, 0, 0.46, 0.55), noise('lowpass', 500, 150, 0, 0.3, 0.35)],
  },
  hit: { layers: [tone('sine', 150, 70, 0, 0.13, 0.4), noise('lowpass', 900, undefined, 0, 0.06, 0.15)] },
  shieldUp: {
    layers: [tone('sine', 1320, undefined, 0, 0.26, 0.2), tone('sine', 1760, undefined, 0.04, 0.26, 0.14)],
  },
  shieldBreak: {
    layers: [
      noise('highpass', 3000, 6000, 0, 0.3, 0.28),
      tone('sine', 2200, 500, 0, 0.26, 0.14),
      tone('sine', 1700, 400, 0.03, 0.26, 0.12),
    ],
  },
  heal: { layers: [tone('sine', 880, undefined, 0, 0.3, 0.16), tone('sine', 1318, undefined, 0.08, 0.36, 0.14)] },
  statusBad: {
    layers: [
      tone('triangle', hz(70), undefined, 0, 0.14, 0.2, { lp: 2000 }),
      tone('triangle', hz(64), undefined, 0.12, 0.22, 0.2, { lp: 2000 }),
    ],
  },
  statusGood: {
    layers: [tone('triangle', 523, undefined, 0, 0.11, 0.2), tone('triangle', 784, undefined, 0.09, 0.18, 0.2)],
  },
  ko: {
    layers: [
      tone('sine', 600, 60, 0, 0.85, 0.3),
      tone('sawtooth', 300, 40, 0, 0.75, 0.1, { lp: 800 }),
    ],
  },
  bossIntent: {
    layers: [
      tone('square', 440, undefined, 0, 0.18, 0.09, { lp: 1800 }),
      tone('square', 466, undefined, 0, 0.18, 0.07, { lp: 1800 }),
      tone('square', 440, undefined, 0.26, 0.2, 0.09, { lp: 1800 }),
      tone('square', 466, undefined, 0.26, 0.2, 0.07, { lp: 1800 }),
    ],
  },
  energy: {
    layers: [tone('sine', 1568, undefined, 0, 0.07, 0.16), tone('sine', 2093, undefined, 0.045, 0.11, 0.14)],
  },
  roundStart: {
    layers: [
      tone('sine', 659, undefined, 0, 0.5, 0.18),
      tone('sine', 1318, undefined, 0, 0.4, 0.06),
      tone('sine', 1770, undefined, 0, 0.3, 0.03),
    ],
  },
  waveStart: {
    layers: [
      tone('sine', 110, 165, 0, 0.46, 0.3, { a: 0.2 }),
      noise('lowpass', 300, 600, 0, 0.42, 0.14, { a: 0.2 }),
    ],
  },
  victory: {
    layers: [
      ...arp('triangle', [72, 76, 79, 84], 0.12, 0.2, 0.2),
      tone('triangle', hz(88), undefined, 0.48, 0.7, 0.2),
      ...arp('square', [60, 64, 67, 72], 0.12, 0.16, 0.05, 0, { lp: 1800 }),
      tone('square', hz(76), undefined, 0.48, 0.65, 0.05, { lp: 1800 }),
    ],
  },
  defeat: {
    layers: [
      ...arp('triangle', [64, 60, 59, 57], 0.3, 0.42, 0.2, 0, { lp: 1800 }),
      ...arp('sine', [52, 48, 47, 45], 0.3, 0.45, 0.14),
    ],
  },
  draw: { layers: [tone('sine', 523, undefined, 0, 0.18, 0.16), tone('sine', 440, undefined, 0.16, 0.25, 0.16)] },
  unlockHero: {
    layers: [
      ...arp('sine', [72, 76, 79, 84, 88, 91], 0.06, 0.22, 0.14),
      ...arp('triangle', [84, 88, 91, 96], 0.06, 0.12, 0.05, 0.03),
      ...[60, 64, 67, 72].map((n) => tone('sine', hz(n), undefined, 0.42, 0.75, 0.1)),
    ],
  },
  levelUp: {
    layers: [
      ...arp('square', [72, 74, 76, 79, 84], 0.06, 0.13, 0.08, 0, { lp: 3000 }),
      ...arp('triangle', [72, 74, 76, 79, 84], 0.06, 0.16, 0.12),
    ],
  },
  reward: { layers: [tone('sine', 1047, undefined, 0, 0.3, 0.18), tone('sine', 1568, undefined, 0.12, 0.42, 0.18)] },
};

export const SFX_NAMES = Object.keys(RECIPES) as readonly SfxName[];
