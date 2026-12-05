/**
 * Huy hiệu bang (docs/DAC-TA-BANG-HOI.md 6.1): khiên tròn viền đồng thau, nền xanh biển, hình nét mực trên giấy.
 * 12 hình nguyên bản vẽ bằng SVG nội tuyến (mỏ neo, la bàn 8 cánh, cánh buồm, hải âu, ngọn sóng, sao biển, cá voi, hải đăng,
 * bánh lái, bạch tuộc, vỏ ốc, hai mái chèo) — một bộ hình duy nhất cho mọi tab, thư mục và hộp thoại lập bang.
 * Mỗi hình gồm `shape` (vẽ hai lần: viền mực dày rồi nét giấy mảnh hơn) và `detail` (nét mực mảnh phủ lên giấy); toạ độ 64 × 64,
 * hình nằm trong vòng bán kính ~21 quanh tâm (32, 32). Màu qua token (`.gd-em` trong GuildEmblem.css) — không màu cứng ngoài hình vẽ.
 * Chữ ký: `{ emblemId, size?, decorative?, className? }`. `decorative` (mặc định true): `aria-hidden` khi đã có tên bang đứng cạnh;
 * false → `role="img"` + `aria-label` = tên huy hiệu. `GuildEmblemGlyph` là bản `<svg>` trần để lồng vào hình SVG khác (cờ trên mái sảnh).
 */
import type { ReactElement, ReactNode, SVGProps } from 'react';
import type { GuildEmblemId } from '../../../../contracts/guild';
import { t } from '../_shared/platform';
import './GuildEmblem.css';

export type GuildEmblemSize = 32 | 48 | 64 | 96 | 140 | 160;

interface EmblemArt {
  /** Hình chính: vẽ viền mực rồi nét/đặc màu giấy. Nét không tô phải ghi `fill="none"`. */
  shape: ReactNode;
  /** Nét mực mảnh phủ lên giấy (mắt, nếp, rãnh…). */
  detail?: ReactNode;
}

