/**
 * Nền trang trí (aria-hidden): sơ đồ trạm, băng rôn khu vực, biểu tượng game. Toàn bộ nguyên bản.
 */
import type { ReactElement } from 'react';
import type { ZoneId } from '../../contracts/content';
import './Backdrop.css';

export type BackdropVariant = 'hub' | 'login' | 'battle' | 'ending';

/** Đường mạch cơ bản (viewBox 800×600) — dùng chung, mỗi variant thêm một nhánh riêng. */
const TRACES = [
  'M0,120 H140 L180,160 H360 L400,120 H800',
  'M0,300 H90 L130,340 H300 L340,300 H520 L560,340 H800',
  'M0,500 H220 L260,460 H460 L500,500 H800',
  'M180,0 V160 M360,160 V300 M520,300 V460 M260,460 V600',
];
const NODES: [number, number][] = [
  [140, 120], [360, 160], [400, 120], [130, 340], [340, 300], [560, 340], [260, 460], [500, 500], [520, 460], [180, 160],
];
const EXTRA: Record<BackdropVariant, string> = {
  hub: 'M600,0 V120 M600,120 L640,160 V300',
  login: 'M80,600 V420 L120,380 V300',
  battle: 'M0,60 H800 M0,560 H800 M400,60 V560',
  ending: 'M700,600 V340 L660,300 H520',
};
/** Đường chạy xung (một đường duy nhất theo variant). */
const PULSE: Record<BackdropVariant, string> = {
  hub: 'M0,120 H140 L180,160 H360 L400,120 H800',
  login: 'M0,300 H90 L130,340 H300 L340,300 H520 L560,340 H800',
  battle: 'M0,60 H800',
  ending: 'M0,500 H220 L260,460 H460 L500,500 H800',
};

