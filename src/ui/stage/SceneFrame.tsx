import type { HTMLAttributes, ReactElement, ReactNode } from 'react';
import type { Route } from '../../app/route';
import { StageBackdrop, type BackdropKind } from './StageBackdrop';
import { StageTitle } from './kit';
import { SceneHud } from './SceneHud';
import './scene-frame.css';

/** Chiều cao dải đầu cảnh (px thiết kế): nội dung cảnh không nên chiếm vùng 0–110 phía trên. */
export const SCENE_HEADER_H = 110;

export interface SceneFrameProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children' | 'className'> {
  /** → `data-testid="screen-<name>"` và lớp `sf--<name>` ở gốc. */
  name: string;
  /** Tiêu đề duy nhất (`<h1>`) của màn, góc trên trái. */
  title: string;
  /** Dòng phụ nhỏ (chữ viền / nhãn) dưới tiêu đề. */
  subtitle?: ReactNode;
  /** Nút quay lại tròn màu hổ phách (cuối cụm phải). Mặc định về bến cảng; `null` = ẩn. */
  back?: { to: Route; label: string } | null;
  /** Loại nền dựng sẵn hoặc một node tuỳ ý. Mặc định `sea`. */
  backdrop?: BackdropKind | ReactNode;
  tone?: 'day' | 'dusk' | 'night';
  /** Hiện hai thanh tài nguyên (Đồng Vàng, Hải Lệnh). Mặc định `true`. */
  resources?: boolean;
  /** Nút tròn phụ đặt trước nút âm thanh. */
  tools?: ReactNode;
  /** Hiện nút về bến cảng `nav-hub` (mặc định `true`; vẫn ẩn khi `back` đã về hub). `false` = không dựng. */
  home?: boolean;
  className?: string;
  /** Nội dung cảnh, định vị tuyệt đối. */
  children: ReactNode;
}

const BACKDROP_KINDS: readonly string[] = ['chart', 'deck', 'cabin', 'sea', 'harbor'];

function isBackdropKind(value: unknown): value is BackdropKind {
  return typeof value === 'string' && BACKDROP_KINDS.includes(value);
}

/** Khung chung của một cảnh: nền, tiêu đề trái trên, cụm tài nguyên/âm thanh/cài đặt/quay lại bên phải, thân cảnh. */
export function SceneFrame({
  name, title, subtitle, back, backdrop = 'sea', tone = 'day', resources = true, tools, home = true, className, children, ...rest
}: SceneFrameProps): ReactElement {
  return (
    <div {...rest} className={`sf sf--${name}${className ? ` ${className}` : ''}`} data-testid={`screen-${name}`}>
      {isBackdropKind(backdrop) ? <StageBackdrop kind={backdrop} tone={tone} /> : <div className="sf__backdrop" aria-hidden="true">{backdrop}</div>}
      <header className="sf__head">
        <div className="sf__titlebar">
          <StageTitle>{title}</StageTitle>
          {subtitle ? <div className="sf__subtitle st-outline">{subtitle}</div> : null}
        </div>
        <SceneHud resources={resources} tools={tools} back={back} home={home} />
      </header>
      {/* Thân cảnh đứng SAU tiêu đề/điều khiển trong DOM (thứ tự đọc + Tab); z-index giữ dải đầu nằm trên. */}
      <div className="sf__body st-enter">{children}</div>
    </div>
  );
}
