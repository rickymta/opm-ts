/**
 * Bộ dùng chung của các chân dung — nét viền, bảng màu, phụ kiện nhỏ.
 * SVG nguyên bản vẽ bằng mã; mọi id (gradient/clipPath) lấy qua `useId`.
 */
import { useId } from 'react';
import type { ReactElement } from 'react';

/** Mực viền chung, tối hơn nền giao diện một bậc. */
export const INK = '#06121a';
/** Nét viền khối chính (2.5 trong hộp 120). */
export const S = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
/** Nét viền chi tiết nhỏ. */
export const S2 = { ...S, strokeWidth: 1.8 } as const;

/** Vật liệu hàng hải dùng chung cho cả hai phe. */
export const MAT = {
  wood: '#a9774a', woodHl: '#cf9d6a', woodDk: '#6b4526',
  rope: '#d9c08a', ropeDk: '#9a8050',
  iron: '#8a99a3', ironHl: '#c3ced5', ironDk: '#3d4b56',
  brass: '#d9a441', brassHl: '#f3cf7a', brassDk: '#8a6420',
  sail: '#eef4f2', glass: '#bfeaff',
} as const;

/** Tông da (sáng → sẫm). */
export const SKIN = { a: '#ecc19c', b: '#d8a077', c: '#b97f58', d: '#8f5d3f' } as const;

/** Phe ta — băng Sóng Bạc: lam / ngọc / bạc. */
export const CREW = {
  navy: '#1d3a6b', navyDk: '#0e2040', blue: '#3a7fc0', sky: '#3fb8ff', pale: '#bfe6ff',
  teal: '#1fa894', tealDk: '#0f6157', jade: '#4fe0a8', mint: '#c9f5e4',
  silver: '#dbe7ee', slate: '#5f7f96', slateDk: '#35566f',
} as const;

/** Khu 1 — băng Móc Sắt: đỏ gạch / hổ phách / sắt gỉ. */
export const HOOK = {
  brick: '#b5482c', brickDk: '#6a2817', rust: '#d9653a', ember: '#ff8a5c',
  amber: '#ffb347', glow: '#ffd27a', soot: '#3a2a26', ale: '#e9a23b', foam: '#fff1d0',
} as const;

/** Khu 2 — sinh vật rạn: tím san hô / hồng / cam lửa. */
export const REEF = {
  coral: '#c05ad6', coralDk: '#6a2a86', coralHl: '#e39df2', pink: '#ff7fb0', pinkDk: '#b23a6e',
  flame: '#ff8a3c', flameHl: '#ffd27a', venom: '#d8ff5a', sand: '#e8cf9a', shell: '#d9653a', shellDk: '#8a3320',
} as const;

/** Khu 3 — hạm đội Sấm: mận sẫm / đồng / chớp vàng. */
export const STORM = {
  plum: '#7a2f55', plumDk: '#3d1830', plumHl: '#b0527d', wine: '#9a3340',
  copper: '#c8763a', copperHl: '#eba36a', copperDk: '#7a421c',
  bolt: '#ffd84d', boltHl: '#fff6c2', cloud: '#5a4a66', cloudDk: '#2e2438',
} as const;

/** Bóng đổ dưới chân (cho vật thể/sinh vật đứng trên nền). */
export function Shadow({ cx = 60, cy = 110, rx = 34 }: { cx?: number; cy?: number; rx?: number }): ReactElement {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={4.5} fill="#000" opacity={0.35} />;
}

/** Ống/dây/cán có viền mực: hai nét chồng nhau. `dash` thêm vân (dây thừng, xích). */
export function Tube({ d, w = 6, c, dash, cap = 'round' }: { d: string; w?: number; c: string; dash?: string; cap?: 'round' | 'butt' }): ReactElement {
  return (
    <g fill="none" strokeLinecap={cap} strokeLinejoin="round">
      <path d={d} stroke={INK} strokeWidth={w + 4.5} />
      <path d={d} stroke={c} strokeWidth={w} />
      {dash ? <path d={d} stroke={INK} strokeWidth={Math.max(1, w - 2)} strokeDasharray={dash} strokeLinecap="butt" opacity={0.5} /> : null}
    </g>
  );
}

/** Tia sét / đường phát sáng: quầng mờ + lõi. */
export function Bolt({ d, c, w = 3, halo }: { d: string; c: string; w?: number; halo?: string }): ReactElement {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={halo ?? c} strokeWidth={w + 4} opacity={0.35} />
      <path d={d} stroke={c} strokeWidth={w} />
    </g>
  );
}

/** Quầng sáng toả tròn (id duy nhất). */
export function Glow({ cx, cy, r, c, o = 0.8 }: { cx: number; cy: number; r: number; c: string; o?: number }): ReactElement {
  const id = useId().replace(/:/g, '');
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={c} stopOpacity={o} />
          <stop offset="1" stopColor={c} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-glow)`} />
    </g>
  );
}

/** Đinh tán / đầu đinh. */
export function Rivet({ x, y, c, r = 1.8 }: { x: number; y: number; c: string; r?: number }): ReactElement {
  return <circle cx={x} cy={y} r={r} fill={c} stroke={INK} strokeWidth={1} />;
}

/** Hai mắt chấm mực — quy ước mặt người của cả bộ (không vẽ mũi/miệng ở mức 'low'). */
export function Eyes({ x1, x2, y, r = 2.6 }: { x1: number; x2: number; y: number; r?: number }): ReactElement {
  return (
    <g fill={INK}>
      <circle cx={x1} cy={y} r={r} />
      <circle cx={x2} cy={y} r={r} />
    </g>
  );
}
