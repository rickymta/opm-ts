/**
 * Tranh hải đồ nguyên bản (SVG nội tuyến, chỉ nét mực + mảng màu phẳng) cho từng vùng biển của màn Chiến dịch:
 * bàn vẽ 750 × 746. Kiểu tranh lấy theo chỉ số vùng (`artKindOf`): 0 = vịnh có hải đăng và cầu tàu, 1 = rạn san hô
 * nổi, 2 = vành đai bão. Không ảnh ngoài, không chữ (toàn bộ tên/nhãn nằm ở lớp nút của cảnh).
 */
import type { ReactElement } from 'react';
import { BOARD_H, BOARD_W } from './chartLayout';

/** Bộ sinh số giả ngẫu nhiên có hạt giống: tranh luôn giống nhau giữa các lần vẽ. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Nét sóng nhỏ rải trên mặt nước (tránh các ô chữ nhật cho trước). */
function Waves({ seed, count, avoid = [] }: { seed: number; count: number; avoid?: readonly [number, number, number, number][] }): ReactElement {
  const r = rng(seed);
  const items: ReactElement[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = 30 + r() * (BOARD_W - 90);
    const y = 30 + r() * (BOARD_H - 60);
    const w = 22 + r() * 22;
    if (avoid.some(([x0, y0, x1, y1]) => x > x0 - w && x < x1 && y > y0 && y < y1)) continue;
    items.push(<path key={i} d={`M ${x.toFixed(0)} ${y.toFixed(0)} q ${w / 4} -7 ${w / 2} 0 t ${w / 2} 0`} />);
  }
  return <g className="cs-art__wave">{items}</g>;
}

/** Hoa gió tám hướng. */
function Rose({ x, y, r }: { x: number; y: number; r: number }): ReactElement {
  const pts = (len: number, deg: number, half: number): string => {
    const a = ((deg - 90) * Math.PI) / 180;
    const l = ((deg - 90 - half) * Math.PI) / 180;
    const rr = ((deg - 90 + half) * Math.PI) / 180;
    return `${x + len * Math.cos(a)},${y + len * Math.sin(a)} ${x + r * 0.16 * Math.cos(rr)},${y + r * 0.16 * Math.sin(rr)} ${x},${y} ${x + r * 0.16 * Math.cos(l)},${y + r * 0.16 * Math.sin(l)}`;
  };
  return (
    <g className="cs-art__rose">
      <circle className="cs-art__ink" cx={x} cy={y} r={r * 0.82} />
      <circle className="cs-art__ink cs-art__ink--thin" cx={x} cy={y} r={r * 0.92} strokeDasharray="2 5" />
      {[45, 135, 225, 315].map((d) => (
        <polygon key={d} className="cs-art__ink cs-art__fill-paper" points={pts(r * 0.62, d, 22)} />
      ))}
      {[0, 90, 180, 270].map((d) => (
        <polygon key={d} className="cs-art__ink cs-art__fill-ink" points={pts(r, d, 24)} />
      ))}
      <circle className="cs-art__ink cs-art__fill-brass" cx={x} cy={y} r={r * 0.1} />
    </g>
  );
}

/** Khung kinh vĩ tuyến: viền mực kép + vạch chia độ quanh bàn vẽ. */
function Neatline(): ReactElement {
  const ticks: ReactElement[] = [];
  for (let x = 20; x < BOARD_W - 10; x += 25) {
    const big = (x - 20) % 100 === 0;
    ticks.push(<path key={`t${x}`} d={`M ${x} 10 v ${big ? 12 : 7} M ${x} ${BOARD_H - 10} v ${big ? -12 : -7}`} />);
  }
  for (let y = 20; y < BOARD_H - 10; y += 25) {
    const big = (y - 20) % 100 === 0;
    ticks.push(<path key={`l${y}`} d={`M 10 ${y} h ${big ? 12 : 7} M ${BOARD_W - 10} ${y} h ${big ? -12 : -7}`} />);
  }
  return (
    <g className="cs-art__neat">
      <rect className="cs-art__ink" x="8" y="8" width={BOARD_W - 16} height={BOARD_H - 16} />
      <rect className="cs-art__ink cs-art__ink--thin" x="26" y="26" width={BOARD_W - 52} height={BOARD_H - 52} />
      <g className="cs-art__ink cs-art__ink--thin">{ticks}</g>
    </g>
  );
}

