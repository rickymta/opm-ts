/**
 * Hàm THUẦN của bàn phím thư mục bang (docs/DAC-TA-BANG-HOI.md 6.3): mũi tên trong danh sách và trong bộ chọn huy hiệu.
 */

/** Đích của phím trong DANH SÁCH một cột: lên/xuống đổi hàng (không vòng), Home/End về đầu/cuối. null = phím không xử lý. */
export function listKeyTarget(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  const at = Math.min(Math.max(index, 0), count - 1);
  if (key === 'ArrowDown') return Math.min(count - 1, at + 1);
  if (key === 'ArrowUp') return Math.max(0, at - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/** Đích của phím trong LƯỚI huy hiệu (`radiogroup`, `cols` cột): trái/phải vòng quanh, lên/xuống nhảy một hàng (không vòng), Home/End. */
export function gridKeyTarget(key: string, index: number, count: number, cols: number): number | null {
  if (count <= 0 || cols <= 0) return null;
  const at = Math.min(Math.max(index, 0), count - 1);
  if (key === 'ArrowRight') return (at + 1) % count;
  if (key === 'ArrowLeft') return (at - 1 + count) % count;
  if (key === 'ArrowDown') return at + cols < count ? at + cols : at;
  if (key === 'ArrowUp') return at - cols >= 0 ? at - cols : at;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