/** Đa giác sao `n` cánh. */
function starPath(cx: number, cy: number, outer: number, inner: number, points: number, rotateDeg = -90): string {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((rotateDeg + (i * 180) / points) * Math.PI) / 180;
    out.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${out.join(' L')} Z`;
}

const COMPASS_STAR = 'M32 11 L36.5 27.5 L53 32 L36.5 36.5 L32 53 L27.5 36.5 L11 32 L27.5 27.5 Z';
const SPOKE_ENDS = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: 32 + 19 * Math.sin(a), y: 32 - 19 * Math.cos(a) };
});
const STAR_ARMS = [0, 1, 2, 3, 4].map((i) => {
  const a = ((-90 + i * 72) * Math.PI) / 180;
  return { x1: 32 + 8 * Math.cos(a), y1: 32 + 8 * Math.sin(a), x2: 32 + 14 * Math.cos(a), y2: 32 + 14 * Math.sin(a) };
});

/** Mái chèo thẳng đứng (đầu cán trên, lá dưới) — xoay quanh tâm để bắt chéo. */
const OAR_SHAPE = (
  <>
    <path d="M32 11 V41" fill="none" />
    <circle cx="32" cy="11" r="2.2" />
    <path d="M27.5 40 H36.5 V52 Q32 56 27.5 52 Z" />
  </>
);

const ARTS: Record<GuildEmblemId, EmblemArt> = {
  neo: {
    shape: (
      <>
        <circle cx="32" cy="16.5" r="3.4" fill="none" />
        <path d="M32 20 V47" fill="none" />
        <path d="M24.5 26 H39.5" fill="none" />
        <path d="M15.5 35 C16.5 43.5 23.5 47.5 32 47.5 C40.5 47.5 47.5 43.5 48.5 35" fill="none" />
        <path d="M11.5 38.5 L15.5 33 L20 38" fill="none" />
        <path d="M52.5 38.5 L48.5 33 L44 38" fill="none" />
      </>
    ),
  },
  la_ban: {
    shape: (
      <>
        <path d={COMPASS_STAR} transform="rotate(45 32 32) translate(32 32) scale(.62) translate(-32 -32)" />
        <path d={COMPASS_STAR} />
      </>
    ),
    detail: (
      <>
        <path d="M32 12.5 V51.5 M12.5 32 H51.5" />
        <circle cx="32" cy="32" r="2.4" fill="var(--ink, #1b2a33)" stroke="none" />
      </>
    ),
  },
  buom: {
    shape: (
      <>
        <path d="M31 12 V47" fill="none" />
        <path d="M33.5 16 L49 42 H33.5 Z" />
        <path d="M28.5 22 L15.5 42 H28.5 Z" />
        <path d="M13.5 46 H50.5 L45.5 52 H18.5 Z" />
        <path d="M31 11.5 L39.5 14 L31 16.5 Z" />
      </>
    ),
    detail: <path d="M36 27 H43 M36 34 H45.5 M22.5 31 H27 M20 37 H27" />,
  },
  hai_au: {
    shape: (
      <>
        <path d="M10.5 31 C16 22 25 22.5 32 32 C39 22.5 48 22 53.5 31 C47 29 40 31.5 32 40 C24 31.5 17 29 10.5 31 Z" />
        <ellipse cx="32" cy="38" rx="4" ry="8.5" />
        <path d="M32 46 L28 53 H36 Z" />
      </>
    ),
    detail: (
      <>
        <path d="M15 30.5 Q23 27.5 30 34 M49 30.5 Q41 27.5 34 34" />
        <path d="M32 33 V44" />
      </>
    ),
  },
  song: {
    shape: (
      <>
        <path d="M12 41 C15 27 27 19 38 21 C47 23 48.5 32.5 42 33.5 C36.5 34 34.5 28.5 38.5 26.5" fill="none" />
        <path d="M13 45.5 Q17.5 41.5 22 45.5 T31 45.5 T40 45.5 T49 45.5" fill="none" />
        <path d="M16 51 Q20 47.5 24 51 T32 51 T40 51" fill="none" />
      </>
    ),
  },
  sao_bien: {
    shape: <path d={starPath(32, 33, 21, 9.5, 5)} />,
    detail: (
      <>
        {STAR_ARMS.map((arm, i) => (
          <path key={i} d={`M${arm.x1.toFixed(2)} ${(arm.y1 + 1).toFixed(2)} L${arm.x2.toFixed(2)} ${(arm.y2 + 1).toFixed(2)}`} strokeDasharray="0.1 3.6" strokeWidth="2.4" />
        ))}
        <circle cx="32" cy="33" r="2.2" fill="var(--ink, #1b2a33)" stroke="none" />
      </>
    ),
  },
  ca_voi: {
    shape: (
      <>
        <path d="M10.5 41 C10.5 33 18 29 28 29 C38 29 44 34 48 38 C49.5 34.5 52 31.5 56 30.5 C55.5 34.5 54.5 37.5 52.5 40 C54.5 42 56.5 44 58 47 C54 46.5 51 45.5 48.5 44.5 C43.5 49.5 34.5 51.5 26 50.5 C17.5 49.5 10.5 47 10.5 41 Z" />
        <path d="M21 28 V19 M21 19 Q18.5 15.5 15 16.5 M21 19 Q23.5 15.5 27 16.5" fill="none" />
      </>
    ),
    detail: (
      <>
        <circle cx="17" cy="39.5" r="1.6" fill="var(--ink, #1b2a33)" stroke="none" />
        <path d="M14 44.5 Q27 49 41 45.5" />
      </>
    ),
  },
  hai_dang: {
    shape: (
      <>
        <path d="M25.5 51 L28.5 23 H35.5 L38.5 51 Z" />
        <path d="M27 23 H37 V17 H27 Z" />
        <path d="M25.5 17 L32 10.5 L38.5 17 Z" />
        <path d="M21 51.5 H43" fill="none" />
        <path d="M24 18.5 L13 15 M23.5 21 L11.5 21.5 M40 18.5 L51 15 M40.5 21 L52.5 21.5" fill="none" />
      </>
    ),
    detail: (
      <>
        <path d="M27 31 H37 M26.2 40 H37.8" />
        <path d="M30 20 H34" strokeWidth="2.4" />
      </>
    ),
  },
  banh_lai: {
    shape: (
      <>
        <circle cx="32" cy="32" r="13" fill="none" />
        <path d="M32 13 V51 M13 32 H51 M18.6 18.6 L45.4 45.4 M45.4 18.6 L18.6 45.4" fill="none" />
        <circle cx="32" cy="32" r="5.2" />
        {SPOKE_ENDS.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="2.3" />
        ))}
      </>
    ),
    detail: <circle cx="32" cy="32" r="1.9" fill="var(--ink, #1b2a33)" stroke="none" />,
  },
  bach_tuoc: {
    shape: (
      <>
        <path d="M18.5 34 C16.5 18 25 12.5 32 12.5 C39 12.5 47.5 18 45.5 34 Z" />
        <path d="M21.5 33 C19.5 41.5 13.5 40.5 13.5 47.5" fill="none" />
        <path d="M27.5 35 C26.5 43 21.5 45.5 22 51.5" fill="none" />
        <path d="M36.5 35 C37.5 43 42.5 45.5 42 51.5" fill="none" />
        <path d="M42.5 33 C44.5 41.5 50.5 40.5 50.5 47.5" fill="none" />
      </>
    ),
    detail: (
      <>
        <circle cx="26.5" cy="26" r="2.6" fill="var(--ink, #1b2a33)" stroke="none" />
        <circle cx="37.5" cy="26" r="2.6" fill="var(--ink, #1b2a33)" stroke="none" />
        <path d="M28 20 Q32 17.5 36 20" />
      </>
    ),
  },
  vo_oc: {
    shape: (
      <>
        <circle cx="30" cy="27" r="14.5" />
        <path d="M12.5 47.5 C12.5 41.5 22 40 32.5 40 C43.5 40 52 41.5 52 47.5 Z" />
        <path d="M46.5 38 C49.5 33 49 29 47.5 26 M51.5 40 C55.5 36 56 32.5 55 29" fill="none" />
      </>
    ),
    detail: <path d="M30 27 C30 24.5 33.5 24 34.5 26.5 C36 30 31.5 33 28 31.5 C23.5 29.5 24 22 29.5 20.5 C36 18.5 41.5 23.5 40.5 30" />,
  },
  mai_cheo: {
    shape: (
      <>
        <g transform="rotate(38 32 32)">{OAR_SHAPE}</g>
        <g transform="rotate(-38 32 32)">{OAR_SHAPE}</g>
      </>
    ),
    detail: (
      <>
        <path d="M32 43 V51" transform="rotate(38 32 32)" />
        <path d="M32 43 V51" transform="rotate(-38 32 32)" />
      </>
    ),
  },
};

/** Bản `<svg>` trần (64 × 64) của một huy hiệu — dùng khi cần lồng vào một hình SVG khác. */
export function GuildEmblemGlyph(props: { emblemId: GuildEmblemId } & Omit<SVGProps<SVGSVGElement>, 'viewBox' | 'children'>): ReactElement {
  const { emblemId, className, ...rest } = props;
  const art = ARTS[emblemId];
  return (
    <svg viewBox="0 0 64 64" className={className ? `gd-em__svg ${className}` : 'gd-em__svg'} focusable="false" aria-hidden="true" {...rest}>
      <circle cx="32" cy="32" r="31.4" className="gd-em__edge" />
      <circle cx="32" cy="32" r="29.4" className="gd-em__brass" />
      <path d="M9 24 A25 25 0 0 1 28 7" className="gd-em__shine" fill="none" />
      <circle cx="32" cy="32" r="25.6" className="gd-em__edge" />
      <circle cx="32" cy="32" r="24.4" className="gd-em__sea" />
      <ellipse cx="25" cy="19" rx="13" ry="7" className="gd-em__glow" />
      <g className="gd-em__halo">{art.shape}</g>
      <g className="gd-em__face">{art.shape}</g>
      {art.detail ? <g className="gd-em__detail">{art.detail}</g> : null}
    </svg>
  );
}

export function GuildEmblem(props: { emblemId: GuildEmblemId; size?: GuildEmblemSize; decorative?: boolean; className?: string }): ReactElement {
  const size = props.size ?? 64;
  const decorative = props.decorative ?? true;
  return (
    <span
      className={props.className ? `gd-em ${props.className}` : 'gd-em'}
      style={{ width: size, height: size }}
      data-emblem={props.emblemId}
      data-testid={`guild-emblem-${props.emblemId}`}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': t(`guildEmblem.${props.emblemId}.name`) })}
    >
      <GuildEmblemGlyph emblemId={props.emblemId} width={size} height={size} />
    </span>
  );
}
