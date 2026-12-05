import type { ReactElement, ReactNode } from 'react';
import { Dialog } from './Dialog';
import './BottomSheet.css';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  /** Vùng hành động ghim dưới đáy. */
  footer?: ReactNode;
  testId?: string;
}

/** Chi tiết dạng bottom sheet (< 768); từ 768 là hộp thoại giữa. Dựng trên Dialog. */
export function BottomSheet({ open, onClose, title, children, footer, testId = 'bottom-sheet' }: BottomSheetProps): ReactElement | null {
  return (
    <Dialog open={open} onClose={onClose} title={title} actions={footer} testId={testId} variant="sheet" autoFocusTitle>
      {children}
    </Dialog>
  );
}
