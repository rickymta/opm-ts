/**
 * Tranh Trạm Tiếp Tế (CSS/SVG nguyên bản, không ảnh ngoài): kho hàng có cửa lớn, chồng thùng 5 bậc đầy dần,
 * phuy, cần cẩu, cờ đuôi nheo và rương hằng ngày. Màu lấy từ toà Trạm Tiếp Tế ngoài sảnh (`HubWorld.tsx`) để nhất quán.
 * Hoạt ảnh nằm ở `SupplyScene.css` (lắc móc, nhấp nháy quầng cờ, thùng bị lấy đi, nắp rương).
 */
import type { ReactElement } from 'react';

const INK = '#1b2a33';
const WALL = '#d9c9a0';
const BLUE = '#2c6c86';
const WOOD = '#8a5a30';
const CRATE_A = '#a2683a';
const CRATE_B = '#b98a55';
const BRASS = '#c9973f';
const BRASS_HI = '#efc56e';
const DOCK = '#8b6a40';
const ROPE = '#cdb27c';

const TIER_H = 72;
const FLOOR_Y = 640;
const CRATE_X = [150, 240, 330] as const;

function Crate(props: { x: number; y: number; alt: boolean }): ReactElement {
  const { x, y, alt } = props;
  return (
    <g>
      <rect x={x} y={y} width="80" height="68" rx="3" fill={alt ? CRATE_B : CRATE_A} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <rect x={x + 7} y={y + 7} width="66" height="54" fill="none" stroke={INK} strokeOpacity=".55" strokeWidth="2.5" />
      <path d={`M ${x + 7} ${y + 7} L ${x + 73} ${y + 61} M ${x + 73} ${y + 7} L ${x + 7} ${y + 61}`} stroke={INK} strokeWidth="3" />
      <rect x={x + 33} y={y + 29} width="14" height="10" rx="2" fill={BRASS} stroke={INK} strokeWidth="2" />
    </g>
  );
}

function Tier(props: { index: number }): ReactElement {
  const y = FLOOR_Y - TIER_H * props.index + 2;
  return (
    <g className={`sp-tier sp-tier--${props.index}`}>
      {CRATE_X.map((x, i) => <Crate key={x} x={x} y={y} alt={(props.index + i) % 2 === 0} />)}
    </g>
  );
}

function Barrel(props: { x: number; index: number }): ReactElement {
  const { x } = props;
  return (
    <g className={`sp-barrel sp-barrel--${props.index}`}>
      <path d={`M ${x - 20} 640 L ${x - 24} 608 Q ${x - 26} 580 ${x - 16} 566 L ${x + 16} 566 Q ${x + 26} 580 ${x + 24} 608 L ${x + 20} 640 Z`} fill={CRATE_A} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d={`M ${x - 24} 592 H ${x + 24} M ${x - 22} 624 H ${x + 22}`} stroke={INK} strokeWidth="5" />
      <path d={`M ${x - 8} 568 V 638 M ${x + 8} 568 V 638`} stroke={INK} strokeOpacity=".35" strokeWidth="2.5" />
      <ellipse cx={x} cy="566" rx="16" ry="5" fill={CRATE_B} stroke={INK} strokeWidth="3" />
    </g>
  );
}

function Bollard(props: { x: number; flip?: boolean }): ReactElement {
  const { x, flip } = props;
  const s = flip ? -1 : 1;
  return (
    <g>
      <path d={`M ${x} 646 C ${x + 6 * s} 690, ${x + 80 * s} 676, ${x + 110 * s} 724`} fill="none" stroke={INK} strokeWidth="11" strokeLinecap="round" />
      <path d={`M ${x} 646 C ${x + 6 * s} 690, ${x + 80 * s} 676, ${x + 110 * s} 724`} fill="none" stroke={ROPE} strokeWidth="6" strokeLinecap="round" strokeDasharray="10 4" />
      <rect x={x - 13} y="610" width="26" height="34" rx="7" fill="#2c3d46" stroke={INK} strokeWidth="3.5" />
      <ellipse cx={x} cy="612" rx="16" ry="6" fill="#3f5661" stroke={INK} strokeWidth="3" />
      <path d={`M ${x - 14} 624 Q ${x} 634 ${x + 14} 624`} fill="none" stroke={ROPE} strokeWidth="6" />
    </g>
  );
}

