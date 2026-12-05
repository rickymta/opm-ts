/**
 * Bản địa hoá tập trung. Mọi chuỗi hiển thị nằm trong `locales/<mã>/*.json` ở gốc repo
 * (client import trực tiếp; test phía server đọc cùng các tệp này để kiểm khoá nội dung).
 * Thêm ngôn ngữ: tạo thư mục `locales/<mã>/` cùng các namespace rồi đăng ký vào LOCALES.
 *
 * Namespace (mỗi tệp một nhóm, khoá phẳng dạng chấm "unit.de_chan.name", tham số "{name}"):
 *  content — tên/mô tả nhân vật, kỹ năng, địch, khu, màn, cốt truyện, hợp đồng, thử thách, bot, gợi ý theo màn
 *  report  — giải thích thắng/thua và gợi ý chung do server chọn khoá (`explain.*`, `hint.generic.*`)
 *  common  — trạng thái, vai trò, tài nguyên, điều hướng, nhãn dùng chung, lỗi API, tài khoản
 *  battle  — màn trận đấu, log sự kiện, lý do khoá kỹ năng, hướng dẫn tương tác
 *  meta    — tổng quan trạm, bản đồ, đội, bố trí, kết quả, hợp đồng, đấu trường, cài đặt, tổng kết
 */
import viContent from '../../locales/vi/content.json';
import viReport from '../../locales/vi/report.json';
import viCommon from '../../locales/vi/common.json';
import viBattle from '../../locales/vi/battle.json';
import viMeta from '../../locales/vi/meta.json';

export type Dictionary = Record<string, string>;
export type LocaleId = 'vi';

const LOCALES: Record<LocaleId, Dictionary> = {
  vi: { ...viCommon, ...viContent, ...viReport, ...viBattle, ...viMeta } as Dictionary,
};

let current: LocaleId = 'vi';

export function setLocale(id: LocaleId): void {
  current = id;
}

export function getLocale(): LocaleId {
  return current;
}

export function hasKey(key: string, locale: LocaleId = current): boolean {
  return Object.prototype.hasOwnProperty.call(LOCALES[locale], key);
}

export function allKeys(locale: LocaleId = current): string[] {
  return Object.keys(LOCALES[locale]);
}

/**
 * Bổ sung chuỗi DỰ PHÒNG: chỉ thêm khoá CHƯA có (không ghi đè tệp locale). Dùng cho chế độ
 * dev `?mock=1` khi `content.json` / `report.json` của server chưa sẵn.
 */
export function registerFallbackStrings(dict: Dictionary, locale: LocaleId = current): void {
  const target = LOCALES[locale];
  for (const [key, value] of Object.entries(dict)) {
    if (!Object.prototype.hasOwnProperty.call(target, key)) target[key] = value;
  }
}

/** Trả về chuỗi đã nội suy; thiếu khoá → trả về chính khoá (dễ phát hiện khi kiểm thử). */
export function t(key: string, params?: Record<string, string | number>): string {
  const template = LOCALES[current][key];
  if (template === undefined) return key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}
