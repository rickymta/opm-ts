/**
 * Portrait — khung + nền + chân dung. Phe ta: tấm vuông bo góc + tick góc;
 * phe địch: bát giác cắt góc (khác hình dạng, không chỉ khác màu); boss: viền đôi hổ phách + mấu vương miện.
 * Nguồn hình theo `defId`: ảnh trong `PORTRAIT_IMAGES` (nếu có và tải được) → chân dung SVG → biểu tượng dự phòng.
 */
import { memo, useId, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import { HERO_IDS } from '../../contracts/content';
import { heroPortraits } from './heroes';
import { enemyPortraits } from './enemies';
import { MENTOR_PORTRAITS } from './mentors';
import { MENTOR_IDS } from './types';
import type { PortraitArt, PortraitSize } from './types';
import { markPortraitImageFailed, portraitImageFor, portraitMetaFor } from './portraitImages';
import './Portrait.css';

type Side = 'ally' | 'enemy';

export interface PortraitProps {
  defId: string;
  size?: PortraitSize;
  side?: Side;
  boss?: boolean;
  dimmed?: boolean;
  className?: string;
  /** aria-label; bỏ trống → aria-hidden. */
  label?: string;
}

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
/** Phe mặc định 'ally': hero, thiết bị phe ta, người hướng dẫn. */
const ALLY_IDS: ReadonlySet<string> = new Set<string>([...HERO_IDS, 'may_phat', ...MENTOR_IDS]);

/** Mọi bảng chân dung SVG theo id: thuỷ thủ, địch (và Đèn Hiệu), người hướng dẫn. */
const ART_TABLES: readonly Record<string, PortraitArt>[] = [heroPortraits, enemyPortraits, MENTOR_PORTRAITS];
function artFor(defId: string): PortraitArt | null {
  for (const t of ART_TABLES) if (has(t, defId)) return t[defId] ?? null;
  return null;
}

export type PortraitSource = 'image' | 'art' | 'fallback';

/** Nguồn hình sẽ được dùng cho id: ảnh thay thế, chân dung SVG, hoặc biểu tượng dự phòng. */
export function portraitSourceOf(defId: string): PortraitSource {
  if (portraitImageFor(defId)) return 'image';
  return artFor(defId) ? 'art' : 'fallback';
}

const OCTAGON = '15,3 105,3 117,15 117,105 105,117 15,117 3,105 3,15';

/** Biểu tượng dự phòng: nút trạm (vòng + chữ thập). */
function FallbackGlyph(): ReactElement {
  return (
    <g fill="none" stroke="var(--signal-dim)" strokeWidth="3" strokeLinecap="round">
      <circle cx="60" cy="60" r="30" />
      <circle cx="60" cy="60" r="14" fill="var(--bg-3)" />
      <path d="M60,22 V30 M60,90 V98 M22,60 H30 M90,60 H98" />
      <circle cx="60" cy="60" r="4" fill="var(--amber)" stroke="none" />
    </g>
  );
}

/** Phần khung (viền, tick, vòng boss, vương miện) dùng chung cho nhánh SVG và nhánh ảnh. */
function Frame({ ally, low, boss }: { ally: boolean; low: boolean; boss?: boolean }): ReactElement {
  const sw = low ? 5 : 3;
  return (
    <>
      {ally ? (
        <>
          <rect x="3" y="3" width="114" height="114" rx="14" className="portrait__border" strokeWidth={sw} />
          {!low && (
            <path
              className="portrait__tick"
              d="M11,22 V11 H22 M98,11 H109 V22 M109,98 V109 H98 M22,109 H11 V98"
            />
          )}
        </>
      ) : (
        <>
          <polygon points={OCTAGON} className="portrait__border" strokeWidth={sw} />
          {!low && (
            <path
              className="portrait__tick"
              d="M12,24 L24,12 M96,12 L108,24 M108,96 L96,108 M24,108 L12,96"
            />
          )}
        </>
      )}

      {boss && (
        <>
          {ally ? (
            <rect x="8" y="8" width="104" height="104" rx="10" className="portrait__boss-ring" strokeWidth={low ? 3.5 : 2.5} />
          ) : (
            <polygon points="17,8 103,8 112,17 112,103 103,112 17,112 8,103 8,17" className="portrait__boss-ring" strokeWidth={low ? 3.5 : 2.5} />
          )}
          {/* mấu vương miện */}
          <path className="portrait__crown" d="M44,3 L48,-1 L52,3 L56,-3 L60,3 L64,-3 L68,3 L72,-1 L76,3 V9 H44 Z" transform="translate(0 2)" />
        </>
      )}
    </>
  );
}

function PortraitImpl({ defId, size = 'md', side, boss, dimmed, className, label }: PortraitProps): ReactElement {
  const uid = useId().replace(/:/g, '');
  const [, bump] = useState(0);
  const url = portraitImageFor(defId);
  const Art: PortraitArt | null = artFor(defId);
  const resolved: Side = side ?? (ALLY_IDS.has(defId) ? 'ally' : 'enemy');
  const detail = size === 'xs' || size === 'sm' ? 'low' : 'high';
  const low = detail === 'low';
  const ally = resolved === 'ally';

  const cls = ['portrait', `portrait--${size}`, `portrait--${resolved}`];
  if (boss) cls.push('portrait--boss');
  if (dimmed) cls.push('portrait--dimmed');
  if (className) cls.push(className);

  if (url) {
    const meta = portraitMetaFor(defId);
    return (
      <span
        className={cls.join(' ') + ' portrait--img'}
        data-portrait-source="image"
        data-portrait-shape={meta.shape}
        style={{ ['--portrait-focus' as string]: meta.focus } as CSSProperties}
        {...(label ? {} : { 'aria-hidden': true })}
      >
        <img
          className="portrait__img"
          src={url}
          alt={label ?? ''}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => {
            markPortraitImageFailed(url);
            bump((n) => n + 1);
          }}
        />
        <svg className="portrait__frame" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
          <Frame ally={ally} low={low} boss={boss} />
        </svg>
      </span>
    );
  }

  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };

  return (
    <svg className={cls.join(' ')} viewBox="0 0 120 120" focusable="false" data-portrait-source={Art ? 'art' : 'fallback'} {...a11y}>
      <defs>
        <radialGradient id={`${uid}-bg`} cx="50%" cy="42%" r="70%">
          <stop offset="0" className={ally ? 'portrait__stop-ally' : 'portrait__stop-enemy'} stopOpacity="0.38" />
          <stop offset="1" className="portrait__stop-base" stopOpacity="1" />
        </radialGradient>
        <clipPath id={`${uid}-clip`}>
          {ally ? <rect x="3" y="3" width="114" height="114" rx="14" /> : <polygon points={OCTAGON} />}
        </clipPath>
      </defs>

      {/* nền */}
      {ally ? (
        <rect x="3" y="3" width="114" height="114" rx="14" fill={`url(#${uid}-bg)`} />
      ) : (
        <polygon points={OCTAGON} fill={`url(#${uid}-bg)`} />
      )}

      {/* chân dung, cắt theo khung */}
      <g clipPath={`url(#${uid}-clip)`}>{Art ? <Art detail={detail} /> : <FallbackGlyph />}</g>

      {/* khung */}
      <Frame ally={ally} low={low} boss={boss} />
    </svg>
  );
}

export const Portrait = memo(PortraitImpl);
