import type { ReactElement } from 'react';

// Bộ icon "sơ đồ trạm điện": nét 1.8, lưới 24×24, dùng currentColor.
// Mỗi icon khác nhau về HÌNH DẠNG (không dựa vào màu).

export type IconName =
  // trạng thái
  | 'mark' | 'slow' | 'taunt' | 'stun' | 'corrode' | 'regen' | 'atkUp' | 'defUp' | 'defDown'
  // tài nguyên
  | 'materials' | 'tokens' | 'energy'
  // vai trò
  | 'tank' | 'striker' | 'healer' | 'support' | 'controller' | 'minion' | 'boss' | 'device'
  // chính sách
  | 'reserve' | 'fortify'
  // điều hướng
  | 'hub' | 'campaign' | 'roster' | 'contracts' | 'arena' | 'settings' | 'battle'
  // chỉ số
  | 'hp' | 'atk' | 'def' | 'spd'
  // vùng đòn
  | 'single' | 'column' | 'row' | 'all' | 'self' | 'pierce'
  // giao diện
  | 'sound' | 'mute' | 'lock' | 'unlock' | 'check' | 'close' | 'back' | 'forward' | 'play' | 'pause' | 'fast'
  | 'auto' | 'warning' | 'info' | 'shield' | 'heart' | 'attack' | 'target' | 'cover' | 'retry' | 'logout'
  | 'plus' | 'minus' | 'star' | 'flag' | 'skip' | 'swap' | 'trash' | 'user' | 'key' | 'hourglass' | 'signal'
  | 'signalOff' | 'skull' | 'gift' | 'book' | 'eye' | 'menu' | 'chevronUp' | 'chevronDown' | 'chevronLeft'
  | 'chevronRight'
  // bổ sung: tìm kiếm, đầu hàng, nhiệm vụ, so sánh
  | 'search' | 'surrender' | 'quest' | 'compare'
  // Bang Hội: hai lá cờ hiệu bắt chéo
  | 'guild';

const FILL = { fill: 'currentColor' } as const;
const SHIELD = 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z';

/** Lưới 2×3: ô index = row*3+col; ô được tô = vùng đòn. */
function grid(filled: readonly number[]): ReactElement {
  const xs = [3, 9.5, 16];
  const ys = [4.5, 14.5];
  return (
    <>
      {ys.flatMap((y, r) =>
        xs.map((x, c) => {
          const on = filled.includes(r * 3 + c);
          return (
            <rect
              key={r * 3 + c}
              x={x}
              y={y}
              width={5}
              height={5}
              rx={1}
              strokeWidth={on ? 1.8 : 1.3}
              {...(on ? FILL : { opacity: 0.6 })}
            />
          );
        }),
      )}
    </>
  );
}

