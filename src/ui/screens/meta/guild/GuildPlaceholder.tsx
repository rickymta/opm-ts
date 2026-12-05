/**
 * Khung dùng chung của các PLACEHOLDER tab (chỉ để chứng minh dữ liệu chảy từ store ra màn và nút chính gọi đúng lệnh).
 * Người làm mỗi tab THAY HẲN nội dung panel của mình và xoá phần dùng tệp này; không sửa tệp này cho tab khác.
 */
import type { ReactElement, ReactNode } from 'react';
import { Button } from '../../../components';
import { StageCta } from '../../../stage';

export type PhLayout = 'stage' | 'page';

/** Cảnh: hộp giấy neo tuyệt đối trong vùng thân tab (dưới dải tab, top 190 theo đặc tả). */
export function PhScene(props: { tab: string; children: ReactNode }): ReactElement {
  return <div className={`gd-ph st-paper gd-ph--${props.tab}`}>{props.children}</div>;
}

/** Màn đáp ứng: thẻ `panel` thường. */
export function PhPage(props: { tab: string; children: ReactNode }): ReactElement {
  return <section className={`panel panel--default gd-rph gd-rph--${props.tab}`}><div className="panel__body">{props.children}</div></section>;
}

export function PhButton(props: {
  layout: PhLayout;
  primary?: boolean;
  disabled?: boolean;
  busy?: boolean;
  onClick: () => void;
  testId: string;
  children: ReactNode;
}): ReactElement {
  if (props.layout === 'stage') {
    return props.primary ? (
      <StageCta size="sm" className="btn--primary" onClick={props.onClick} disabled={props.disabled} busy={props.busy} testId={props.testId}>
        {props.children}
      </StageCta>
    ) : (
      <button
        type="button"
        className="st-btn st-btn--sm"
        onClick={() => {
          if (!props.disabled && !props.busy) props.onClick();
        }}
        aria-disabled={props.disabled || props.busy ? 'true' : undefined}
        data-testid={props.testId}
      >
        {props.children}
      </button>
    );
  }
  return (
    <Button
      variant={props.primary ? 'primary' : 'secondary'}
      size="md"
      onClick={props.onClick}
      disabled={props.disabled}
      busy={props.busy}
      data-testid={props.testId}
    >
      {props.children}
    </Button>
  );
}

/** Lỗi nghiệp vụ cạnh nút đã bấm (`guild-action-error`), vùng `aria-live`. */
export function PhError(props: { error: string | null }): ReactElement {
  return <p className="gd-ph__error" role="alert" aria-live="polite" data-testid="guild-action-error">{props.error}</p>;
}
