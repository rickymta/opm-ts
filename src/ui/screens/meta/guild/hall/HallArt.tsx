/**
 * Hình vẽ nguyên bản của tab SẢNH BANG (inline SVG, không ảnh ngoài): rương thưởng chờ nhận (nắp hé, ánh đồng thau)
 * và ba túi/hòm/rương của quỹ bang. Màu lấy từ token của sân khấu (có màu dự phòng cho màn đáp ứng).
 */
import type { ReactElement } from 'react';
import type { GuildDonationTier } from '../../../../../contracts/guild';

const WOOD = 'var(--brass-lo, #8f6a26)';
const INK = 'var(--ink, #1b2a33)';
const BRASS = 'var(--brass-hi, #efc56e)';

/** Rương gỗ nắp hé, ánh đồng thau trào ra (6.1). */
export function ClaimChestArt({ size = 56 }: { size?: number }): ReactElement {
  return (
    <svg className="gh-art gh-art--chest" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M14 30 L18 8 H46 L50 30 Z" fill={BRASS} opacity=".55" />
      <rect x="8" y="30" width="48" height="26" rx="4" fill={WOOD} stroke={INK} strokeWidth="3" />
      <path d="M8 32 L12 20 Q32 12 52 20 L56 32 Z" fill="#a67a30" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="28" y="30" width="8" height="12" rx="2" fill={BRASS} stroke={INK} strokeWidth="2.5" />
      <path d="M8 44 H56" stroke={INK} strokeWidth="2.5" />
    </svg>
  );
}

/** Túi nhỏ / hòm vừa / rương lớn (mức góp quỹ). */
export function TierArt({ tier, size = 44 }: { tier: GuildDonationTier; size?: number }): ReactElement {
  return (
    <svg className={`gh-art gh-art--${tier}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {tier === 'small' ? (
        <>
          <path d="M16 18 Q8 30 12 40 Q24 46 36 40 Q40 30 32 18 Z" fill="#b98a45" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M16 18 Q24 22 32 18 L30 12 Q24 15 18 12 Z" fill="#a67a30" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="24" cy="31" r="5" fill={BRASS} stroke={INK} strokeWidth="2" />
        </>
      ) : null}
      {tier === 'medium' ? (
        <>
          <rect x="6" y="18" width="36" height="22" rx="3" fill="#a67a30" stroke={INK} strokeWidth="2.5" />
          <path d="M6 22 Q24 10 42 22" fill="#b98a45" stroke={INK} strokeWidth="2.5" />
          <path d="M6 30 H42" stroke={INK} strokeWidth="2.5" />
          <rect x="21" y="26" width="6" height="8" rx="1.5" fill={BRASS} stroke={INK} strokeWidth="2" />
        </>
      ) : null}
      {tier === 'large' ? (
        <>
          <path d="M8 16 L10 8 H38 L40 16" fill={BRASS} opacity=".6" />
          <rect x="4" y="20" width="40" height="22" rx="3" fill={WOOD} stroke={INK} strokeWidth="2.5" />
          <path d="M4 22 Q24 6 44 22 V26 H4 Z" fill="#b98a45" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="4" y="30" width="40" height="3" fill={INK} />
          <rect x="20" y="25" width="8" height="12" rx="2" fill={BRASS} stroke={INK} strokeWidth="2" />
          <circle cx="24" cy="31" r="1.6" fill={INK} />
        </>
      ) : null}
    </svg>
  );
}
