/**
 * Bảng chi tiết dạng TRƯỢT TỪ ĐÁY cho mobile (đặc tả 3.5): đầu (tiêu đề + nút đóng), thân cuộn,
 * CHÂN GHIM chứa cụm hành động; Esc / chạm nền phủ / nút đóng đều đóng; focus vào tiêu đề khi mở,
 * trả focus về phần tử đã mở khi đóng. Bọc `BottomSheet` của nền tảng (từ 768 nó là hộp thoại giữa —
 * các màn meta chỉ dùng dưới 768, từ 768 chi tiết nằm cạnh danh sách).
 */
import type { ReactElement, ReactNode } from 'react';
import { BottomSheet } from './platform';

export interface DetailSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Cụm hành động ghim ở chân (nút chính + lý do khoá…). */
  footer?: ReactNode;
  testId?: string;
  children: ReactNode;
}

export function DetailSheet({ open, onClose, title, footer, testId, children }: DetailSheetProps): ReactElement | null {
  return (
    <BottomSheet open={open} onClose={onClose} title={title} footer={footer} testId={testId}>
      {children}
    </BottomSheet>
  );
}
