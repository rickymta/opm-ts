/**
 * Quyết định THUẦN: có nên nhận giá trị đã lưu của hồ sơ thay cho bản cục bộ không.
 * Chỉ nhận khi giá trị lưu vừa ĐỔI (so với lần thấy trước), không có sửa đổi cục bộ chưa lưu xong,
 * không có lệnh lưu đang bay, và giá trị lưu thật sự khác bản cục bộ — để không đè thao tác dở dang.
 */
export function shouldAdoptStored<T>(input: {
  stored: T;
  lastSeen: T;
  local: T;
  /** Có sửa đổi cục bộ chưa được máy chủ xác nhận (đã xếp hàng, đang bay hoặc lưu lỗi). */
  dirty: boolean;
  /** Có lệnh lưu đang bay. */
  saving: boolean;
  equals?: (a: T, b: T) => boolean;
}): boolean {
  const eq = input.equals ?? Object.is;
  if (eq(input.stored, input.lastSeen)) return false;
  if (input.dirty || input.saving) return false;
  return !eq(input.stored, input.local);
}
