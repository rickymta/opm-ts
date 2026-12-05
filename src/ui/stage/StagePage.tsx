import type { ReactElement, ReactNode } from 'react';
import { StagePageContext, STAGE_PAGE_CLASS } from './pageContext';
import './stage-page.css';

export interface StagePageProps {
  /** `false` = ngoài chế độ sân khấu: phần tử bọc "trong suốt" (`display: contents`), không cuộn, không ép breakpoint. */
  active?: boolean;
  children: ReactNode;
}

/**
 * Lớp trang trong sân khấu: vùng cuộn duy nhất (`overflow-y: auto`) chứa màn cũ ở kích thước px thiết kế.
 * Luôn dùng bố cục desktop (CSS: plugin PostCSS `.stage-page`; JS: `StagePageContext`).
 * Cây DOM giống hệt ở hai chế độ; chỉ lớp CSS và ngữ cảnh đổi.
 */
export function StagePage({ active = true, children }: StagePageProps): ReactElement {
  return (
    <StagePageContext.Provider value={active}>
      <div className={active ? `${STAGE_PAGE_CLASS} st-scroll` : 'stage-off'} data-testid={active ? 'stage-page' : undefined}>
        {children}
      </div>
    </StagePageContext.Provider>
  );
}
