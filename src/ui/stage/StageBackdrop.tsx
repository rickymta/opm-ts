import type { ReactElement } from 'react';
import './backdrop.css';

export type BackdropKind = 'chart' | 'deck' | 'cabin' | 'sea' | 'harbor';
export type BackdropTone = 'day' | 'dusk' | 'night';

export interface StageBackdropProps {
  kind: BackdropKind;
  tone?: BackdropTone;
}

/** Điểm trên đường tròn (độ, 0 = bắc, theo chiều kim đồng hồ). */
function polar(cx: number, cy: number, r: number, deg: number): string {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
}

/** Hoa gió: sao 16 cánh (8 cánh dài + 8 cánh ngắn) + vành chia độ. */
function CompassRose({ cx, cy, r }: { cx: number; cy: number; r: number }): ReactElement {
  const long: string[] = [];
  const short: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const deg = i * 22.5;
    const len = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.72 : r * 0.5;
    const half = i % 4 === 0 ? 11 : 8;
    const pts = [polar(cx, cy, len, deg), polar(cx, cy, r * 0.11, deg + half * 3.2), polar(cx, cy, 0, deg), polar(cx, cy, r * 0.11, deg - half * 3.2)];
    (i % 2 === 0 ? long : short).push(pts.join(' '));
  }
  const ticks: ReactElement[] = [];
  for (let d = 0; d < 360; d += 5) {
    const major = d % 45 === 0;
    ticks.push(<line key={d} x1={polar(cx, cy, r * 1.0, d).split(',')[0]} y1={polar(cx, cy, r * 1.0, d).split(',')[1]}
      x2={polar(cx, cy, r * (major ? 1.14 : 1.07), d).split(',')[0]} y2={polar(cx, cy, r * (major ? 1.14 : 1.07), d).split(',')[1]} />);
  }
  return (
    <g className="sbk-rose">
      <circle cx={cx} cy={cy} r={r * 1.0} fill="none" strokeWidth="2" />
      <circle cx={cx} cy={cy} r={r * 1.16} fill="none" strokeWidth="3" />
      <g strokeWidth="1.5">{ticks}</g>
      {short.map((pts) => <polygon key={pts} points={pts} className="sbk-rose__short" strokeWidth="1.5" />)}
      {long.map((pts, i) => <polygon key={pts} points={pts} className={i % 2 === 0 ? 'sbk-rose__long' : 'sbk-rose__long2'} strokeWidth="2" />)}
      <circle cx={cx} cy={cy} r={r * 0.07} className="sbk-rose__hub" strokeWidth="2" />
      <path d={`M${cx},${cy - r * 1.3} l12,22 h-24 z`} className="sbk-rose__north" strokeWidth="2" />
    </g>
  );
}

function RhumbLines({ cx, cy }: { cx: number; cy: number }): ReactElement {
  const lines: ReactElement[] = [];
  for (let i = 0; i < 16; i += 1) {
    const [x, y] = polar(cx, cy, 2400, i * 22.5).split(',');
    lines.push(<line key={i} x1={cx} y1={cy} x2={x} y2={y} />);
  }
  return <g className="sbk-rhumb" strokeWidth="1.2">{lines}</g>;
}

const SOUNDINGS: ReadonlyArray<readonly [number, number, string]> = [
  [140, 150, '12'], [260, 340, '8'], [90, 520, '21'], [420, 640, '15'], [330, 890, '9'], [640, 120, '18'], [700, 880, '27'],
  [960, 110, '14'], [1090, 880, '11'], [1400, 140, '23'], [1490, 380, '16'], [1380, 820, '7'], [1520, 640, '19'], [560, 330, '31'], [820, 740, '13'],
];