export function SchematicBackdrop({ variant }: { variant: BackdropVariant }): ReactElement {
  return (
    <svg className={`sbd sbd--${variant}`} viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g className="sbd__trace">
        {TRACES.map((d) => <path key={d} d={d} />)}
        <path d={EXTRA[variant]} />
      </g>
      <g className="sbd__node">
        {NODES.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" />)}
      </g>
      {/* ký hiệu trạm: lục giác, tháp, ô vuông biến áp */}
      <g className="sbd__glyph">
        <polygon points="640,200 664,214 664,242 640,256 616,242 616,214" />
        <path d="M640,214 V242 M626,228 H654" />
        <path d="M90,200 L110,250 H70 Z M90,200 V170 M78,184 H102" />
        <rect x="660" y="400" width="44" height="34" rx="4" />
        <path d="M670,400 V386 M682,400 V386 M694,400 V386 M670,434 V448 M694,434 V448" />
        <circle cx="300" cy="545" r="16" /><circle cx="300" cy="545" r="7" />
      </g>
      <path className="sbd__pulse anim" d={PULSE[variant]} pathLength="800" />
    </svg>
  );
}

// ── Băng rôn khu vực ────────────────────────────────────────────────────────────────

function Docks(): ReactElement {
  return (
    <g>
      {/* cẩu trục */}
      <g className="zbd__shape">
        <path d="M60,160 V50 H200 M60,50 L110,18 H210 M140,50 V18 M200,50 V86" />
        <rect x="190" y="86" width="20" height="14" />
        <path d="M80,160 V70 M80,70 H48" />
      </g>
      {/* dây neo và mỏ neo */}
      <g className="zbd__line">
        <path d="M200,100 C240,130 300,100 340,140 S440,120 480,150" />
        <path d="M0,150 C80,120 160,150 250,140" />
      </g>
      <g className="zbd__shape">
        <path d="M400,60 V110 M388,72 H412 M382,100 Q384,114 400,114 Q416,114 418,100" />
        <circle cx="400" cy="54" r="6" />
        <path d="M520,160 V70 H600 M540,70 V160" />
        <path d="M470,160 V100 M455,100 H485" />
      </g>
      <g className="zbd__dot"><circle cx="340" cy="140" r="4" /><circle cx="480" cy="150" r="4" /><circle cx="200" cy="100" r="4" /></g>
    </g>
  );
}

function Garden(): ReactElement {
  return (
    <g>
      <g className="zbd__line">
        <path d="M0,130 H90 L110,110 H250 L270,130 H420 L440,110 H600" />
        <path d="M0,70 H60 L80,90 H200" />
      </g>
      {/* rễ treo */}
      <g className="zbd__shape">
        <path d="M120,0 C124,40 110,60 118,100 M138,0 C136,30 148,50 140,80 M330,0 C326,36 342,58 334,110" />
        <path d="M118,100 C108,104 104,112 108,120 M334,110 C346,116 348,126 342,134" />
        <path d="M470,0 C474,26 462,46 468,78 M488,0 C486,30 496,40 492,64" />
      </g>
      {/* quả bào tử + lá */}
      <g className="zbd__fill">
        <circle cx="140" cy="84" r="8" /><circle cx="468" cy="82" r="7" /><circle cx="492" cy="68" r="5" />
        <path d="M200,150 C210,120 240,114 262,120 C256,144 232,156 200,150 Z" />
        <path d="M540,150 C548,126 574,118 596,124 C590,146 566,156 540,150 Z" />
        <path d="M50,150 C58,130 80,124 98,130 C92,148 72,156 50,150 Z" />
      </g>
      <g className="zbd__dot"><circle cx="110" cy="110" r="4" /><circle cx="270" cy="130" r="4" /><circle cx="440" cy="110" r="4" /></g>
    </g>
  );
}

function Ring(): ReactElement {
  return (
    <g>
      {/* cung vành đai lớn */}
      <g className="zbd__line">
        <path d="M60,200 A260,260 0 0 1 560,200" />
        <path d="M110,200 A210,210 0 0 1 510,200" />
        <path d="M160,200 A160,160 0 0 1 460,200" />
      </g>
      {/* cuộn dây */}
      <g className="zbd__shape">
        <rect x="270" y="46" width="60" height="26" rx="4" />
        <path d="M280,46 V72 M290,46 V72 M300,46 V72 M310,46 V72 M320,46 V72" />
        <rect x="82" y="110" width="38" height="30" rx="4" transform="rotate(-24 101 125)" />
        <rect x="480" y="110" width="38" height="30" rx="4" transform="rotate(24 499 125)" />
      </g>
      {/* tia sét */}
      <g className="zbd__fill">
        <path d="M200,24 L188,60 H202 L192,92 L220,50 H206 Z" />
        <path d="M410,20 L398,54 H412 L402,86 L430,44 H416 Z" />
      </g>
      <g className="zbd__dot"><circle cx="300" cy="46" r="4" /><circle cx="60" cy="158" r="4" /><circle cx="540" cy="158" r="4" /></g>
    </g>
  );
}

const ZONES: Record<ZoneId, () => ReactElement> = { ben_day_neo: Docks, vuon_noi: Garden, vanh_dai: Ring };

export function ZoneBackdrop({ zoneId }: { zoneId: ZoneId }): ReactElement {
  const Art = ZONES[zoneId];
  return (
    <svg className={`zbd zbd--${zoneId}`} viewBox="0 0 600 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect className="zbd__wash" width="600" height="160" />
      <Art />
    </svg>
  );
}

// ── Biểu tượng game: ngọn hải đăng trên sóng (cùng hoạ tiết với favicon) ──────────────
export function GameMark({ size = 48 }: { size?: number }): ReactElement {
  return (
    <svg className="gmark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      {/* hai luồng sáng */}
      <path d="M32 18 3 7v22zM32 18 61 7v22z" fill="var(--amber)" opacity="0.35" />
      {/* thân tháp + đai lam */}
      <path d="M27 24h10l2.8 20H24.2z" fill="#dbe7ee" />
      <path d="M25.7 33h12.6l.9 6.5H24.8z" fill="var(--signal)" />
      {/* ban công, buồng đèn, mái */}
      <rect x="23.5" y="21" width="17" height="4.5" rx="1.5" fill="var(--signal)" />
      <rect x="27" y="12.5" width="10" height="9" rx="2" fill="var(--amber)" />
      <path d="M24.5 13.5 32 6l7.5 7.5z" fill="var(--signal)" />
      {/* sóng */}
      <g fill="none" strokeLinecap="round">
        <path d="M5 51q6.75-7 13.5 0t13.5 0 13.5 0 13.5 0" stroke="var(--signal)" strokeWidth="4.5" />
        <path d="M12 59.5q5-5 10 0t10 0 10 0 10 0" stroke="var(--signal-dim)" strokeWidth="3.5" />
      </g>
    </svg>
  );
}
