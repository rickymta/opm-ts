/**
 * Kiểu chung của tầng mỹ thuật. Mọi hình là SVG nguyên bản vẽ bằng mã (không tệp ngoài).
 */
import type { ReactElement } from 'react';
import type { EnemyId, HeroId } from '../../contracts/content';

/** xs 28px (dải lượt) · sm 44px (ô lưới điện thoại) · md 72px · lg 120px · xl 220px (chi tiết). */
export type PortraitSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface PortraitArtProps {
  /** 'low' cho xs/sm: bỏ chi tiết nhỏ, giữ silhouette; 'high' cho md trở lên. */
  detail: 'low' | 'high';
}

/**
 * Một chân dung: trả về các phần tử SVG (bọc trong `<g>`) vẽ trong hệ toạ độ viewBox
 * `0 0 120 120`, KHÔNG vẽ nền/khung (component `Portrait` lo khung, nền và kích thước).
 * Màu dùng hằng trong tệp chân dung; không dùng id toàn cục (gradient/clipPath phải có id
 * duy nhất qua `useId`) để nhiều chân dung cùng trang không đụng nhau.
 */
export type PortraitArt = (props: PortraitArtProps) => ReactElement;

export type HeroPortraits = Record<HeroId, PortraitArt>;
export type EnemyPortraits = Record<EnemyId, PortraitArt>;

/** Ba người hướng dẫn của luồng tân thủ: chung · phe Hải quân · phe Hải tặc. */
export const MENTOR_IDS = ['mentor_common', 'mentor_marine', 'mentor_pirate'] as const;
export type MentorId = (typeof MENTOR_IDS)[number];
export type MentorPortraits = Record<MentorId, PortraitArt>;