export interface SupplyDepotArtProps {
  /** 0..5 bậc thùng đang có trong kho. */
  level: number;
  /** Số bậc vừa bị lấy đi — vẽ "bóng" trượt đi khi nhận (chỉ khi `ghostKey` đổi). */
  ghostLevel: number;
  ghostKey: number;
  full: boolean;
  locked: boolean;
}

/** Kho hàng + bến gỗ + cần cẩu. viewBox 820 × 760, đáy = mép bến. */
export function SupplyDepotArt({ level, ghostLevel, ghostKey, full, locked }: SupplyDepotArtProps): ReactElement {
  const barrels = locked ? 0 : Math.ceil(level / 2);
  return (
    <svg className="sp-art" viewBox="0 0 820 760" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="sp-glow-grad" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={BRASS_HI} stopOpacity=".95" />
          <stop offset="1" stopColor={BRASS_HI} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sp-dark-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120c06" />
          <stop offset="1" stopColor="#2c1e11" />
        </linearGradient>
      </defs>

      {/* cần cẩu gỗ (sau kho một chút để móc treo lên phía trước kho) */}
      <g className="sp-crane">
        <path d="M 761 330 L 662 226" stroke={INK} strokeWidth="14" strokeLinecap="round" />
        <path d="M 761 330 L 662 226" stroke={WOOD} strokeWidth="8" strokeLinecap="round" />
        <rect x="744" y="204" width="18" height="438" fill={WOOD} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="596" y="206" width="166" height="18" rx="3" fill="#a2683a" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M 728 642 L 744 600 M 778 642 L 762 600" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <circle cx="630" cy="215" r="7" fill={BRASS} stroke={INK} strokeWidth="2.5" />
        <g className="sp-hook">
          <path d="M 630 222 V 352" stroke={INK} strokeWidth="6" />
          <path d="M 630 222 V 352" stroke={ROPE} strokeWidth="3" />
          <path d="M 622 352 q 8 16 16 0" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d="M 622 352 q 8 16 16 0" fill="none" stroke={BRASS_HI} strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="630" cy="388" rx="32" ry="28" fill="#b98a55" stroke={INK} strokeWidth="3.5" />
          <path d="M 604 372 Q 630 394 656 372 M 600 394 Q 630 418 660 394 M 616 362 L 640 412 M 646 362 L 620 412" fill="none" stroke={INK} strokeOpacity=".6" strokeWidth="2.5" />
          <path d="M 616 352 L 630 362 L 644 352" fill="none" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        </g>
      </g>

      {/* kho hàng */}
      <g className="sp-house">
        <rect x="80" y="180" width="420" height="462" fill={WALL} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <path d="M 80 180 V 642 M 128 244 V 642 M 432 244 V 642 M 500 180 V 642" stroke={INK} strokeOpacity=".3" strokeWidth="3" />
        <path d="M 80 420 H 128 M 432 420 H 500 M 80 520 H 128 M 432 520 H 500" stroke={INK} strokeOpacity=".22" strokeWidth="3" />
        <circle cx="104" cy="332" r="17" fill="#9fd7e3" stroke={INK} strokeWidth="3.5" />
        <path d="M 87 332 H 121 M 104 315 V 349" stroke={INK} strokeWidth="2.5" />
        <circle cx="466" cy="332" r="17" fill="#9fd7e3" stroke={INK} strokeWidth="3.5" />
        <path d="M 449 332 H 483 M 466 315 V 349" stroke={INK} strokeWidth="2.5" />
        {/* mái */}
        <path d="M 44 210 L 290 78 L 536 210 Z" fill={BLUE} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <path d="M 78 196 L 290 90 L 502 196 M 112 182 L 290 104 L 468 182" fill="none" stroke="#3b88a8" strokeWidth="6" strokeLinecap="round" />
        <path d="M 44 210 L 536 210" stroke={INK} strokeWidth="6" />
        {/* biển đồng thau trên cửa */}
        <rect x="236" y="214" width="108" height="30" rx="6" fill={BRASS} stroke={INK} strokeWidth="3.5" />
        <rect x="270" y="219" width="40" height="20" rx="2" fill={CRATE_A} stroke={INK} strokeWidth="2.5" />
        <path d="M 270 219 L 310 239 M 310 219 L 270 239" stroke={INK} strokeWidth="2" />
        {/* khung cửa lớn */}
        <rect x="140" y="262" width="280" height="378" fill="url(#sp-dark-grad)" />
        <path d="M 150 262 V 640 M 410 262 V 640" stroke="#000" strokeOpacity=".25" strokeWidth="2" />
        <path d="M 140 262 H 420" stroke="#000" strokeOpacity=".35" strokeWidth="14" />
        <rect x="128" y="244" width="304" height="18" fill={WOOD} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="128" y="244" width="12" height="398" fill={WOOD} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="420" y="244" width="12" height="398" fill={WOOD} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />

        {/* 5 bậc chỗ trống (nét đứt) + thùng thật */}
        {!locked ? (
          <g>
            {[1, 2, 3, 4, 5].map((i) => (
              <g key={`e${i}`} className={`sp-slot sp-slot--${i}`} opacity={i > level ? 1 : 0}>
                {CRATE_X.map((x) => (
                  <rect key={x} x={x} y={FLOOR_Y - TIER_H * i + 2} width="80" height="68" rx="3" fill="none" stroke={BRASS_HI} strokeOpacity=".3" strokeWidth="3" strokeDasharray="9 7" />
                ))}
              </g>
            ))}
            {[1, 2, 3, 4, 5].filter((i) => i <= level).map((i) => <Tier key={i} index={i} />)}
            {ghostLevel > 0 ? (
              <g key={`g${ghostKey}`} className="sp-ghost">
                {Array.from({ length: Math.min(5, ghostLevel) }, (_, k) => k + 1).map((i) => <Tier key={i} index={i} />)}
              </g>
            ) : null}
          </g>
        ) : (
          <g className="sp-doors">
            <rect x="140" y="262" width="140" height="378" fill="#6b4a2a" stroke={INK} strokeWidth="4" />
            <rect x="280" y="262" width="140" height="378" fill="#6b4a2a" stroke={INK} strokeWidth="4" />
            <path d="M 140 330 H 420 M 140 400 H 420 M 140 470 H 420 M 140 540 H 420 M 140 610 H 420 M 210 262 V 640 M 350 262 V 640" stroke={INK} strokeOpacity=".55" strokeWidth="3" />
            <path d="M 140 640 L 280 262 M 420 640 L 280 262" stroke={INK} strokeOpacity=".4" strokeWidth="8" />
            <path d="M 132 300 L 428 600" stroke={INK} strokeWidth="14" strokeLinecap="round" />
            <path d="M 132 300 L 428 600" stroke="#9aa7ad" strokeWidth="7" strokeLinecap="round" strokeDasharray="16 7" />
            <path d="M 428 300 L 132 600" stroke={INK} strokeWidth="14" strokeLinecap="round" />
            <path d="M 428 300 L 132 600" stroke="#9aa7ad" strokeWidth="7" strokeLinecap="round" strokeDasharray="16 7" />
            <path d="M 262 448 V 428 a 18 18 0 0 1 36 0 V 448" fill="none" stroke={INK} strokeWidth="9" />
            <path d="M 262 448 V 428 a 18 18 0 0 1 36 0 V 448" fill="none" stroke={BRASS_HI} strokeWidth="4" />
            <rect x="250" y="446" width="60" height="50" rx="8" fill={BRASS} stroke={INK} strokeWidth="4" />
            <circle cx="280" cy="466" r="7" fill={INK} />
            <path d="M 280 470 V 484" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          </g>
        )}
      </g>

      {/* phuy bên phải cửa */}
      {[0, 1, 2].filter((i) => i < barrels).map((i) => <Barrel key={i} x={[560, 612, 664][i]} index={i + 1} />)}

      {/* cờ đuôi nheo trên đỉnh mái */}
      <g className="sp-flagwrap">
        <circle className="sp-glow" cx="316" cy="46" r="52" fill="url(#sp-glow-grad)" />
        <rect x="287" y="20" width="6" height="64" fill="#3b2916" stroke={INK} strokeWidth="2" />
        <g className="sp-flag">
          <path d="M 293 28 L 348 36 L 322 46 L 348 56 L 293 64 Z" fill={BRASS} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <circle cx="306" cy="46" r="6" fill="#d9644c" stroke={INK} strokeWidth="2" />
        </g>
        <circle cx="290" cy="18" r="6" fill={BRASS_HI} stroke={INK} strokeWidth="3" />
      </g>

      {/* bến gỗ */}
      <g>
        <path d="M 0 640 H 820 V 760 H 0 Z" fill={DOCK} stroke={INK} strokeWidth="4" />
        <path d="M 0 646 H 820" stroke="#fff" strokeOpacity=".28" strokeWidth="5" />
        <path d="M 0 700 H 820 M 70 640 V 700 M 190 700 V 760 M 310 640 V 700 M 430 700 V 760 M 550 640 V 700 M 670 700 V 760 M 790 640 V 700" stroke={INK} strokeOpacity=".55" strokeWidth="3" />
        <path d="M 0 744 H 820" stroke={INK} strokeOpacity=".3" strokeWidth="3" />
      </g>
      <Bollard x={34} />
      <Bollard x={786} flip />
    </svg>
  );
}

