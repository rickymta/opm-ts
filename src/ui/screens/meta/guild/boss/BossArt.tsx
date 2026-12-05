/**
 * Hình vẽ NGUYÊN BẢN của tab BOSS BANG (docs/DAC-TA-BANG-HOI.md 6.1): hang ổ boss (vòm đá, trăng, sóng, cọc đèn) và rương thưởng chờ nhận.
 * Chỉ CSS/SVG nội tuyến; màu cố định thuộc phần tranh (không phải màu giao diện).
 */
import type { ReactElement } from 'react';

/** Hang ổ: vòm đá ôm ngoài, mặt trăng quầng, ba lớp sóng trôi, hai cọc đèn. Phủ kín hộp cha (`slice`). */
export function BossLairArt(): ReactElement {
  return (
    <svg className="gb-lair-art" viewBox="0 0 760 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="gb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#06161b" />
          <stop offset=".55" stopColor="#12404d" />
          <stop offset="1" stopColor="#1d5a73" />
        </linearGradient>
        <radialGradient id="gb-moon" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#fff3cf" stopOpacity=".95" />
          <stop offset=".5" stopColor="#efc56e" stopOpacity=".35" />
          <stop offset="1" stopColor="#efc56e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gb-lamp" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffd98a" stopOpacity=".9" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="760" height="460" fill="url(#gb-sky)" />
      {/* mặt trăng quầng sau vòm */}
      <circle cx="380" cy="190" r="150" fill="url(#gb-moon)" />
      <circle cx="380" cy="190" r="58" fill="#f3e7c9" opacity=".9" />
      <circle cx="362" cy="176" r="10" fill="#d8c79a" opacity=".6" />
      <circle cx="398" cy="204" r="14" fill="#d8c79a" opacity=".5" />
      {/* đường chân trời + rặng đá xa */}
      <path d="M0 300 L70 262 L130 290 L210 246 L290 292 L470 292 L550 252 L630 288 L700 260 L760 296 V330 H0Z" fill="#0b2a35" opacity=".85" />
      <rect y="318" width="760" height="3" fill="#7fb6c4" opacity=".25" />
      {/* sóng ba lớp */}
      <g className="gb-wave gb-wave--1">
        <path d="M-80 340 Q-40 322 0 340 T80 340 T160 340 T240 340 T320 340 T400 340 T480 340 T560 340 T640 340 T720 340 T800 340 T880 340 V470 H-80Z" fill="#1d5a73" opacity=".9" />
      </g>
      <g className="gb-wave gb-wave--2">
        <path d="M-80 372 Q-30 350 20 372 T120 372 T220 372 T320 372 T420 372 T520 372 T620 372 T720 372 T820 372 V470 H-80Z" fill="#14465a" />
      </g>
      <g className="gb-wave gb-wave--3">
        <path d="M-80 408 Q-20 386 40 408 T160 408 T280 408 T400 408 T520 408 T640 408 T760 408 T880 408 V470 H-80Z" fill="#0b2e3b" />
      </g>
      {/* vòm đá ôm ngoài + răng đá */}
      <path
        d="M0 0 H760 V210 C735 120 640 52 380 44 C120 52 25 120 0 210Z"
        fill="#04101a"
      />
      <path
        d="M0 210 C25 120 120 52 380 44 C640 52 735 120 760 210 L742 210 L728 168 L712 214 L690 150 L668 196 L640 118 L612 160 L580 96 L548 138 L510 80 L476 118 L440 70 L410 108 L380 62 L350 108 L320 70 L284 118 L250 80 L212 138 L180 96 L148 160 L120 118 L92 196 L70 150 L48 214 L32 168 L18 210Z"
        fill="#0a2029"
        stroke="#1d5a73"
        strokeWidth="2"
        opacity=".95"
      />
      {/* hai cọc đèn */}
      <g>
        <rect x="46" y="250" width="14" height="190" fill="#3a2a16" stroke="#1b2a33" strokeWidth="3" />
        <rect x="36" y="244" width="34" height="12" rx="3" fill="#8f6a26" stroke="#1b2a33" strokeWidth="3" />
        <circle cx="53" cy="228" r="46" fill="url(#gb-lamp)" className="gb-lamp" />
        <rect x="42" y="212" width="22" height="30" rx="5" fill="#efc56e" stroke="#1b2a33" strokeWidth="3" />
        <rect x="700" y="250" width="14" height="190" fill="#3a2a16" stroke="#1b2a33" strokeWidth="3" />
        <rect x="690" y="244" width="34" height="12" rx="3" fill="#8f6a26" stroke="#1b2a33" strokeWidth="3" />
        <circle cx="707" cy="228" r="46" fill="url(#gb-lamp)" className="gb-lamp gb-lamp--b" />
        <rect x="696" y="212" width="22" height="30" rx="5" fill="#efc56e" stroke="#1b2a33" strokeWidth="3" />
      </g>
      {/* đá ngầm tiền cảnh */}
      <path d="M0 440 L40 410 L84 432 L130 404 L176 440 V470 H0Z" fill="#05161b" />
      <path d="M584 470 L630 428 L676 446 L722 408 L760 438 V470Z" fill="#05161b" />
    </svg>
  );
}

/** Rương gỗ nắp hé, ánh `--brass-hi` bên trong (đặc tả 6.1). */
export function ChestArt(props: { size?: number }): ReactElement {
  const size = props.size ?? 64;
  return (
    <svg className="gb-chest" width={size} height={Math.round(size * 0.88)} viewBox="0 0 72 64" aria-hidden="true" focusable="false">
      <ellipse cx="36" cy="58" rx="28" ry="5" fill="#000" opacity=".3" />
      <path d="M10 28 L16 8 L56 8 L62 28Z" fill="#efc56e" opacity=".85" />
      <path d="M8 26 C8 14 18 10 36 10 C54 10 64 14 64 26 L60 20 C52 14 20 14 12 20Z" fill="#8a5a2b" stroke="#1b2a33" strokeWidth="3" strokeLinejoin="round" transform="rotate(-14 10 26)" />
      <rect x="8" y="26" width="56" height="28" rx="4" fill="#a8703a" stroke="#1b2a33" strokeWidth="3" />
      <rect x="8" y="36" width="56" height="6" fill="#c9973f" stroke="#1b2a33" strokeWidth="2" />
      <rect x="31" y="30" width="10" height="16" rx="2" fill="#efc56e" stroke="#1b2a33" strokeWidth="2.5" />
      <circle cx="36" cy="38" r="2" fill="#1b2a33" />
    </svg>
  );
}
