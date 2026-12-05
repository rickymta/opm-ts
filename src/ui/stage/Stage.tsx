import { useLayoutEffect, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { useStageMetrics } from './useStageMetrics';
import { t } from '../../i18n';
import { ConnectionBanner } from '../../app/ConnectionBanner';
import './stage.css';
import './stage-kit.css';

export interface StageProps {
  /** Tên cảnh (`data-scene`): hub | formation | battle | page. */
  scene: string;
  /**
   * Biến thể "trần": không có `id="main-content"`, liên kết bỏ qua, dải kết nối riêng
   * (lớp trang đã có `Shell` lo các thứ này, hoặc tự có landmark như đăng nhập/splash).
   */
  bare?: boolean;
  /**
   * `false` = không ở chế độ sân khấu: các phần tử bọc vẫn được dựng (để cây DOM của màn không đổi khi viewport
   * vượt ngưỡng `STAGE_QUERY` → không mất state) nhưng "trong suốt về bố cục" (`display: contents`), không transform,
   * không `data-stage`, không biến CSS của sân khấu.
   */
  active?: boolean;
  children: ReactNode;
}

/** Khung "cửa sổ game": hộp tỉ lệ 16:10–16:9 căn giữa viewport; đơn vị HUD là `--u`. */
export function Stage({ scene, bare = false, active = true, children }: StageProps): ReactElement {
  const metrics = useStageMetrics();
  const { width, height, scale } = metrics;
  useLayoutEffect(() => {
    if (!active) return undefined;
    const root = document.documentElement;
    root.dataset.stage = 'on';
    return () => {
      delete root.dataset.stage;
    };
  }, [active]);
  // Công bố hình học của hộp sân khấu (px thật) cho phần tử nằm ngoài nó (toast qua portal). `metrics` đổi theo kích thước viewport.
  useLayoutEffect(() => {
    if (!active) return undefined;
    const root = document.documentElement;
    root.dataset.stageKind = bare ? 'page' : 'scene';
    root.dataset.stageScene = scene;
    root.style.setProperty('--stage-scale', String(scale));
    root.style.setProperty('--stage-x', `${Math.max(0, (window.innerWidth - width * scale) / 2)}px`);
    root.style.setProperty('--stage-y', `${Math.max(0, (window.innerHeight - height * scale) / 2)}px`);
    return () => {
      delete root.dataset.stageKind;
      delete root.dataset.stageScene;
      root.style.removeProperty('--stage-scale');
      root.style.removeProperty('--stage-x');
      root.style.removeProperty('--stage-y');
    };
  }, [active, bare, scene, metrics, width, height, scale]);

  // Luôn là một `div` (không đổi kiểu phần tử) để chuyển cảnh ↔ trang không dựng lại khung;
  // cảnh lõi mang vai trò landmark `main` bằng thuộc tính.
  const landmark = active && !bare;
  return (
    <div className={active ? 'stage-root' : 'stage-off'} data-testid={active ? 'stage-root' : undefined}>
      {landmark ? (
        <a className="shell__skip" href="#main-content" onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>
          {t('a11y.skip')}
        </a>
      ) : null}
      {landmark ? (
        <div className="stage-root__banner">
          <ConnectionBanner />
        </div>
      ) : null}
      <div
        {...(landmark ? { id: 'main-content', role: 'main', tabIndex: -1 } : {})}
        className={active ? 'stage' : 'stage-off'}
        data-testid={active ? 'stage' : undefined}
        data-scene={active ? scene : undefined}
        data-stage-h={active ? Math.round(height) : undefined}
        style={active ? ({
          width,
          height,
          transform: `translate(-50%, -50%) scale(${scale})`,
          ['--stage-h' as string]: `${height}px`,
          ['--stage-scale' as string]: String(scale),
        } as CSSProperties) : undefined}
      >
        {children}
      </div>
    </div>
  );
}