/** Đèn biển: tháp sọc, buồng đèn, tia sáng. */
function Lighthouse({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactElement {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <polygon className="cs-art__beam" points="0,-118 -190,-170 -190,-70" />
      <polygon className="cs-art__beam" points="0,-118 190,-170 190,-70" />
      <polygon className="cs-art__ink cs-art__fill-paper" points="-26,0 26,0 17,-96 -17,-96" />
      <polygon className="cs-art__ink cs-art__fill-coral" points="-23.5,-24 23.5,-24 21,-46 -21,-46" />
      <polygon className="cs-art__ink cs-art__fill-coral" points="-19,-62 19,-62 17,-84 -17,-84" />
      <rect className="cs-art__ink cs-art__fill-ink" x="-22" y="-104" width="44" height="9" />
      <rect className="cs-art__ink cs-art__fill-brass" x="-14" y="-124" width="28" height="20" />
      <polygon className="cs-art__ink cs-art__fill-ink" points="-18,-124 18,-124 0,-142" />
      <path className="cs-art__ink" d="M -42 6 q 42 -16 84 0" />
    </g>
  );
}

/** Mỏ neo gãy đôi nằm dưới đáy vịnh. */
function BrokenAnchor({ x, y }: { x: number; y: number }): ReactElement {
  return (
    <g transform={`translate(${x} ${y}) rotate(-14)`} className="cs-art__ink cs-art__fill-none cs-art__thick">
      <circle cx="0" cy="-70" r="13" />
      <path d="M -26 -46 h 52" />
      <path d="M 0 -57 V -8" />
      <path d="M 0 22 V 60" />
      <path d="M -56 28 q 4 40 56 46 q 52 -6 56 -46" />
      <path d="M -66 34 l 10 -16 l 14 14 M 66 34 l -10 -16 l -14 14" />
      <path className="cs-art__crack" d="M -9 -8 l 12 8 l -12 8 l 12 8 l -3 6" />
    </g>
  );
}

/** Cụm san hô phân nhánh (đệ quy, tất định). */
function Coral({ x, y, h, seed }: { x: number; y: number; h: number; seed: number }): ReactElement {
  const r = rng(seed);
  const parts: string[] = [];
  const grow = (px: number, py: number, ang: number, len: number, depth: number): void => {
    const nx = px + Math.cos(ang) * len;
    const ny = py + Math.sin(ang) * len;
    parts.push(`M ${px.toFixed(1)} ${py.toFixed(1)} L ${nx.toFixed(1)} ${ny.toFixed(1)}`);
    if (depth <= 0) return;
    grow(nx, ny, ang - 0.5 - r() * 0.25, len * 0.72, depth - 1);
    grow(nx, ny, ang + 0.5 + r() * 0.25, len * 0.72, depth - 1);
    if (r() > 0.55) grow(nx, ny, ang + (r() - 0.5) * 0.3, len * 0.6, depth - 1);
  };
  grow(x, y, -Math.PI / 2, h * 0.34, 3);
  return (
    <g>
      <path className="cs-art__coral-back" d={parts.join(' ')} />
      <path className="cs-art__coral" d={parts.join(' ')} />
    </g>
  );
}

function Islet({ d, seed }: { d: string; seed: number }): ReactElement {
  void seed;
  return (
    <g>
      <path className="cs-art__shoal" d={d} />
      <path className="cs-art__ink cs-art__land" d={d} />
      <path className="cs-art__hatch" d={d} />
    </g>
  );
}

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactElement {
  return (
    <path
      className="cs-art__ink cs-art__cloud"
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M -70 20 q -34 0 -30 -26 q 4 -24 34 -20 q 6 -34 44 -30 q 30 2 36 28 q 38 -8 46 22 q 4 26 -26 26 Z"
    />
  );
}

function Bolt({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactElement {
  return <polygon className="cs-art__ink cs-art__fill-brass" transform={`translate(${x} ${y}) scale(${s})`} points="0,0 -20,46 -2,44 -16,92 28,34 8,36 22,0" />;
}

/* ───────── ba kiểu hải đồ ───────── */

function Bay(): ReactElement {
  return (
    <>
      <Waves seed={11} count={60} avoid={[[0, 0, 190, 746]]} />
      {/* bờ phía tây: vịnh khuyết */}
      <path className="cs-art__shoalfill" d="M 0 0 H 236 C 214 70 156 96 150 166 C 144 236 188 276 160 340 C 134 400 84 410 76 478 C 70 542 124 574 104 640 C 92 686 56 712 0 746 Z" />
      <path className="cs-art__ink cs-art__land" d="M 0 0 H 214 C 192 66 134 92 128 160 C 122 228 166 268 138 330 C 112 388 64 398 56 462 C 50 524 100 556 82 622 C 72 666 38 696 0 724 Z" />
      <path className="cs-art__hatch" d="M 0 0 H 214 C 192 66 134 92 128 160 C 122 228 166 268 138 330 C 112 388 64 398 56 462 C 50 524 100 556 82 622 C 72 666 38 696 0 724 Z" />
      {/* mũi đất + hải đăng */}
      <Lighthouse x={118} y={190} s={0.95} />
      <path className="cs-art__ink cs-art__fill-none" d="M 80 196 q 38 -10 76 0" />
      {/* cầu tàu */}
      <g className="cs-art__pier">
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <path className="cs-art__ink cs-art__fill-wood" d={`M 80 ${366 + i * 58} H 228 v 12 H 80 Z`} />
            <path className="cs-art__ink" d={`M 140 ${378 + i * 58} v 14 M 188 ${378 + i * 58} v 14 M 228 ${366 + i * 58} v 26`} />
          </g>
        ))}
      </g>
      {/* đá ngầm + cột buồm đắm */}
      <g transform="translate(610 92)">
        <path className="cs-art__ink cs-art__land" d="M -70 34 l 22 -40 l 20 14 l 22 -34 l 26 40 l 24 -10 l 20 30 Z" />
        <path className="cs-art__ink cs-art__fill-none cs-art__thick" d="M 10 -10 v -78 M 10 -76 l 38 14 M 10 -50 l -30 8" />
        <path className="cs-art__ink cs-art__fill-paper" d="M 10 -76 l 38 14 l -38 10 Z" />
      </g>
      <BrokenAnchor x={640} y={600} />
      <Rose x={640} y={440} r={50} />
      <Neatline />
    </>
  );
}