function ChartArt(): ReactElement {
  return (
    <svg className="sbk__svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="sbk-chart-paper" cx="45%" cy="40%" r="75%">
          <stop offset="0" stopColor="#f6ecd0" />
          <stop offset="0.65" stopColor="#e9d8ae" />
          <stop offset="1" stopColor="#c9ad78" />
        </radialGradient>
        <radialGradient id="sbk-chart-vig" cx="50%" cy="50%" r="72%">
          <stop offset="0.36" stopColor="#0b2027" stopOpacity="0" />
          <stop offset="0.8" stopColor="#0b2027" stopOpacity="0.72" />
          <stop offset="1" stopColor="#04090b" stopOpacity="0.9" />
        </radialGradient>
        <pattern id="sbk-chart-grid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path d="M80 0H0V80" fill="none" stroke="#1b2a33" strokeOpacity="0.17" strokeWidth="1.2" />
          <path d="M40 0V80M0 40H80" fill="none" stroke="#1b2a33" strokeOpacity="0.06" strokeWidth="1" />
        </pattern>
        <pattern id="sbk-chart-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="9" stroke="#1b2a33" strokeOpacity="0.35" strokeWidth="1.2" />
        </pattern>
      </defs>
      <rect width="1600" height="1000" fill="url(#sbk-chart-paper)" />
      <rect width="1600" height="1000" fill="url(#sbk-chart-grid)" />
      <RhumbLines cx={1130} cy={540} />
      <RhumbLines cx={300} cy={800} />
      {/* bờ biển và đảo: nét mực + sóng đồng tâm mờ dần ra biển */}
      <g className="sbk-coast">
        {[34, 22, 12].map((w, i) => (
          <path key={w} className="sbk-coast__halo" strokeWidth={w} strokeOpacity={0.05 + i * 0.05}
            d="M-20 120 C120 80 230 150 300 230 C360 300 330 360 250 400 C170 440 110 520 130 640 C145 720 80 780 -20 800 Z" />
        ))}
        <path className="sbk-coast__land" d="M-20 120 C120 80 230 150 300 230 C360 300 330 360 250 400 C170 440 110 520 130 640 C145 720 80 780 -20 800 Z" />
        <path className="sbk-coast__hatch" d="M-20 120 C120 80 230 150 300 230 C360 300 330 360 250 400 C170 440 110 520 130 640 C145 720 80 780 -20 800 Z" />
        {[
          'M700 250 c40 -30 90 -20 110 10 c25 35 -10 70 -50 66 c-40 -4 -85 -20 -60 -76 z',
          'M1330 300 c30 -40 100 -50 130 -10 c20 30 -5 70 -60 70 c-50 0 -90 -20 -70 -60 z',
          'M1100 120 c25 -15 55 -8 62 14 c6 20 -18 34 -44 28 c-28 -6 -38 -28 -18 -42 z',
          'M900 820 c40 -26 100 -14 118 22 c14 30 -22 54 -70 46 c-52 -8 -80 -42 -48 -68 z',
          'M1510 860 c30 -20 80 -10 90 20 l0 40 l-120 0 c-12 -28 6 -46 30 -60 z',
        ].map((d) => (
          <g key={d}>
            <path className="sbk-coast__halo" strokeWidth="18" strokeOpacity="0.1" d={d} />
            <path className="sbk-coast__land" d={d} />
            <path className="sbk-coast__hatch" d={d} />
          </g>
        ))}
      </g>
      <g className="sbk-sound" fontSize="17">
        {SOUNDINGS.map(([x, y, n]) => <text key={`${x}-${y}`} x={x} y={y}>{n}</text>)}
      </g>
      <g className="sbk-ink">
        <CompassRose cx={1130} cy={540} r={190} />
        <CompassRose cx={300} cy={800} r={78} />
        <rect x="26" y="26" width="1548" height="948" fill="none" strokeWidth="5" />
        <rect x="40" y="40" width="1520" height="920" fill="none" strokeWidth="1.5" />
      </g>
      <rect width="1600" height="1000" fill="url(#sbk-chart-vig)" />
    </svg>
  );
}

