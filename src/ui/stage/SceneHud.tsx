import type { ReactElement, ReactNode } from 'react';
import { t } from '../../i18n';
import { useGame, usePrefs } from '../../state/hooks';
import { useRoute } from '../../app/router';
import { useResourceChips } from '../../app/useResourceChips';
import type { Route } from '../../app/route';
import { StagePill, StageRoundButton } from './kit';
import './scene-frame.css';

/** Nút âm thanh của dải điều khiển cảnh (`mute-toggle`, tròn 56). */
export function SceneHudMute({ className, caption }: { className?: string; caption?: string }): ReactElement {
  const game = useGame();
  const muted = usePrefs().settings.muted;
  return (
    <StageRoundButton
      icon={muted ? 'mute' : 'sound'}
      label={t('a11y.mute')}
      size="sm"
      pressed={muted}
      caption={caption}
      className={`sf-hudbtn${className ? ` ${className}` : ''}`}
      testId="mute-toggle"
      onClick={() => game.prefs.set({ muted: !muted })}
    />
  );
}

/** Nút cài đặt (`nav-settings`, `aria-current="page"` khi đang ở màn cài đặt). */
export function SceneHudSettings({ className, caption }: { className?: string; caption?: string }): ReactElement {
  const route = useRoute();
  return (
    <StageRoundButton
      icon="settings"
      label={t('nav.settings')}
      size="sm"
      to={{ name: 'settings' }}
      caption={caption}
      aria-current={route.name === 'settings' ? 'page' : undefined}
      className={`sf-hudbtn${className ? ` ${className}` : ''}`}
      testId="nav-settings"
    />
  );
}

/** Nút về bến cảng (`nav-hub`, tròn 56). */
export function SceneHudHome({ className, caption }: { className?: string; caption?: string }): ReactElement {
  return (
    <StageRoundButton
      icon="hub"
      label={t('nav.hub')}
      size="sm"
      to={{ name: 'hub' }}
      caption={caption}
      className={`sf-hudbtn${className ? ` ${className}` : ''}`}
      testId="nav-hub"
    />
  );
}

/** Nút quay lại (`scene-back`, tròn 72 màu hổ phách đặc). */
export function SceneHudBack({ to, label, className }: { to: Route; label: string; className?: string }): ReactElement {
  return (
    <StageRoundButton icon="back" label={label} to={to} className={`sf__back${className ? ` ${className}` : ''}`} testId="scene-back" />
  );
}

export interface SceneHudProps {
  /** Hiện hai thanh tài nguyên (mặc định `true`). */
  resources?: boolean;
  /** Nút tròn phụ đặt trước nút âm thanh. */
  tools?: ReactNode;
  /** Quay lại (cuối cụm). `undefined` → về bến cảng; `null` → không có. */
  back?: { to: Route; label: string } | null;
  /** Nút về bến cảng (mặc định `true`; luôn ẩn khi `back` đã về hub). */
  home?: boolean;
  className?: string;
}

/**
 * Cụm điều khiển đầu cảnh (góc trên phải: right 16, top 14, cao 72, canh giữa dọc, gap 12).
 * Thứ tự cố định: tài nguyên, tools, âm thanh, cài đặt, về bến cảng, quay lại.
 * Hiện chỉ `SceneFrame` dựng cả cụm. Cảnh tự bố cục dùng từng nút lẻ để có đúng nút + lớp CSS: sảnh (`SceneHudMute` + `SceneHudSettings`),
 * trận (`SceneHudMute`), đăng nhập (`SceneHudMute`). Muốn cả cụm thì đặt `<SceneHud …/>` trong gốc cảnh (position: absolute).
 */
export function SceneHud({ resources = true, tools, back, home = true, className }: SceneHudProps): ReactElement {
  const chips = useResourceChips();
  const backTarget = back === undefined ? { to: { name: 'hub' } as Route, label: t('common.backToHub') } : back;
  const showHome = home && (!backTarget || backTarget.to.name !== 'hub');
  return (
    <div className={`sf__cluster${className ? ` ${className}` : ''}`}>
      {resources ? (
        <>
          <StagePill icon="materials" label={t('res.materials')} value={chips.materials} testId="res-materials" />
          <StagePill icon="tokens" label={t('res.tokens')} value={chips.tokens} testId="res-tokens" />
        </>
      ) : null}
      {tools}
      <SceneHudMute />
      <SceneHudSettings />
      {showHome ? <SceneHudHome /> : null}
      {backTarget ? <SceneHudBack to={backTarget.to} label={backTarget.label} /> : null}
    </div>
  );
}
