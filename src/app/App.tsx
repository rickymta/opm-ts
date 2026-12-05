import { useEffect, useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { t } from '../i18n';
import { audio, installAudioUnlock } from '../audio';
import { useAuth, useGame, usePrefs, useProfileView, useStore } from '../state/hooks';
import { formatRoute, navigate, useRoute } from './router';
import type { Route } from './route';
import { Shell } from './Shell';
import { Splash } from './Splash';
import { SplashScene } from './SplashScene';
import { NotFoundScene } from './NotFoundScene';
import { Icon } from '../ui/art/Icon';
import { LinkButton, Panel, ToastHost } from '../ui/components';
import {
  ArenaScreen, CampaignScreen, ContractsScreen, EndingScreen, FormationScreen, HeroScreen, HubScreen,
  DrillScreen, IntroScreen, LoginScreen, LoginScene, ResultScreen, RosterScreen, SettingsScreen, SettingsScene,
  FormationScene, HubScene, DrillScene, RosterScene,
  ContractsScene,
  ArenaScene,
} from '../ui/screens/meta';
import { CampaignScene } from '../ui/screens/meta';
import { SupplyScene, SupplyScreen } from '../ui/screens/meta';
import { GuildScene, GuildScreen } from '../ui/screens/meta';
import { BattleScreen } from '../ui/screens/battle/BattleScreen';
import { BattleScene } from '../ui/screens/battle/BattleScene';
import { ResultScene, IntroScene, EndingScene } from '../ui/screens/meta';
import { Stage, StagePage, resetStagePageScroll, useStageMode } from '../ui/stage';
import { checkCompat, type Compat } from '../state/compat';
import { AppErrorBoundary } from './ErrorBoundary';
import { TITLE_KEY } from './titleKeys';
import { IncompatibleNotice } from './IncompatibleNotice';
import './App.css';

const FOCUS_ROUTES: ReadonlySet<Route['name']> = new Set(['intro', 'battle', 'result', 'ending']);

// Cảnh sân khấu theo route. Route không có trong bảng dùng lớp trang (pageFrame).
const SCENES: Partial<Record<Route['name'], () => ReactElement>> = {
  hub: () => <HubScene />,
  formation: () => <FormationScene />,
  campaign: () => <CampaignScene />,
  battle: () => <BattleScene />,
  roster: () => <RosterScene />,
  hero: () => <RosterScene />,
  result: () => <ResultScene />,
  intro: () => <IntroScene />,
  ending: () => <EndingScene />,
  drill: () => <DrillScene />,
  settings: () => <SettingsScene />,
  notFound: () => <NotFoundScene />,
  contracts: () => <ContractsScene />,
  arena: () => <ArenaScene />,
  supply: () => <SupplyScene />,
  guild: () => <GuildScene />,
};

// Cảnh trước đăng nhập (ngoài ReadyApp), dùng ở chế độ sân khấu; để trống = giữ màn cũ trong lớp trang.
const PRE_AUTH_SCENES: { login?: () => ReactElement; splash?: () => ReactElement } = {
  login: () => <LoginScene />,
  splash: () => <SplashScene />,
};


function NotFound({ path }: { path: string }): ReactElement {
  return (
    <div className="app__nf-wrap">
      <Panel testId="screen-notfound">
        <div className="app__nf">
          <Icon name="campaign" size={48} className="app__nf-icon" />
          <h1 className="app__nf-title">{t('app.notFound')}</h1>
          <p className="app__nf-body dim">{t('app.notFoundBody')}</p>
          {path ? <p className="app__nf-body"><code>{path}</code></p> : null}
          <div className="app__nf-actions">
            <LinkButton to={{ name: 'hub' }} variant="primary" icon="hub">{t('common.backToHub')}</LinkButton>
          </div>
        </div>
      </Panel>
    </div>
  );
}

function renderScreen(route: Route): ReactElement {
  switch (route.name) {
    case 'intro': return <IntroScreen />;
    case 'hub': return <HubScreen />;
    case 'campaign': return <CampaignScreen />;
    case 'roster': return <RosterScreen />;
    case 'hero': return <HeroScreen />;
    case 'formation': return <FormationScreen />;
    case 'battle': return <BattleScreen />;
    case 'result': return <ResultScreen />;
    case 'contracts': return <ContractsScreen />;
    case 'arena': return <ArenaScreen />;
    case 'supply': return <SupplyScreen />;
    case 'guild': return <GuildScreen />;
    case 'settings': return <SettingsScreen />;
    case 'ending': return <EndingScreen />;
    case 'drill': return <DrillScreen />;
    case 'login':
      return <NotFound path="" />;
    case 'notFound':
      return <NotFound path={route.path} />;
  }
}

/**
 * Khung của mọi màn "trang" (Shell + màn cũ, đăng nhập, splash): MỘT cây phần tử cố định ở cả hai chế độ.
 * `stage` bật → sân khấu co giãn + lớp trang cuộn; tắt → các phần tử bọc "trong suốt" (`display: contents`) nên giao diện
 * web cũ y nguyên, và đổi chế độ giữa chừng (xoay máy, bàn phím ảo, đổi cỡ cửa sổ) không dựng lại màn → không mất state/focus.
 * Là hàm trả phần tử (không phải component) để gốc luôn là `<Stage>` — cùng kiểu, cùng vị trí với nhánh cảnh.
 */
function pageFrame(children: ReactNode, stage: boolean): ReactElement {
  return (
    <Stage scene="page" bare active={stage}>
      <StagePage active={stage}>{children}</StagePage>
    </Stage>
  );
}

/** Màn trước đăng nhập: cảnh sân khấu nếu đã đăng ký trong `PRE_AUTH_SCENES` (và đang ở chế độ sân khấu), ngược lại màn cũ trong lớp trang. */
function preAuthFrame(kind: 'login' | 'splash', legacy: ReactElement, stage: boolean): ReactElement {
  const scene = PRE_AUTH_SCENES[kind];
  if (stage && scene) {
    return (
      <Stage scene={kind}>
        <div className="app__route anim stage-fill">{scene()}</div>
      </Stage>
    );
  }
  return pageFrame(legacy, stage);
}

/** Máy chủ lệch phiên bản: thông báo toàn cửa sổ (không dựng màn game nào). Cửa sổ game khi có sân khấu, ngược lại bố cục cũ. */
function incompatFrame(compat: Exclude<Compat, { status: 'ok' }>, stage: boolean, authed: boolean): ReactElement {
  if (stage) {
    return (
      <Stage scene="incompatible">
        <div className="app__route anim stage-fill">
          <IncompatibleNotice compat={compat} stage authed={authed} />
        </div>
      </Stage>
    );
  }
  return pageFrame(<IncompatibleNotice compat={compat} stage={false} authed={authed} />, false);
}

/** Phần chỉ chạy khi đã đăng nhập và đã có nội dung + hồ sơ. */
function ReadyApp(): ReactElement {
  const route = useRoute();
  const view = useProfileView();
  const stage = useStageMode();

  const funnel =
    route.name === 'hub' &&
    view.profile.tutorial === 'battle' &&
    view.derived.campaignProgress.cleared === 0 &&
    view.activeBattleId == null;

  useEffect(() => {
    if (route.name === 'login') navigate({ name: 'hub' }, { replace: true });
    else if (funnel) navigate({ name: 'intro' }, { replace: true });
  }, [route.name, funnel]);

  // Đổi màn: cuộn lên đầu (trước khi vẽ, để không nháy vị trí cũ). Trong cửa sổ game vùng cuộn là lớp trang `.stage-page`, không phải window.
  useLayoutEffect(() => {
    if (!resetStagePageScroll()) window.scrollTo(0, 0);
  }, [route.name]);

  // Đổi màn: tiêu đề, focus. Lần dựng đầu của màn tự quản focus (trận) thì không cướp focus.
  const firstRun = useRef(true);
  useEffect(() => {
    const key = TITLE_KEY[route.name];
    document.title = key ? `${t('app.title')} — ${t(key)}` : t('app.title');
    const first = firstRun.current;
    firstRun.current = false;
    if (first && route.name === 'battle') return;
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [route.name]);

  // Đổi chế độ sân khấu khi đang mở: màn trang giữ nguyên cây DOM (focus còn nguyên); cảnh lõi ↔ Shell là hai cây khác nhau
  // nên màn dựng lại và focus rơi về body — chỉ khi đó mới đưa focus về landmark chính (`#main-content`, hoặc `main` đầu tiên).
  const prevStage = useRef(stage);
  useEffect(() => {
    if (prevStage.current === stage) return;
    prevStage.current = stage;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    (document.getElementById('main-content') ?? document.querySelector('main'))?.focus({ preventScroll: true });
  }, [stage]);

  if (route.name === 'login' || funnel) return preAuthFrame('splash', <Splash />, stage);
  const scene = SCENES[route.name];
  if (stage && scene) {
    return (
      <Stage scene={route.name}>
        <div key={route.name === 'hero' ? 'roster' : route.name} className="app__route anim stage-fill">
          <AppErrorBoundary scope="scene" stage resetKey={formatRoute(route)} routeName={route.name}>
            {scene()}
          </AppErrorBoundary>
        </div>
      </Stage>
    );
  }
  const variant = FOCUS_ROUTES.has(route.name) ? 'focus' : 'full';
  const shell = (
    <Shell variant={variant}>
      <div key={route.name} className="app__route anim">
        <AppErrorBoundary scope="scene" stage={stage} resetKey={formatRoute(route)} routeName={route.name}>
          {renderScreen(route)}
        </AppErrorBoundary>
      </div>
    </Shell>
  );
  return pageFrame(shell, stage);
}

export function App(): ReactElement {
  const game = useGame();
  const auth = useAuth();
  const prefs = usePrefs();
  const content = useStore(game.content);
  const profile = useStore(game.profile);

  // Một lần: nạp nội dung (công khai) + mở khoá âm thanh. `restore()` do main.tsx gọi.
  useEffect(() => {
    if (game.content.get().status === 'idle') void game.content.load();
    return installAudioUnlock();
  }, [game]);

  const { muted, volume } = prefs.settings;
  useEffect(() => {
    audio.setMuted(muted);
    audio.setVolume(volume);
  }, [muted, volume]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.motion = prefs.motionReduced ? 'reduced' : 'full';
    root.dataset.speed = prefs.settings.battleSpeed === 'fast' ? 'fast' : 'normal';
  }, [prefs.motionReduced, prefs.settings.battleSpeed]);

  const stage = useStageMode();
  const authed = auth.status === 'authenticated';
  // Cổng tương thích: nội dung/hồ sơ từ máy chủ lệch phiên bản → chỉ hiện thông báo, không dựng game với dữ liệu thiếu.
  const compat = checkCompat({ catalog: content.index?.catalog, view: authed ? profile.view : null });
  let body: ReactElement;
  if (compat.status !== 'ok') body = incompatFrame(compat, stage, authed);
  else if (!authed) body = preAuthFrame('login', <LoginScreen />, stage);
  else if (content.status !== 'ready' || !profile.view) body = preAuthFrame('splash', <Splash />, stage);
  else body = <ReadyApp />;

  return (
    <>
      {body}
      <ToastHost />
    </>
  );
}