function DeckArt(): ReactElement {
  const planks: ReactElement[] = [];
  for (let x = -1800; x <= 3400; x += 130) {
    const topX = 800 + (x - 800) * 0.16;
    planks.push(<line key={x} x1={topX} y1="520" x2={x} y2="1000" />);
  }
  const seams: ReactElement[] = [];
  let y = 520;
  let step = 26;
  while (y < 1000) {
    seams.push(<line key={y} x1="-200" y1={y} x2="1800" y2={y} />);
    y += step;
    step *= 1.28;
  }
  const posts: ReactElement[] = [];
  for (let x = 40; x < 1640; x += 200) {
    posts.push(<rect key={x} x={x} y="430" width="18" height="92" rx="4" className="sbk-rail__post" />);
  }
  return (
    <svg className="sbk__svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sbk-deck-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a8fa6" />
          <stop offset="1" stopColor="#cfe7d8" />
        </linearGradient>
        <linearGradient id="sbk-deck-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f7d92" />
          <stop offset="1" stopColor="#12485a" />
        </linearGradient>
        <linearGradient id="sbk-deck-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6b4a2a" />
          <stop offset="1" stopColor="#3b2616" />
        </linearGradient>
        <radialGradient id="sbk-deck-vig" cx="50%" cy="55%" r="75%">
          <stop offset="0.5" stopColor="#04090b" stopOpacity="0" />
          <stop offset="1" stopColor="#04090b" stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <rect width="1600" height="400" fill="url(#sbk-deck-sky)" />
      <rect y="400" width="1600" height="130" fill="url(#sbk-deck-sea)" />
      <path d="M0 402 H1600" stroke="#e8f6ee" strokeOpacity="0.5" strokeWidth="2" />
      <g stroke="#e8f6ee" strokeOpacity="0.25" strokeWidth="2" fill="none">
        <path d="M60 440 q40 -10 80 0 t80 0" /><path d="M520 470 q40 -10 80 0 t80 0" /><path d="M1080 450 q40 -10 80 0 t80 0" />
      </g>
      <polygon points="-200,520 1800,520 1800,1000 -200,1000" fill="url(#sbk-deck-wood)" />
      <g className="sbk-planks" strokeWidth="3">{planks}</g>
      <g className="sbk-seams" strokeWidth="2">{seams}</g>
      <rect y="500" width="1600" height="22" className="sbk-rail__bar" />
      <rect y="498" width="1600" height="5" className="sbk-rail__hi" />
      {posts}
      <rect y="420" width="1600" height="14" className="sbk-rail__bar" />
      <rect width="1600" height="1000" fill="url(#sbk-deck-vig)" />
    </svg>
  );
}

function CabinArt(): ReactElement {
  const portholes = [330, 800, 1270];
  return (
    <svg className="sbk__svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sbk-cabin-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c1d12" />
          <stop offset="1" stopColor="#1a110a" />
        </linearGradient>
        <linearGradient id="sbk-cabin-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd0dc" />
          <stop offset="0.5" stopColor="#d9efe0" />
          <stop offset="0.5" stopColor="#2f7a8e" />
          <stop offset="1" stopColor="#0f3c4c" />
        </linearGradient>
        <radialGradient id="sbk-cabin-glow" cx="50%" cy="0%" r="70%">
          <stop offset="0" stopColor="#ffcf7a" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#ef9c4a" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ef9c4a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sbk-cabin-vig" cx="50%" cy="40%" r="80%">
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.72" />
        </radialGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#sbk-cabin-wall)" />
      <g className="sbk-boards">
        {Array.from({ length: 27 }, (_, i) => <rect key={i} x={i * 60} y="0" width="2" height="760" />)}
      </g>
      <rect y="560" width="1600" height="14" className="sbk-cabin__rail" />
      <rect y="574" width="1600" height="190" className="sbk-cabin__dado" />
      <g className="sbk-boards sbk-boards--dado">
        {Array.from({ length: 27 }, (_, i) => <rect key={i} x={i * 60 + 28} y="574" width="2" height="190" />)}
      </g>
      <rect y="760" width="1600" height="240" className="sbk-cabin__floor" />
      <g className="sbk-seams" strokeWidth="2">
        {[790, 820, 860, 910, 970].map((y) => <line key={y} x1="0" y1={y} x2="1600" y2={y} />)}
      </g>
      {portholes.map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="310" r="132" className="sbk-porthole__rim" />
          <circle cx={cx} cy="310" r="112" fill="url(#sbk-cabin-sea)" />
          <path d={`M${cx - 112} 318 q28 -9 56 0 t56 0 t56 0 t56 0`} className="sbk-porthole__wave" />
          <circle cx={cx + 40} cy="262" r="16" fill="#fff6d8" opacity="0.85" />
          <circle cx={cx} cy="310" r="112" fill="none" className="sbk-porthole__inner" />
          <path d={`M${cx - 112} 310 H${cx + 112} M${cx} 198 V422`} className="sbk-porthole__bars" />
          {[0, 60, 120, 180, 240, 300].map((d) => {
            const [bx, by] = polar(cx, 310, 124, d).split(',');
            return <circle key={d} cx={bx} cy={by} r="5" className="sbk-porthole__bolt" />;
          })}
        </g>
      ))}
      <path d="M800 0 V86" className="sbk-lamp__cord" />
      <path d="M770 128 q30 -52 60 0 z" className="sbk-lamp__shade" />
      <ellipse cx="800" cy="138" rx="22" ry="12" fill="#ffe9ad" />
      <rect width="1600" height="1000" fill="url(#sbk-cabin-glow)" />
      <rect width="1600" height="1000" fill="url(#sbk-cabin-vig)" />
    </svg>
  );
}