function Reef(): ReactElement {
  const bubbles = [[260, 150, 9], [284, 120, 6], [300, 160, 5], [470, 640, 8], [494, 612, 5], [90, 560, 7], [640, 300, 6], [660, 330, 9], [330, 360, 6]] as const;
  return (
    <>
      <Waves seed={23} count={55} />
      <Islet d="M 540 90 q 40 -34 90 -6 q 38 22 14 56 q -30 30 -84 22 q -44 -14 -20 -72 Z" seed={1} />
      <Islet d="M 22 450 q 14 -40 62 -36 q 46 6 44 42 q -8 36 -54 42 q -52 -2 -52 -48 Z" seed={2} />
      <Islet d="M 590 400 q 30 -34 80 -20 q 48 20 24 62 q -34 30 -86 14 q -34 -22 -18 -56 Z" seed={3} />
      <Islet d="M 250 640 q 30 -40 100 -30 q 56 14 36 56 q -36 34 -102 18 q -50 -14 -34 -44 Z" seed={4} />
      <Coral x={586} y={104} h={110} seed={5} />
      <Coral x={80} y={428} h={84} seed={6} />
      <Coral x={642} y={420} h={100} seed={7} />
      <Coral x={316} y={650} h={112} seed={8} />
      {/* sứa lớn */}
      <g transform="translate(250 110)">
        <path className="cs-art__ink cs-art__fill-coral" d="M -50 0 q 0 -52 50 -52 q 50 0 50 52 q -25 -12 -50 0 q -25 -12 -50 0 Z" />
        <path className="cs-art__ink cs-art__fill-none" d="M -30 -2 q -6 30 4 56 M -10 -2 q 8 28 -2 66 M 12 -2 q -8 34 4 60 M 32 -2 q 8 26 -2 50" />
        <path className="cs-art__ink cs-art__ink--thin cs-art__fill-none" d="M -30 -30 q 30 -14 60 0" />
      </g>
      {bubbles.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} className="cs-art__ink cs-art__ink--thin cs-art__fill-none" cx={x} cy={y} r={r} />
      ))}
      <Rose x={84} y={650} r={50} />
      <Neatline />
    </>
  );
}

function Storm(): ReactElement {
  const rings: ReactElement[] = [];
  for (let i = 0; i < 7; i += 1) {
    const rx = 64 + i * 46;
    const ry = 50 + i * 38;
    rings.push(
      <ellipse
        key={i}
        className="cs-art__swirl"
        cx="440"
        cy="450"
        rx={rx}
        ry={ry}
        strokeDasharray={`${70 + i * 26} ${22 + i * 10}`}
        transform={`rotate(${i * 38} 440 450)`}
      />,
    );
  }
  return (
    <>
      <Waves seed={37} count={50} avoid={[[330, 340, 560, 560]]} />
      {rings}
      <Cloud x={120} y={120} s={1.2} />
      <Cloud x={650} y={110} s={1} />
      <Cloud x={90} y={690} s={0.9} />
      <Cloud x={660} y={670} s={1.1} />
      <Bolt x={560} y={150} s={0.9} />
      <Bolt x={250} y={90} s={0.7} />
      <Bolt x={46} y={490} s={0.6} />
      {/* đảo cột thu lôi */}
      <g transform="translate(610 560)">
        <path className="cs-art__ink cs-art__land" d="M -64 30 q 10 -30 60 -26 q 56 -2 66 26 Z" />
        <path className="cs-art__hatch" d="M -64 30 q 10 -30 60 -26 q 56 -2 66 26 Z" />
        <path className="cs-art__ink cs-art__fill-none cs-art__thick" d="M -20 4 V -90 M 24 4 V -70 M -20 -90 l -8 -16 M -20 -90 l 8 -16 M -20 -90 l 0 -22 M 24 -70 l -6 -14 M 24 -70 l 6 -14" />
        <circle className="cs-art__ink cs-art__fill-brass" cx="-20" cy="-114" r="5" />
      </g>
      <Rose x={655} y={330} r={44} />
      <Neatline />
    </>
  );
}

const KINDS = [Bay, Reef, Storm] as const;

export function RegionArt({ kind }: { kind: number }): ReactElement {
  const Art = KINDS[kind % KINDS.length]!;
  return (
    <svg className="cs-art" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="cs-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <path d="M 0 0 V 9" className="cs-art__hatchline" />
        </pattern>
      </defs>
      <rect className="cs-art__sea" width={BOARD_W} height={BOARD_H} />
      <Art />
    </svg>
  );
}
