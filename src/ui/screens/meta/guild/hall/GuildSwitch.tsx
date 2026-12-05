/**
 * Công tắc bật/tắt dùng cho cả hai đường vẽ: cảnh → `StageSwitch` của kit (đồng thau); màn đáp ứng → công tắc đơn giản
 * (`<button role="switch">`, vùng chạm ≥ 44px, kiểu `.gh-rswitch` trong HallScreen.css). Chữ trạng thái luôn hiện cạnh công tắc.
 */
import type { ReactElement } from 'react';
import { StageSwitch } from '../../../../stage';

export function GuildSwitch(props: {
  layout: 'stage' | 'page';
  checked: boolean;
  busy?: boolean;
  /** `id` của phần tử nhãn có sẵn. */
  labelledBy: string;
  onLabel: string;
  offLabel: string;
  onChange: (next: boolean) => void;
  testId: string;
}): ReactElement {
  if (props.layout === 'stage') {
    return (
      <StageSwitch
        checked={props.checked}
        disabled={props.busy}
        aria-labelledby={props.labelledBy}
        onLabel={props.onLabel}
        offLabel={props.offLabel}
        onChange={props.onChange}
        testId={props.testId}
      />
    );
  }
  return (
    <button
      type="button"
      role="switch"
      className="gh-rswitch"
      aria-checked={props.checked}
      aria-labelledby={props.labelledBy}
      disabled={props.busy}
      onClick={() => props.onChange(!props.checked)}
      data-testid={props.testId}
    >
      <span className="gh-rswitch__track" aria-hidden="true"><span className="gh-rswitch__thumb" /></span>
      <span className="gh-rswitch__text">{props.checked ? props.onLabel : props.offLabel}</span>
    </button>
  );
}
