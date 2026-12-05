/**
 * Thế giới của cảnh sảnh: phố cảng vẽ nguyên bản bằng SVG/CSS (trời, biển, bến đá) và hàng toà nhà là lối vào
 * các tính năng. Mỗi toà nhà là một liên kết thật (Tab theo thứ tự từ trái sang phải) kèm biển tên, huy hiệu thông báo
 * và nhãn khoá; Trạm Tiếp Tế và Bang Hội mở màn của chúng khi đã mở khoá, còn khoá thì hiện lý do khoá.
 */
import { useId } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { ProfileView } from '../../../../contracts/api';
import type { ContentIndex } from '../../../../state/types';
import { formatNumber } from '../_shared/format';
import { Icon, formatRoute, t } from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { arenaLockText, lockReasonText, requirementLockReason } from '../_shared/unlock';
import { cx } from '../_shared/ui';
import { StageBadge, StageLockPlate } from '../../../stage';
import { preselectContractsTab } from '../contracts/useContractsController';
import { useGuildView, useServerNow } from '../../../../state/hooks';
import { storedAt, supplyHubBadge, supplyOf } from '../supply/logic';
import { GuildEmblemGlyph } from '../guild/GuildEmblem';
import { useGuildHubModel } from '../guild/useGuildHub';
import type { GuildEmblemId } from '../../../../contracts/guild';
import { openChallengeIds } from './logic';
import './HubWorld.css';

/** Bề rộng thế giới (px thiết kế) = 3 lần sân khấu; vị trí toà nhà tính theo đây. */
export const WORLD_W = 4800;

/* ───────── tranh nền ───────── */

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SKY_H = 720;