function SeaArt({ tone }: { tone: BackdropTone }): ReactElement {
  const wave = 'M0 0 q100 -34 200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 t200 0 V300 H0 z';
  return (
    <svg className="sbk__svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`sbk-sky-${tone}`} x1="0" y1="0" x2="0" y2="1">
          {tone === 'day' ? (<><stop offset="0" stopColor="#4aa3c8" /><stop offset="1" stopColor="#dff1e2" /></>) : null}
          {tone === 'dusk' ? (<><stop offset="0" stopColor="#2e3a6e" /><stop offset="0.6" stopColor="#d9728a" /><stop offset="1" stopColor="#f7c984" /></>) : null}
          {tone === 'night' ? (<><stop offset="0" stopColor="#040a18" /><stop offset="1" stopColor="#173a58" /></>) : null}
        </linearGradient>
        <linearGradient id={`sbk-water-${tone}`} x1="0" y1="0" x2="0" y2="1">
          {tone === 'day' ? (<><stop offset="0" stopColor="#3b9bb3" /><stop offset="1" stopColor="#0f4358" /></>) : null}
          {tone === 'dusk' ? (<><stop offset="0" stopColor="#7a5a86" /><stop offset="1" stopColor="#152a48" /></>) : null}
          {tone === 'night' ? (<><stop offset="0" stopColor="#12304a" /><stop offset="1" stopColor="#040c16" /></>) : null}
        </linearGradient>
        <radialGradient id={`sbk-sun-${tone}`}>
          <stop offset="0" stopColor={tone === 'night' ? '#f3f1e2' : '#fff3c4'} />
          <stop offset="0.35" stopColor={tone === 'night' ? '#cfd9e6' : '#ffd98a'} stopOpacity="0.9" />
          <stop offset="1" stopColor={tone === 'night' ? '#8fb0d0' : '#ffb868'} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="560" fill={`url(#sbk-sky-${tone})`} />
      {tone === 'night' ? (
        <g fill="#f3f1e2">
          {[[120, 80, 2], [260, 200, 1.6], [420, 120, 2.2], [610, 60, 1.6], [900, 140, 2], [1180, 70, 2.4], [1380, 190, 1.8], [1500, 110, 2], [760, 260, 1.4], [330, 310, 1.4]].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>
      ) : null}
      <circle cx={tone === 'night' ? 1180 : 1050} cy={tone === 'dusk' ? 520 : tone === 'night' ? 210 : 280} r={tone === 'night' ? 230 : 260} fill={`url(#sbk-sun-${tone})`} />
      <circle cx={tone === 'night' ? 1180 : 1050} cy={tone === 'dusk' ? 520 : tone === 'night' ? 210 : 280} r={tone === 'night' ? 46 : 54} fill={tone === 'night' ? '#f7f5e8' : '#fff6d4'} />
      <g className={`sbk-cloud sbk-cloud--${tone}`}>
        <ellipse cx="300" cy="170" rx="150" ry="26" /><ellipse cx="380" cy="150" rx="100" ry="26" />
        <ellipse cx="1300" cy="110" rx="170" ry="24" /><ellipse cx="1220" cy="130" rx="90" ry="20" />
      </g>
      <rect y="556" width="1600" height="444" fill={`url(#sbk-water-${tone})`} />
      <path d="M0 558 H1600" stroke="#fff" strokeOpacity={tone === 'night' ? 0.2 : 0.45} strokeWidth="2" />
      <g className="sbk-waves">
        <g transform="translate(0 600)"><path className="sbk-wave sbk-wave--a" d={wave} /></g>
        <g transform="translate(0 700)"><path className="sbk-wave sbk-wave--b" d={wave} /></g>
        <g transform="translate(0 810)"><path className="sbk-wave sbk-wave--c" d={wave} /></g>
      </g>
    </svg>
  );
}

/** Lớp nền toàn sân khấu (`aria-hidden`), thuần CSS/SVG. `tone` chỉ ảnh hưởng `sea` và phủ màu nhẹ lên các nền còn lại. */
export function StageBackdrop({ kind, tone = 'day' }: StageBackdropProps): ReactElement {
  return (
    <div className={`sbk sbk--${kind}`} data-kind={kind} data-tone={tone} aria-hidden="true">
      {kind === 'chart' ? <ChartArt /> : null}
      {kind === 'deck' ? <DeckArt /> : null}
      {kind === 'cabin' ? <CabinArt /> : null}
      {kind === 'sea' ? <SeaArt tone={tone} /> : null}
      {kind === 'harbor' ? <div className="sbk__photo" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/foosha.jpg)` }} /> : null}
      <div className="sbk__shade" />
    </div>
  );
}