/** Rương hằng ngày 160 × 140: nắp đóng + tia sáng khi còn rương; nắp mở, rỗng khi đã nhận. */
export function SupplyChestArt(props: { open: boolean; burst: boolean }): ReactElement {
  const { open, burst } = props;
  return (
    <svg className="sp-chest" viewBox="0 0 160 140" aria-hidden="true" focusable="false" data-open={open || undefined} data-burst={burst || undefined}>
      <g className="sp-rays" stroke={BRASS} strokeWidth="5" strokeLinecap="round">
        <path d="M 80 32 V 6" />
        <path d="M 46 40 L 28 18" />
        <path d="M 114 40 L 132 18" />
      </g>
      {/* thân rương */}
      <path d="M 18 66 H 142 V 128 Q 142 134 136 134 H 24 Q 18 134 18 128 Z" fill={CRATE_A} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <rect x="26" y="72" width="108" height="14" fill={open ? '#2c1e11' : 'none'} stroke="none" />
      <path d="M 18 100 H 142" stroke={INK} strokeOpacity=".4" strokeWidth="3" />
      <rect x="40" y="66" width="14" height="68" fill={BRASS} stroke={INK} strokeWidth="3" />
      <rect x="106" y="66" width="14" height="68" fill={BRASS} stroke={INK} strokeWidth="3" />
      <rect x="68" y="78" width="24" height="26" rx="4" fill={BRASS_HI} stroke={INK} strokeWidth="3.5" />
      <circle cx="80" cy="88" r="4" fill={INK} />
      <path d="M 80 90 V 98" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      {/* nắp: xoay quanh bản lề mép sau (trên) */}
      <g className="sp-lid" style={{ transformOrigin: '18px 66px' }}>
        <path d="M 18 66 V 46 Q 18 30 40 30 H 120 Q 142 30 142 46 V 66 Z" fill="#b98a55" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <rect x="40" y="32" width="14" height="34" fill={BRASS} stroke={INK} strokeWidth="3" />
        <rect x="106" y="32" width="14" height="34" fill={BRASS} stroke={INK} strokeWidth="3" />
      </g>
    </svg>
  );
}