const ICONS: Record<IconName, ReactElement> = {
  // ── trạng thái ──
  mark: (
    <>
      <circle cx="12" cy="12" r="6" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      <circle cx="12" cy="12" r="1.6" {...FILL} />
    </>
  ),
  slow: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l3 2" />
      <path d="M19 14v7M16.5 18.5L19 21l2.5-2.5" />
    </>
  ),
  taunt: (
    <>
      <path d={SHIELD} />
      <path d="M12 8v5" />
      <circle cx="12" cy="16" r="1.1" {...FILL} />
    </>
  ),
  stun: (
    <>
      <path d="M4.5 9.5A8 8 0 0 1 12 4M17 5.5A8 8 0 0 1 20 12M20 14A8 8 0 0 1 8 19.4M5.5 16.5A8 8 0 0 1 4.2 13" />
      <path d="M13.5 7.5L10 12.5h4L10.5 17" />
    </>
  ),
  corrode: (
    <>
      <path d="M12 2.5c2 3 3.5 4.8 3.5 6.5a3.5 3.5 0 0 1-7 0c0-1.700 1.500-3.500 3.500-6.500z" />
      <path d="M4 15h4.500l1.500 2 2-2H20v5H4z" />
    </>
  ),
  regen: (
    <>
      <path d="M12 8.5v7M8.5 12h7" />
      <path d="M20 12a8 8 0 1 1-2.500-5.800M18 3v3.500h-3.500" />
    </>
  ),
  atkUp: (
    <>
      <path d="M8 3l2.500 5.500V15h-5V8.500z" />
      <path d="M3.500 15h9M8 15v5.500" />
      <path d="M16 11l3-3 3 3M16 17l3-3 3 3" />
    </>
  ),
  defUp: (
    <>
      <path d="M10 4l6 2.500v5c0 4-2.500 6.500-6 8-3.500-1.500-6-4-6-8v-5z" />
      <path d="M17 9l2.500-2.500L22 9M17 15l2.500-2.500L22 15" />
    </>
  ),
  defDown: (
    <>
      <path d="M10 4l6 2.500v5c0 4-2.500 6.500-6 8-3.500-1.500-6-4-6-8v-5z" />
      <path d="M10 6.500L8.500 10.500 11 12l-1.500 4" />
      <path d="M17 10l2.500 2.500L22 10M17 16l2.500 2.500L22 16" />
    </>
  ),
  // ── tài nguyên ──
  materials: (
    <>
      <path d="M12 2l3.500 2v4L12 10 8.500 8V4z" />
      <path d="M7.500 10l3.500 2v4l-3.500 2L4 16v-4z" />
      <path d="M16.500 10l3.500 2v4l-3.500 2-3.500-2v-4z" />
      <circle cx="12" cy="6" r="1" {...FILL} />
    </>
  ),
  tokens: (
    <>
      <path d="M3 6h18v3.500a2.500 2.500 0 0 0 0 5V18H3v-3.500a2.500 2.500 0 0 0 0-5z" />
      <path d="M15 8.500v1M15 11.500v1M15 14.500v1" />
      <circle cx="7" cy="12" r="1.200" {...FILL} />
      <path d="M9.500 10a3 3 0 0 1 0 4" />
    </>
  ),
  energy: (
    <>
      <rect x="6" y="6" width="12" height="15" rx="2" />
      <path d="M10 3h4v3" />
      <path d="M13 9l-3 5h4l-3 5" />
    </>
  ),
  // ── vai trò ──
  tank: (
    <>
      <path d="M12 2.500l7 2.500v8c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V5z" />
      <path d="M12 7v10" />
    </>
  ),
  striker: <path d="M14 2L5 13.500h6L9.500 22l9.500-12h-6.500z" />,
  healer: (
    <>
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />
      <circle cx="12" cy="12" r="1.500" {...FILL} />
    </>
  ),
  support: (
    <>
      <circle cx="12" cy="5.500" r="2.500" />
      <circle cx="5" cy="18" r="2.500" />
      <circle cx="19" cy="18" r="2.500" />
      <path d="M10.800 7.700L6.200 15.800M13.200 7.700l4.600 8.100M7.500 18h9" />
    </>
  ),
  controller: (
    <>
      <path d="M3 7h18M3 12h18M3 17h18" />
      <circle cx="8" cy="7" r="2.200" {...FILL} />
      <circle cx="15" cy="12" r="2.200" {...FILL} />
      <circle cx="10" cy="17" r="2.200" {...FILL} />
    </>
  ),
  minion: (
    <>
      <rect x="5" y="8" width="14" height="11" rx="3" />
      <path d="M12 8V5M3 12v3M21 12v3M9.500 16.500h5" />
      <circle cx="12" cy="3.800" r="1.200" {...FILL} />
      <circle cx="9" cy="12.500" r="1.200" {...FILL} />
      <circle cx="15" cy="12.500" r="1.200" {...FILL} />
    </>
  ),
  boss: (
    <>
      <path d="M3.500 19L2.500 7l5.500 4.500L12 4l4 7.500L21.500 7l-1 12z" />
      <path d="M5 22h14" />
      <circle cx="12" cy="14" r="1.800" {...FILL} />
    </>
  ),
  device: (
    <>
      <rect x="3" y="8" width="18" height="11" rx="2" />
      <path d="M7 8V4.500M17 8V4.500M6 19v2M18 19v2" />
      <path d="M13 10.500l-2.500 3h3l-2.500 3" />
    </>
  ),
  // ── chính sách ──
  reserve: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2" />
      <path d="M21.500 10.500v3" />
      <path d="M5 12h4M7 10v4" />
      <rect x="13" y="9.500" width="3" height="5" rx="0.500" {...FILL} />
    </>
  ),
  fortify: (
    <>
      <path d="M3 20V7h3.500v2.500h3V7h4v2.500h3V7H21v13z" />
      <path d="M3 14h18M9 14v6M15 14v6M12 9.500V14" />
    </>
  ),
  // ── điều hướng ──
  hub: (
    <>
      <circle cx="12" cy="12" r="2.200" {...FILL} />
      <circle cx="12" cy="12" r="6" />
      <path d="M12 2a10 10 0 0 1 10 10M12 22A10 10 0 0 1 2 12" />
    </>
  ),
  campaign: (
    <>
      <circle cx="5" cy="17" r="2.200" />
      <circle cx="12" cy="7" r="2.200" />
      <circle cx="19" cy="16" r="2.200" />
      <path d="M6.300 15.200l4.400-6.400M13.500 8.800l4.200 5.400" />
    </>
  ),
  roster: (
    <>
      <circle cx="12" cy="8" r="3" />
      <path d="M6.500 20c0-3.500 2.500-6 5.500-6s5.500 2.500 5.500 6z" />
      <circle cx="4.500" cy="10.500" r="1.800" />
      <path d="M2 19c0-2.500 1.300-4 2.500-4" />
      <circle cx="19.500" cy="10.500" r="1.800" />
      <path d="M22 19c0-2.500-1.300-4-2.500-4" />
    </>
  ),
  contracts: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 10.500h7M9 13.500h4" />
      <circle cx="14" cy="17.500" r="2" />
    </>
  ),
  arena: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M7.500 7.500l9 9M16.500 7.500l-9 9" />
      <circle cx="7.500" cy="7.500" r="1" {...FILL} />
      <circle cx="16.500" cy="7.500" r="1" {...FILL} />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="6.500" />
      <circle cx="12" cy="12" r="2.500" />
      <path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100" />
    </>
  ),
  battle: (
    <>
      <path d="M4 6l6 6-6 6M20 6l-6 6 6 6" />
      <path d="M12 7v10" />
    </>
  ),
  // ── chỉ số ──
  hp: <path d="M2 12h5l2.500-6 4 12 2.500-6H22" />,
  atk: (
    <>
      <path d="M20 4l-.8 5L13 15.200 8.800 11 15 4.800z" />
      <path d="M6.500 12.500l5 5M9 15l-4.500 4.500" />
    </>
  ),
  def: (
    <>
      <path d={SHIELD} />
      <path d="M12 3L5 6v6c0 4.500 3 7.500 7 9z" {...FILL} />
    </>
  ),
  spd: (
    <>
      <path d="M8 6l6 6-6 6M15 6l6 6-6 6" />
      <path d="M2 9h3M2 15h3" />
    </>
  ),
  // ── vùng đòn ──
  single: grid([1]),
  column: grid([1, 4]),
  row: grid([0, 1, 2]),
  all: grid([0, 1, 2, 3, 4, 5]),
  self: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2.500" {...FILL} />
    </>
  ),
  pierce: (
    <>
      <path d="M12 4v16" strokeWidth="3" opacity="0.5" />
      <path d="M2 12h18M16 8l4 4-4 4" />
    </>
  ),
  // ── giao diện ──
  sound: (
    <>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M3.500 3.500l17 17" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="16" r="1.200" {...FILL} />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 7.500-2" />
      <circle cx="12" cy="16" r="1.200" {...FILL} />
    </>
  ),
  check: <path d="M4 12.500l5 5L20 6" />,
  close: <path d="M5 5l14 14M19 5L5 19" />,
  back: <path d="M20 12H5M11 6l-6 6 6 6" />,
  forward: <path d="M4 12h15M13 6l6 6-6 6" />,
  play: <path d="M7 4.500l13 7.500-13 7.500z" {...FILL} />,
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" {...FILL} />
      <rect x="14" y="5" width="4" height="14" rx="1" {...FILL} />
    </>
  ),
  fast: <path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" {...FILL} />,
  auto: (
    <>
      <path d="M20 12a8 8 0 0 0-13.500-5.800M6 3v4h4" />
      <path d="M4 12a8 8 0 0 0 13.500 5.800M18 21v-4h-4" />
      <path d="M9 15l3-6 3 6M10.200 13h3.600" />
    </>
  ),
  warning: (
    <>
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5" />
      <circle cx="12" cy="18" r="1" {...FILL} />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6" />
      <circle cx="12" cy="7.500" r="1.100" {...FILL} />
    </>
  ),
  shield: <path d={SHIELD} />,
  heart: <path d="M12 20s-8-4.800-8-11a4.500 4.500 0 0 1 8-2.500A4.500 4.500 0 0 1 20 9c0 6.200-8 11-8 11z" />,
  attack: <path d="M12 2l2 6 6-2-3 6 5 3-6 1 1 6-5-4-5 4 1-6-6-1 5-3-3-6 6 2z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.500" {...FILL} />
    </>
  ),
  cover: (
    <>
      <circle cx="12" cy="6" r="2.500" />
      <path d="M8 15c0-3 1.500-5 4-5s4 2 4 5" />
      <rect x="3" y="15" width="18" height="5" rx="1.500" />
      <path d="M7 17.500h10" />
    </>
  ),
  retry: <path d="M20 12a8 8 0 1 1-2.600-5.900M20 4v5h-5" />,
  logout: <path d="M10 4H5v16h5M10 12h11M17 8l4 4-4 4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  star: <path d="M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300-5.600-3.100-5.600 3.100 1.200-6.300L3 9.600l6.300-.8z" />,
  flag: <path d="M6 21V4M6 4h11l-2 4 2 4H6" />,
  skip: (
    <>
      <path d="M5 5l9 7-9 7z" {...FILL} />
      <path d="M18 5v14" />
    </>
  ),
  swap: <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3M13.500 9.500l2 2" />
    </>
  ),
  hourglass: <path d="M6 3h12M6 21h12M7 3c0 5 3 6 5 9-2 3-5 4-5 9M17 3c0 5-3 6-5 9 2 3 5 4 5 9" />,
  signal: <path d="M4 20v-3M9 20v-7M14 20V9M19 20V4" strokeWidth="2.600" />,
  signalOff: (
    <>
      <path d="M4 20v-3M9 20v-7M14 20V9" strokeWidth="2.600" opacity="0.6" />
      <path d="M3 3l18 18" />
    </>
  ),
  skull: (
    <>
      <rect x="4" y="6" width="16" height="13" rx="4" />
      <path d="M12 6V3.500M7.500 9.500l3 3M10.500 9.500l-3 3M13.500 9.500l3 3M16.500 9.500l-3 3M9 16.500h6" />
    </>
  ),
  gift: (
    <>
      <path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14" />
      <path d="M12 7C9 7 8 3.500 10 3.500S12 7 12 7zM12 7c3 0 4-3.500 2-3.500S12 7 12 7z" />
    </>
  ),
  book: <path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />,
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chevronUp: <path d="M6 15l6-6 6 6" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronLeft: <path d="M15 6l-6 6 6 6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  search: (
    <>
      <circle cx="10.500" cy="10.500" r="6.500" />
      <path d="M15.500 15.500L21 21" />
    </>
  ),
  surrender: (
    <>
      <path d="M5 21V3" />
      <path d="M5 4.500c3-1.500 5.500 1.500 8.500 0S17 4 19 5v8c-2-1-3.500-1.500-5.500 0S8 14.500 5 13z" />
    </>
  ),
  quest: (
    <>
      <path d="M7 4h11a2 2 0 0 1 2 2v1H9" />
      <path d="M7 4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7" />
      <path d="M9 11h7M9 15h5" />
    </>
  ),
  guild: (
    <>
      <path d="M5 21L15 3M19 21L9 3" />
      <path d="M15 3l5 2.500-1.800 3L13.300 6z" {...FILL} />
      <path d="M9 3L4 5.500l1.800 3L10.700 6z" {...FILL} />
    </>
  ),
  compare: (
    <>
      <path d="M12 4v16M8 20h8" />
      <path d="M5 8h14" />
      <path d="M5 8l-2.500 6a3 3 0 0 0 5 0zM19 8l-2.500 6a3 3 0 0 0 5 0z" />
    </>
  ),
};

export const ICON_NAMES = Object.keys(ICONS) as readonly IconName[];

export function Icon({
  name,
  size = 20,
  className,
  title,
}: {
  name: IconName;
  size?: number;
  className?: string;
  title?: string;
}): ReactElement {
  const a11y = title
    ? { role: 'img' as const }
    : { 'aria-hidden': true as const, focusable: 'false' as const };
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...a11y}
    >
      {title ? <title>{title}</title> : null}
      {ICONS[name]}
    </svg>
  );
}
