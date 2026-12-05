/**
 * id (hero / địch / người hướng dẫn) → URL ảnh thay cho chân dung SVG.
 *
 * Thêm một dòng để đổi hình một nhân vật ở mọi màn:
 *   de_chan: new URL('./img/de_chan.webp', import.meta.url).href,
 * hoặc URL tuyệt đối: de_chan: 'https://example.com/de_chan.webp',
 * Ảnh tải lỗi sẽ tự rơi về chân dung SVG.
 *
 * Mục có thể là chuỗi URL (hình dạng mặc định `full`) hoặc `{ url, shape, focus }`:
 *  - `shape: 'full'`: ảnh dựng đứng 2:3 (toàn thân) — khung 2:3, `object-position` giữa.
 *  - `shape: 'bust'`: ảnh ngang/vuông (cận mặt) — khung VUÔNG lấy nét tại `focus` (`'x% y%'`), không bao giờ nhét vào ô 2:3.
 * Quy tắc cắt này chỉ được dùng ở chế độ sân khấu (`StageFigure`/`.st-figure`); màn cũ giữ cách vẽ cũ.
 */
const portraitDirectory = `${import.meta.env.BASE_URL}art/portraits/`;

export type PortraitShape = 'full' | 'bust';

export interface PortraitImageEntry {
  url: string;
  shape: PortraitShape;
  /** Điểm lấy nét `object-position` khi cắt vuông (`'x% y%'`). */
  focus: string;
}

export type PortraitImageSource = string | PortraitImageEntry;

/** Điểm lấy nét mặc định (giữa ảnh). */
export const DEFAULT_PORTRAIT_FOCUS = '50% 50%';

const full = (file: string): PortraitImageEntry => ({ url: portraitDirectory + file, shape: 'full', focus: DEFAULT_PORTRAIT_FOCUS });
const bust = (file: string, focus: string): PortraitImageEntry => ({ url: portraitDirectory + file, shape: 'bust', focus });

/** Kích thước nguồn: hero 176×267 (2:3); de_chan 800×560, akainu 1000×563, shirohige 640×720, coby 210×210 là cận mặt. */
export const PORTRAIT_IMAGES: Partial<Record<string, PortraitImageSource>> = {
  de_chan: bust('jinbe.jpg', '50% 42%'),
  tia_noi: full('luffy.jpg'),
  va_mach: full('chopper.jpg'),
  canh_vit: full('sanji.jpg'),
  diem_neo: full('franky.jpg'),
  do_song: full('usopp.jpg'),
  mu_suong: full('nami.jpg'),
  khoan_tang: full('zoro.jpg'),
  mentor_common: bust('coby-young.png', '50% 40%'),
  mentor_marine: bust('akainu.jpg', '50% 55%'),
  mentor_pirate: bust('shirohige.jpg', '40% 28%'),
};

const FAILED = new Set<string>();

/** Đánh dấu một URL ảnh đã tải lỗi (mức module: mọi Portrait cùng URL sẽ dùng SVG). */
export function markPortraitImageFailed(url: string): void {
  FAILED.add(url);
}

/** Xoá toàn bộ dấu lỗi (cho test). */
export function resetPortraitImageFailures(): void {
  FAILED.clear();
}

function urlOf(source: PortraitImageSource | undefined): string | null {
  const url = typeof source === 'string' ? source : source?.url;
  return typeof url === 'string' && url !== '' ? url : null;
}

/** URL ảnh thay thế cho id, hoặc null nếu không có / đã bị đánh dấu lỗi. */
export function portraitImageFor(defId: string): string | null {
  if (!Object.prototype.hasOwnProperty.call(PORTRAIT_IMAGES, defId)) return null;
  const url = urlOf(PORTRAIT_IMAGES[defId]);
  if (url === null || FAILED.has(url)) return null;
  return url;
}

export interface PortraitImageMeta {
  shape: PortraitShape;
  focus: string;
}

/** Hình dạng + điểm lấy nét của ảnh id (mục chuỗi / không có → `full`, giữa ảnh). */
export function portraitMetaFor(defId: string): PortraitImageMeta {
  const source = Object.prototype.hasOwnProperty.call(PORTRAIT_IMAGES, defId) ? PORTRAIT_IMAGES[defId] : undefined;
  if (source && typeof source === 'object') return { shape: source.shape, focus: source.focus };
  return { shape: 'full', focus: DEFAULT_PORTRAIT_FOCUS };
}