/** Biển, chân trời, đảo xa, hải đăng, thuyền xa, mây và hải âu (không có chữ). */
function Backdrop(): ReactElement {
  const r = rng(7);
  const waves: ReactElement[] = [];
  for (let i = 0; i < 150; i += 1) {
    const x = r() * WORLD_W;
    const y = 160 + r() * 260;
    const w = 26 + r() * 40;
    waves.push(<path key={i} d={`M ${x.toFixed(0)} ${y.toFixed(0)} q ${w / 4} -6 ${w / 2} 0 t ${w / 2} 0`} />);
  }
  const clouds: ReactElement[] = [];
  for (let i = 0; i < 12; i += 1) {
    const x = 120 + i * 410 + r() * 120;
    const y = 30 + r() * 80;
    const k = 0.8 + r() * 0.7;
    clouds.push(
      <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${k.toFixed(2)})`} className="hw-cloud">
        <ellipse cx="0" cy="20" rx="90" ry="22" />
        <ellipse cx="-34" cy="6" rx="46" ry="26" />
        <ellipse cx="22" cy="-2" rx="56" ry="30" />
      </g>,
    );
  }
  const ships = [620, 1260, 2380, 3300, 4300];
  return (
    <svg className="hw-back" viewBox={`0 0 ${WORLD_W} ${SKY_H}`} width={WORLD_W} height={SKY_H} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hw-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9e0dc" />
          <stop offset="0.5" stopColor="#4aa3b3" />
          <stop offset="1" stopColor="#24708a" />
        </linearGradient>
      </defs>
      {clouds}
      <rect x="0" y="170" width={WORLD_W} height="320" fill="url(#hw-sea)" />
      <g className="hw-island">
        <path d="M 120 172 q 60 -50 140 -22 q 40 -26 90 0 q 50 4 70 22 z" />
        <path d="M 1500 172 q 80 -34 160 -10 q 60 -20 120 10 z" />
        <path d="M 3050 172 q 50 -44 120 -26 q 70 -30 150 26 z" />
        <path d="M 4100 172 q 60 -40 130 -20 q 50 -22 110 20 z" />
      </g>
      {/* hải đăng xa */}
      <g className="hw-lighthouse" transform="translate(2480 40)">
        <path className="hw-ink" d="M 0 140 L 10 40 L 50 40 L 60 140 z" fill="#f3e7c9" />
        <path d="M 6 90 L 54 90 L 52 106 L 8 106 z" fill="#d9644c" />
        <path d="M 11 48 L 49 48 L 50 62 L 10 62 z" fill="#d9644c" />
        <rect className="hw-ink" x="6" y="22" width="48" height="20" fill="#2c6c86" />
        <path className="hw-ink" d="M 2 22 L 30 0 L 58 22 z" fill="#c9973f" />
        <rect x="14" y="26" width="32" height="12" fill="#ffe7a1" />
        <path className="hw-ink" d="M -30 140 q 60 -18 120 0 z" fill="#7d9a73" />
      </g>
      {ships.map((x, i) => (
        <g key={x} className="hw-ship" transform={`translate(${x} ${i % 2 ? 146 : 134})`}>
          <path className="hw-ink hw-ink--thin" d="M 0 36 L 70 36 L 58 48 L 12 48 z" fill="#5a3d22" />
          <rect x="34" y="2" width="3" height="34" fill="#1b2a33" />
          <path className="hw-ink hw-ink--thin" d="M 36 4 L 62 30 L 36 30 z" fill="#f3e7c9" />
          <path className="hw-ink hw-ink--thin" d="M 33 8 L 12 30 L 33 30 z" fill="#efe2bd" />
        </g>
      ))}
      <g className="hw-wave">{waves}</g>
      <g className="hw-gulls">
        {[900, 2050, 3400, 4500].map((x, i) => (
          <path key={x} className="hw-gull" style={{ animationDelay: `${-i * 1.7}s` }} d={`M ${x} ${90 + i * 14} q 12 -14 24 0 q 12 -14 24 0`} />
        ))}
      </g>
    </svg>
  );
}

/** Cột đèn bến cảng đứng trên mép bến, giữa các toà nhà. */
function Lamp({ x }: { x: number }): ReactElement {
  return (
    <svg className="hw-lamp" style={{ left: x - 24 }} viewBox="0 0 48 170" width="48" height="170" aria-hidden="true" focusable="false">
      <rect className="hw-ink hw-ink--thin" x="21" y="30" width="6" height="136" fill="#2c3d46" />
      <rect className="hw-ink hw-ink--thin" x="12" y="156" width="24" height="12" fill="#2c3d46" />
      <path className="hw-ink hw-ink--thin" d="M 10 30 L 38 30 L 33 6 L 15 6 z" fill="#ffe7a1" />
      <path className="hw-ink hw-ink--thin" d="M 8 6 L 24 -4 L 40 6 z" fill="#2c3d46" />
    </svg>
  );
}

/* ───────── nhân vật giữ cửa (bóng thuỷ thủ đơn giản, vẽ riêng) ───────── */

function Keeper({ x, y, flip = false, tone = '#2c6c86' }: { x: number; y: number; flip?: boolean; tone?: string }): ReactElement {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} className="hw-keeper">
      <rect className="hw-ink hw-ink--thin" x="-9" y="38" width="8" height="26" rx="3" fill="#1d2f3a" />
      <rect className="hw-ink hw-ink--thin" x="1" y="38" width="8" height="26" rx="3" fill="#1d2f3a" />
      <rect className="hw-ink hw-ink--thin" x="-13" y="12" width="26" height="30" rx="7" fill="#f3e7c9" />
      <path d="M -12 20 H 12 M -12 28 H 12 M -12 36 H 12" stroke={tone} strokeWidth="4" />
      <rect className="hw-ink hw-ink--thin" x="-19" y="14" width="8" height="22" rx="4" fill="#f3e7c9" />
      <rect className="hw-ink hw-ink--thin" x="11" y="14" width="8" height="22" rx="4" fill="#f3e7c9" />
      <circle className="hw-ink hw-ink--thin" cx="0" cy="2" r="11" fill="#f1c9a0" />
      <path className="hw-ink hw-ink--thin" d="M -13 -2 H 13 L 11 -9 Q 0 -16 -11 -9 z" fill="#f3e7c9" />
      <path d="M -11 -4 H 11" stroke={tone} strokeWidth="3" />
    </g>
  );
}

/* ───────── tranh từng toà nhà ───────── */

const WALL = '#f3e7c9';
const WALL2 = '#e4d3aa';
const ROOF = '#d9644c';
const BLUE = '#2c6c86';
const WOOD = '#8a5a30';
const BRASS = '#c9973f';
const STONE = '#c7bfa6';

function TavernArt(): ReactElement {
  return (
    <svg viewBox="0 0 340 360" width="340" height="360" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="22" y="112" width="296" height="248" fill={WALL} />
      <path d="M 22 190 H 318 M 22 270 H 318 M 110 112 V 360 M 230 112 V 360" stroke={WOOD} strokeWidth="6" />
      <rect className="hw-ink" x="262" y="40" width="30" height="80" fill={STONE} />
      <path className="hw-ink" d="M 0 122 L 170 18 L 340 122 z" fill={ROOF} />
      <path d="M 24 112 L 170 30 L 316 112" fill="none" stroke="#f08a73" strokeWidth="6" />
      <circle className="hw-ink" cx="170" cy="86" r="17" fill="#9fd7e3" />
      <path d="M 153 86 H 187 M 170 69 V 103" stroke="#1b2a33" strokeWidth="3" />
      <circle className="hw-ink" cx="66" cy="206" r="24" fill="#9fd7e3" />
      <path d="M 42 206 H 90 M 66 182 V 230" stroke="#1b2a33" strokeWidth="3" />
      <circle className="hw-ink" cx="274" cy="206" r="24" fill="#9fd7e3" />
      <path d="M 250 206 H 298 M 274 182 V 230" stroke="#1b2a33" strokeWidth="3" />
      <path className="hw-ink" d="M 126 360 V 262 a 44 44 0 0 1 88 0 V 360 z" fill={WOOD} />
      <path d="M 170 220 V 360" stroke="#1b2a33" strokeWidth="3" />
      <circle cx="158" cy="312" r="4" fill={BRASS} />
      <circle cx="182" cy="312" r="4" fill={BRASS} />
      <path className="hw-ink" d="M 100 236 H 240 L 228 262 H 112 z" fill={BLUE} />
      <path d="M 124 236 L 118 262 M 148 236 L 146 262 M 172 236 V 262 M 196 236 L 198 262 M 220 236 L 226 262" stroke="#f3e7c9" strokeWidth="6" />
      <g>
        <ellipse className="hw-ink" cx="46" cy="334" rx="22" ry="26" fill={WOOD} />
        <path d="M 26 322 H 66 M 26 346 H 66" stroke="#1b2a33" strokeWidth="3" />
        <ellipse className="hw-ink" cx="294" cy="338" rx="20" ry="22" fill="#a2683a" />
        <path d="M 276 328 H 312 M 276 348 H 312" stroke="#1b2a33" strokeWidth="3" />
      </g>
      <Keeper x={256} y={290} flip />
    </svg>
  );
}

function BoardArt(): ReactElement {
  const papers: Array<[number, number, number, string]> = [
    [72, 92, -4, WALL], [128, 88, 3, '#efe2bd'], [182, 96, -2, WALL], [86, 150, 3, '#efe2bd'], [140, 152, -3, WALL], [190, 156, 4, '#efe2bd'],
  ];
  return (
    <svg viewBox="0 0 280 300" width="280" height="300" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="26" y="60" width="18" height="240" fill={WOOD} />
      <rect className="hw-ink" x="236" y="60" width="18" height="240" fill={WOOD} />
      <path className="hw-ink" d="M 6 66 L 140 12 L 274 66 z" fill={BLUE} />
      <rect className="hw-ink" x="40" y="72" width="200" height="170" fill="#b98a55" />
      <rect x="50" y="82" width="180" height="150" fill="#d8b274" />
      {papers.map(([x, y, rot, fill], i) => (
        <g key={i} transform={`rotate(${rot} ${x + 24} ${y + 28})`}>
          <rect className="hw-ink hw-ink--thin" x={x} y={y} width="48" height="58" fill={fill} />
          <path d="M 8 14 H 40 M 8 24 H 40 M 8 34 H 30" transform={`translate(${x} ${y})`} stroke="#3f5661" strokeWidth="2" />
          <circle cx={x + 24} cy={y + 4} r="4" fill={ROOF} />
        </g>
      ))}
      <rect className="hw-ink" x="40" y="242" width="200" height="14" fill={WOOD} />
      <path className="hw-ink hw-ink--thin" d="M 120 256 L 140 280 L 160 256 z" fill={BRASS} />
      <Keeper x={252} y={236} tone={ROOF} />
    </svg>
  );
}

function ArenaArt(): ReactElement {
  const battle = (x: number, w: number): ReactElement => (
    <path className="hw-ink" d={`M ${x} 60 v -22 h ${w / 5} v 14 h ${w / 5} v -14 h ${w / 5} v 14 h ${w / 5} v -14 h ${w / 5} v 22 z`} fill={STONE} />
  );
  return (
    <svg viewBox="0 0 440 380" width="440" height="380" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="0" y="60" width="118" height="320" fill={STONE} />
      <rect className="hw-ink" x="322" y="60" width="118" height="320" fill={STONE} />
      {battle(0, 118)}
      {battle(322, 118)}
      <rect className="hw-ink" x="110" y="130" width="220" height="250" fill="#d6cdb3" />
      <path d="M 0 130 H 118 M 0 200 H 118 M 0 270 H 118 M 322 130 H 440 M 322 200 H 440 M 322 270 H 440 M 40 60 V 130 M 80 130 V 200 M 40 200 V 270 M 360 60 V 130 M 400 130 V 200 M 360 200 V 270" stroke="#1b2a33" strokeOpacity=".35" strokeWidth="3" />
      <path className="hw-ink" d="M 142 380 V 230 a 78 78 0 0 1 156 0 V 380 z" fill="#17313a" />
      <g stroke="#3f6a78" strokeWidth="4">
        <path d="M 168 380 V 190 M 194 380 V 168 M 220 380 V 156 M 246 380 V 168 M 272 380 V 190" />
        <path d="M 142 250 H 298 M 142 300 H 298 M 142 350 H 298" />
      </g>
      <circle className="hw-ink" cx="220" cy="106" r="36" fill={BLUE} />
      <path className="hw-ink" d="M 200 126 L 242 84 M 240 126 L 198 84" stroke="#f3e7c9" strokeWidth="7" />
      <path d="M 200 126 L 242 84 M 240 126 L 198 84" stroke="#1b2a33" strokeWidth="2" />
      <circle cx="220" cy="105" r="8" fill={BRASS} stroke="#1b2a33" strokeWidth="3" />
      <path className="hw-ink" d="M 36 76 h 46 v 80 l -23 -14 l -23 14 z" fill={ROOF} />
      <path className="hw-ink" d="M 358 76 h 46 v 80 l -23 -14 l -23 14 z" fill={ROOF} />
      <Keeper x={106} y={312} tone={ROOF} />
      {/* xích khoá cổng (chỉ hiện khi cổng khoá) */}
      <g className="hw-chain">
        <path className="hw-ink" d="M 100 268 Q 220 300 340 268" fill="none" strokeWidth="10" stroke="#1b2a33" />
        <path d="M 100 268 Q 220 300 340 268" fill="none" strokeWidth="5" stroke="#9aa7ad" strokeDasharray="14 6" />
      </g>
    </svg>
  );
}

function RankingArt(): ReactElement {
  return (
    <svg viewBox="0 0 240 320" width="240" height="320" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="30" y="90" width="14" height="230" fill={WOOD} />
      <rect className="hw-ink" x="196" y="90" width="14" height="230" fill={WOOD} />
      <rect className="hw-ink" x="16" y="50" width="208" height="190" fill="#17313a" />
      <rect x="26" y="60" width="188" height="170" fill="#245565" />
      <rect className="hw-ink hw-ink--thin" x="40" y="130" width="52" height="96" fill="#d8b274" />
      <rect className="hw-ink hw-ink--thin" x="94" y="96" width="52" height="130" fill={BRASS} />
      <rect className="hw-ink hw-ink--thin" x="148" y="150" width="52" height="76" fill="#cdb27c" />
      <g fontFamily="var(--font)" fontWeight="900" fontSize="28" textAnchor="middle" fill="#1b2a33">
        <text x="66" y="172">2</text>
        <text x="120" y="146">1</text>
        <text x="174" y="190">3</text>
      </g>
      <path className="hw-ink" d="M 120 12 l 8 18 l 19 2 l -14 13 l 4 19 l -17 -9 l -17 9 l 4 -19 l -14 -13 l 19 -2 z" fill={BRASS} />
      <rect className="hw-ink" x="10" y="240" width="220" height="14" fill={WOOD} />
      <rect className="hw-ink" x="2" y="296" width="236" height="24" fill={STONE} />
    </svg>
  );
}

function PierArt(): ReactElement {
  return (
    <svg viewBox="0 0 520 420" width="520" height="420" className="hw-b__art" aria-hidden="true" focusable="false">
      <path className="hw-ink" d="M 60 296 L 460 296 L 424 366 L 96 366 z" fill="#5a3d22" />
      <path d="M 80 326 H 440 M 104 346 H 420" stroke="#1b2a33" strokeOpacity=".5" strokeWidth="3" />
      <rect className="hw-ink" x="253" y="26" width="8" height="272" fill="#3b2916" />
      <path className="hw-ink" d="M 262 40 Q 380 110 366 262 L 262 262 z" fill={WALL} />
      <path className="hw-ink" d="M 252 56 Q 160 120 168 262 L 252 262 z" fill="#efe2bd" />
      <circle className="hw-ink" cx="318" cy="170" r="24" fill={BLUE} />
      <path d="M 304 184 L 332 156 M 332 184 L 304 156" stroke="#f3e7c9" strokeWidth="5" />
      <path className="hw-ink" d="M 257 26 L 300 40 L 257 54 z" fill={ROOF} />
      <path d="M 257 40 L 96 300 M 257 40 L 440 296" stroke="#1b2a33" strokeWidth="2.5" />
      <rect className="hw-ink" x="14" y="366" width="492" height="30" fill="#8b6a40" />
      <path d="M 40 366 V 396 M 120 366 V 396 M 200 366 V 396 M 280 366 V 396 M 360 366 V 396 M 440 366 V 396" stroke="#1b2a33" strokeOpacity=".6" strokeWidth="3" />
      <rect className="hw-ink" x="26" y="344" width="14" height="24" rx="3" fill="#2c3d46" />
      <rect className="hw-ink" x="480" y="344" width="14" height="24" rx="3" fill="#2c3d46" />
      <Keeper x={60} y={300} tone={BLUE} />
    </svg>
  );
}

function SupplyArt(): ReactElement {
  return (
    <svg viewBox="0 0 360 300" width="360" height="300" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="24" y="92" width="312" height="208" fill="#d9c9a0" />
      <path d="M 24 92 V 300 M 76 92 V 300 M 128 92 V 300 M 180 92 V 300 M 232 92 V 300 M 284 92 V 300" stroke="#1b2a33" strokeOpacity=".28" strokeWidth="3" />
      <path className="hw-ink" d="M 4 100 L 24 44 H 336 L 356 100 z" fill={BLUE} />
      <rect className="hw-ink" x="96" y="156" width="170" height="144" fill="#6b4a2a" />
      <path d="M 96 180 H 266 M 96 204 H 266 M 96 228 H 266 M 96 252 H 266 M 96 276 H 266" stroke="#1b2a33" strokeWidth="3" />
      <rect className="hw-ink" x="36" y="236" width="48" height="48" fill="#a2683a" />
      <path d="M 36 236 L 84 284 M 84 236 L 36 284" stroke="#1b2a33" strokeWidth="3" />
      <rect className="hw-ink" x="284" y="256" width="40" height="40" fill="#b98a55" />
      <rect className="hw-ink" x="292" y="216" width="32" height="40" fill="#a2683a" />
      <path className="hw-ink hw-ink--thin" d="M 168 118 h 26 v 20 h -26 z" fill={BRASS} />
    </svg>
  );
}

function GuildArt({ emblemId }: { emblemId: GuildEmblemId | null }): ReactElement {
  return (
    <svg viewBox="0 0 380 380" width="380" height="380" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="10" y="170" width="120" height="210" fill="#cfc5a8" />
      <rect className="hw-ink" x="250" y="170" width="120" height="210" fill="#cfc5a8" />
      <path className="hw-ink" d="M 0 176 L 70 118 L 140 176 z" fill={BLUE} />
      <path className="hw-ink" d="M 240 176 L 310 118 L 380 176 z" fill={BLUE} />
      <rect className="hw-ink" x="110" y="86" width="160" height="294" fill="#e0d6b8" />
      <path className="hw-ink" d="M 96 98 L 190 10 L 284 98 z" fill={ROOF} />
      {emblemId ? (
        <>
          <path d="M 190 10 V -50" stroke="#1b2a33" strokeWidth="4" />
          <path className="hw-ink hw-ink--thin" d="M 190 -48 H 262 L 248 -22 L 262 4 H 190 z" fill="#e4d3aa" />
          <GuildEmblemGlyph emblemId={emblemId} x="196" y="-44" width="44" height="44" />
        </>
      ) : (
        <>
          <path d="M 190 10 V -8" stroke="#1b2a33" strokeWidth="4" />
          <path className="hw-ink hw-ink--thin" d="M 190 -8 l 28 8 l -28 8 z" fill={BRASS} />
        </>
      )}
      <path className="hw-ink" d="M 138 380 V 296 a 52 52 0 0 1 104 0 V 380 z" fill="#5a3d22" />
      <path d="M 190 244 V 380" stroke="#1b2a33" strokeWidth="4" />
      {[160, 176, 204, 220].map((x) => <circle key={x} cx={x} cy="320" r="4" fill={BRASS} />)}
      <rect className="hw-ink" x="150" y="130" width="80" height="60" rx="30" fill="#9fd7e3" />
      <path d="M 190 130 V 190" stroke="#1b2a33" strokeWidth="3" />
      <rect className="hw-ink" x="36" y="220" width="46" height="60" rx="23" fill="#9fd7e3" />
      <rect className="hw-ink" x="298" y="220" width="46" height="60" rx="23" fill="#9fd7e3" />
      <path className="hw-ink" d="M 112 200 h 26 v 90 l -13 -12 l -13 12 z" fill={BLUE} />
      <path className="hw-ink" d="M 242 200 h 26 v 90 l -13 -12 l -13 12 z" fill={ROOF} />
    </svg>
  );
}

function DrillArt(): ReactElement {
  const crenel = (x: number, n: number): string => {
    let d = `M ${x} 90`;
    for (let i = 0; i < n; i += 1) d += ` v -22 h 24 v 22 h 14`;
    return d;
  };
  return (
    <svg viewBox="0 0 440 340" width="440" height="340" className="hw-b__art" aria-hidden="true" focusable="false">
      <rect className="hw-ink" x="0" y="90" width="440" height="250" fill="#c9d3d8" />
      <path className="hw-ink" d={`${crenel(0, 11)} v 0`} fill="#c9d3d8" />
      <path d="M 0 150 H 440 M 0 210 H 440 M 0 270 H 440" stroke="#1b2a33" strokeOpacity=".3" strokeWidth="3" />
      <rect className="hw-ink" x="150" y="40" width="140" height="300" fill="#b8c4cb" />
      <path className="hw-ink" d="M 150 40 v -24 h 28 v 16 h 28 v -16 h 28 v 16 h 28 v -16 h 28 v 24 z" fill="#b8c4cb" />
      <path d="M 220 16 V -22" stroke="#1b2a33" strokeWidth="4" />
      <path className="hw-ink hw-ink--thin" d="M 220 -22 h 56 v 34 h -56 z" fill="#f3e7c9" />
      <path d="M 220 -5 h 56 M 220 4 h 56" stroke={BLUE} strokeWidth="5" />
      <path className="hw-ink" d="M 186 340 V 268 a 34 34 0 0 1 68 0 V 340 z" fill="#2c3d46" />
      <g>
        <circle className="hw-ink" cx="70" cy="196" r="34" fill="#f3e7c9" />
        <circle cx="70" cy="196" r="22" fill={ROOF} stroke="#1b2a33" strokeWidth="3" />
        <circle cx="70" cy="196" r="10" fill="#f3e7c9" stroke="#1b2a33" strokeWidth="3" />
        <circle className="hw-ink" cx="370" cy="196" r="34" fill="#f3e7c9" />
        <circle cx="370" cy="196" r="22" fill={BLUE} stroke="#1b2a33" strokeWidth="3" />
        <circle cx="370" cy="196" r="10" fill="#f3e7c9" stroke="#1b2a33" strokeWidth="3" />
      </g>
      <rect className="hw-ink" x="30" y="288" width="10" height="50" fill={WOOD} />
      <path className="hw-ink" d="M 14 290 h 42 l -6 -42 h -30 z" fill="#b98a55" />
    </svg>
  );
}

/* ───────── toà nhà ───────── */

interface BuildingProps {
  id: string;
  /** Tâm toà nhà (px thế giới). */
  x: number;
  w: number;
  h: number;
  name: string;
  icon: IconName;
  art: ReactElement;
  to?: Route;
  onActivate?: () => void;
  /** Chưa có trong game: nút `aria-disabled` chỉ báo "Chưa mở". */
  closed?: boolean;
  locked?: boolean;
  testId?: string;
  destination?: string;
  /** Huy hiệu thông báo trên biển. */
  badge?: { text: string; testId?: string };
  /** Mô tả ẩn thị giác cho trình đọc màn hình. */
  note: string;
  /** Chữ nhìn thấy trên thân toà nhà (lý do khoá, điểm…). */
  plate?: ReactNode;
}

function Building({ id, x, w, h, name, icon, art, to, onActivate, closed, locked, testId, destination, badge, note, plate }: BuildingProps): ReactElement {
  const base = useId();
  const nameId = `${base}-name`;
  const noteId = `${base}-note`;
  const content = (
    <>
      {art}
      <span className="hw-b__sign" id={nameId}>
        <span className="hw-b__chip"><Icon name={icon} size={22} /></span>
        <span className="hw-b__name">{name}</span>
        {badge ? (
          <StageBadge className="hw-b__badge" testId={badge.testId}>{badge.text}</StageBadge>
        ) : null}
      </span>
      {plate}
      <span className="visually-hidden" id={noteId}>{note}</span>
    </>
  );
  const common = {
    className: cx('hw-b', `hw-b--${id}`, closed && 'is-closed', locked && 'is-locked'),
    style: { left: `${(x / WORLD_W) * 100}%`, width: w, height: h },
    'aria-labelledby': closed ? undefined : nameId,
    'aria-label': closed ? t('hub.stage.closedName', { name }) : undefined,
    'aria-describedby': noteId,
    'data-testid': testId,
    'data-destination': destination,
    'data-building': id,
  };
  if (closed || !to) {
    return (
      <button type="button" {...common} aria-disabled="true" data-locked="true" onClick={onActivate}>
        {content}
      </button>
    );
  }
  return (
    <a {...common} href={formatRoute(to)} onClick={onActivate} data-locked={locked ? 'true' : undefined}>
      {content}
    </a>
  );
}

function LockPlate({ children }: { children: ReactNode }): ReactElement {
  return <StageLockPlate className="hw-b__lock">{children}</StageLockPlate>;
}

export interface HubWorldProps {
  view: ProfileView;
  content: ContentIndex;
}

/** Nội dung thế giới (đặt trong `.mt-promenade__world` của biến thể `stage`). */
export function HubWorld({ view, content }: HubWorldProps): ReactElement {
  const { derived, profile } = view;
  const pending = derived.availableContractIds.length;
  const challenges = openChallengeIds(view).length;
  const arenaLocked = !derived.arenaUnlocked;
  const reasonId = useId();
  const names = {
    tavern: t('hub.stage.b.tavern'),
    board: t('hub.stage.b.board'),
    arena: t('hub.shortcut.arena'),
    ranking: t('hub.stage.b.ranking'),
    pier: t('hub.stage.b.pier'),
    supply: t('hub.stage.b.supply'),
    guild: t('hub.stage.b.guild'),
  };
  const lockReason = arenaLocked ? arenaLockText(content, view) : '';

  // Trạm Tiếp Tế: số trong kho/huy hiệu chạy theo giờ server (cập nhật mỗi 30 giây là đủ cho toà nhà).
  // Khối thiếu (máy chủ cũ) → toà nhà khoá với lý do trung tính "Chưa sẵn sàng", không ném lỗi.
  const supply = supplyOf(derived);
  const supplyOpen = supply !== null && supply.unlocked;
  const supplyNow = useServerNow(30_000);
  const supplyStored = storedAt(supply, supplyNow);
  const supplyBadge = supplyHubBadge(supply, supplyNow);
  const supplyLockText = supply === null
    ? t('app.featureUnavailable')
    : supply.unlocked ? '' : lockReasonText(requirementLockReason(supply.requiredStageId, view), content);
  const supplyStatus = supply !== null && supply.unlocked
    ? t('hub.status.supply', { amount: formatNumber(supplyStored), cap: formatNumber(supply.capAmount) })
    : supplyLockText;
  const supplyNote = [supplyStatus];
  if (supplyBadge === 'daily') supplyNote.push(t('hub.supply.daily'));
  else if (supplyBadge === 'full') supplyNote.push(t('hub.supply.full'));

  // Bang Hội: toà nhà thật (khoá + lý do khi chưa qua z1s4; huy hiệu khi có việc chờ).
  const guild = useGuildHubModel(view, content);
  const guildEmblem = useGuildView()?.hall?.emblemId ?? null;
  const guildNote = [guild.unlocked ? guild.status : guild.lockText];
  if (guild.badge > 0) guildNote.push(t('hub.shortcut.guildBadge', { n: guild.badge }));

  const contractsNote = [t('hub.status.contracts', { n: pending, m: challenges })];
  if (pending > 0) contractsNote.push(t('hub.shortcut.contractsPending', { n: pending }));

  return (
    <div className="hw" role="group" aria-label={t('hub.stage.buildings')}>
      <div className="hw-foosha" aria-hidden="true" />
      <div className="hw-street">
        <Building
          id="tavern" x={450} w={340} h={360} name={names.tavern} icon="contracts"
          to={{ name: 'contracts' }}
          testId="hub-shortcut-contracts" destination="contracts"
          badge={pending > 0 ? { text: String(pending) } : undefined}
          note={contractsNote.join('. ')} art={<TavernArt />}
        />
        <Building
          id="board" x={1000} w={280} h={300} name={names.board} icon="flag"
          to={{ name: 'contracts' }} onActivate={() => preselectContractsTab('challenges')}
          destination="challenges"
          badge={challenges > 0 ? { text: String(challenges), testId: 'hub-shortcut-challenges-badge' } : undefined}
          note={challenges > 0 ? t('hub.shortcut.challengesOpen', { n: challenges }) : names.board} art={<BoardArt />}
        />
        <Building
          id="arena" x={1650} w={440} h={380} name={names.arena} icon="arena"
          to={{ name: 'arena' }} locked={arenaLocked}
          testId="hub-shortcut-arena" destination="arena"
          note={arenaLocked ? lockReason : t('hub.status.arena', { rating: formatNumber(profile.arena.rating) })}
          art={<ArenaArt />}
          plate={arenaLocked ? (
            <span className="hw-b__reason st-lockplate" id={reasonId} data-testid="hub-shortcut-arena-reason">
              <Icon name="lock" size={20} />
              {lockReason}
            </span>
          ) : (
            <span className="hw-b__rating">{t('hub.status.arena', { rating: formatNumber(profile.arena.rating) })}</span>
          )}
        />
        <Building
          id="ranking" x={2300} w={240} h={320} name={names.ranking} icon="star"
          to={{ name: 'arena' }} locked={arenaLocked} destination="arena"
          note={arenaLocked ? lockReason : t('hub.stage.rankingNote')} art={<RankingArt />}
          plate={arenaLocked ? <LockPlate>{t('hub.zone.locked')}</LockPlate> : undefined}
        />
        <Building
          id="pier" x={2990} w={520} h={420} name={names.pier} icon="campaign"
          to={{ name: 'campaign' }} destination="campaign" testId="hub-pier"
          note={t('hub.shortcut.campaign')} art={<PierArt />}
        />
        <Building
          id="supply" x={3640} w={360} h={300} name={names.supply} icon="gift"
          to={{ name: 'supply' }} locked={!supplyOpen}
          testId="hub-shortcut-supply" destination="supply"
          badge={supplyBadge ? { text: '!', testId: 'hub-shortcut-supply-badge' } : undefined}
          note={supplyNote.join('. ')} art={<SupplyArt />}
          plate={supply !== null && supply.unlocked ? (
            <span className="hw-b__rating">{t('hub.status.supply', { amount: formatNumber(supplyStored), cap: formatNumber(supply.capAmount) })}</span>
          ) : (
            <span className="hw-b__reason" data-testid="hub-shortcut-supply-reason">
              <Icon name="lock" size={20} />
              {supplyLockText}
            </span>
          )}
        />
        <Building
          id="guild" x={4080} w={380} h={380} name={names.guild} icon="guild"
          to={{ name: 'guild' }} locked={!guild.unlocked}
          testId="hub-shortcut-guild" destination="guild"
          badge={guild.badge > 0 ? { text: String(guild.badge), testId: 'hub-guild-badge' } : undefined}
          note={guildNote.join('. ')} art={<GuildArt emblemId={guildEmblem} />}
          plate={guild.unlocked ? (
            <span className="hw-b__rating">{guild.status}</span>
          ) : (
            <span className="hw-b__reason" data-testid="hub-shortcut-guild-reason">
              <Icon name="lock" size={20} />
              {guild.lockText}
            </span>
          )}
        />
        {profile.faction === 'marine' ? (
          <Building
            id="drill" x={4500} w={440} h={340} name={t('drill.link')} icon="attack"
            to={{ name: 'drill' }} testId="hub-drill-link" destination="drill"
            note={t('drill.link')} art={<DrillArt />}
          />
        ) : null}
      </div>
    </div>
  );
}
