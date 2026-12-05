import { useEffect, useRef, useState } from 'react';
import type { FocusEvent, MouseEvent, ReactElement, ReactNode } from 'react';
import { Icon, formatRoute, t } from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { PRACTICE_ACTIONS } from './lobbyCharacters';
import type { LobbyCharacter, PracticeAction } from './lobbyCharacters';
import { SpriteActor } from './SpriteActor';

const START = 66;
/** Điểm xuất phát của biến thể `stage` (đứng trên lối mòn giữa tranh). */
const STAGE_START = 56;
const MIN = 6;
const MAX = 94;
const RUN_SPEED = 26;
const FOOSHA = {
  background: `${import.meta.env.BASE_URL}art/foosha-village.webp`,
  nameKey: 'hub.harbor.foosha',
  regionKey: 'hub.harbor.region',
};

interface Destination {
  id: 'campaign' | 'roster' | 'contracts' | 'arena';
  route: Route;
  icon: IconName;
}

interface HarborPromenadeProps {
  destinations: readonly Destination[];
  /** `stage`: dựng cho cảnh sân khấu (lớp nền toàn khung, biển chỉ đường nổi, điều khiển tròn). Mặc định giữ nguyên bản web. */
  variant?: 'default' | 'stage';
  /** Chỉ biến thể `stage`: nội dung thế giới (tranh phố cảng + toà nhà) thay cho ảnh nền và các biển chỉ đường. */
  world?: ReactNode;
  /** Nhân vật đang chọn (từ `useLobbyCharacter`); đổi nhân vật thì dừng chạy / đòn đang diễn ra. */
  character: LobbyCharacter;
  /** Chỉ biến thể `stage`: lớp HUD đặt giữa thế giới và nhóm điều khiển (để thứ tự Tab: toà nhà → HUD → điều khiển). */
  after?: ReactNode;
}

/** Biến thể `stage`: nút điều khiển kèm chú thích nhìn thấy (16px) bên dưới; bản web cũ không bọc gì thêm. */
function WalkCell({ stage, caption, children }: { stage: boolean; caption: string; children: ReactNode }): ReactElement {
  if (!stage) return <>{children}</>;
  return (
    <span className="mt-promenade__cell">
      {children}
      <span className="mt-promenade__caption st-outline" aria-hidden="true">{caption}</span>
    </span>
  );
}

export function HarborPromenade({ destinations, variant = 'default', character, world: streetWorld, after }: HarborPromenadeProps): ReactElement {
  const stage = variant === 'stage';
  const startAt = stage ? STAGE_START : START;
  // Thế giới biến thể `stage` dài gấp ~3 sân khấu: chạy chậm hơn (tính theo %) và bước ngắn hơn để cùng cảm giác tốc độ.
  const speed = stage ? 15 : RUN_SPEED;
  const stepScale = stage ? 0.72 : 1;
  // Biên trái của biến thể `stage` chừa chỗ cho bảng nhiệm vụ (rộng 400 thiết kế) che lấp nhân vật.
  const minPos = stage ? 14 : MIN;
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const actor = useRef<HTMLDivElement>(null);
  const position = useRef(startAt);
  const target = useRef(startAt);
  const frame = useRef<number | null>(null);
  const [action, setAction] = useState<PracticeAction | null>(null);
  const { actions } = character;
  const noRun = !character.run;
  const noAnimText = t('hub.stage.character.noAnim');

  function updateScene(): void {
    const scroller = viewport.current;
    const terrain = world.current;
    if (!scroller || !terrain || !actor.current) return;
    actor.current.style.left = `${position.current}%`;
    scroller.scrollLeft = terrain.offsetWidth * position.current / 100 - scroller.clientWidth / 2;
  }

  useEffect(() => {
    updateScene();
    const scroller = viewport.current;
    const resize = new ResizeObserver(updateScene);
    if (scroller) resize.observe(scroller);
    return () => {
      resize.disconnect();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, []);

  function moveTo(next: number): void {
    if (!character.run) return;
    setAction(null);
    const avatar = actor.current;
    if (!avatar) return;
    target.current = Math.max(minPos, Math.min(MAX, next));
    if (target.current !== position.current) {
      avatar.dataset.facing = target.current < position.current ? 'left' : 'right';
    }
    const reduce = avatar.closest('[data-motion="reduced"]') !== null
      || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      position.current = target.current;
      avatar.dataset.running = 'false';
      updateScene();
      return;
    }
    if (frame.current !== null || target.current === position.current) return;

    avatar.dataset.running = 'true';
    let lastTime: number | null = null;
    function tick(time: number): void {
      const elapsed = lastTime === null ? 0 : Math.min(50, time - lastTime);
      lastTime = time;
      const distance = target.current - position.current;
      const step = speed * elapsed / 1000;
      position.current += Math.abs(distance) <= step ? distance : Math.sign(distance) * step;
      updateScene();
      if (position.current === target.current) {
        frame.current = null;
        if (actor.current) actor.current.dataset.running = 'false';
        return;
      }
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }

  function stopTravel(): void {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    target.current = position.current;
    if (actor.current) actor.current.dataset.running = 'false';
  }

  function playAction(next: PracticeAction): void {
    if (!actions || action !== null) return;
    stopTravel();
    setAction(next);
  }

  // Đổi nhân vật (từ hộp chọn): dừng chạy và đòn đang diễn ra, giữ nguyên vị trí trên phố.
  useEffect(() => {
    stopTravel();
    setAction(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.id]);

  function moveToPointer(event: MouseEvent<HTMLDivElement>): void {
    if (event.target instanceof Element && event.target.closest('a, button')) return;
    const bounds = world.current?.getBoundingClientRect();
    if (bounds?.width) moveTo((event.clientX - bounds.left) * 100 / bounds.width);
  }

  /**
   * Điều hướng bàn phím tới một toà nhà: nhân vật chạy (hoặc dịch chuyển khi giảm chuyển động) tới đó nên camera bám theo
   * đúng mô hình thường; focus bằng chuột không đụng tới nhân vật.
   */
  function walkToFocusedBuilding(event: FocusEvent<HTMLDivElement>): void {
    const el = event.target;
    const terrain = world.current;
    if (!stage || !terrain || !(el instanceof HTMLElement) || !el.matches(':focus-visible')) return;
    const building = el.closest<HTMLElement>('[data-building]');
    if (!building) return;
    // Tâm toà nhà tính theo hệ toạ độ của thế giới (bù co giãn sân khấu bằng tỉ lệ khung hình thật / bề rộng bố cục).
    const w = terrain.getBoundingClientRect();
    const b = building.getBoundingClientRect();
    const k = w.width / terrain.offsetWidth || 1;
    const centre = (b.left + b.width / 2 - w.left) / k;
    moveTo(centre * 100 / terrain.offsetWidth);
    updateScene(); // trả camera về nhân vật ngay (focus của trình duyệt vừa tự cuộn khung nhìn)
  }

  return (
    <section className={stage ? 'mt-promenade mt-promenade--stage' : 'mt-promenade'} data-testid="harbor-promenade" aria-label={t(FOOSHA.nameKey)}>
      <div className="mt-promenade__viewport" ref={viewport}>
        <div
          className={stage ? 'mt-promenade__world mt-promenade__world--street' : 'mt-promenade__world'}
          ref={world}
          style={stage ? undefined : { backgroundImage: `url("${FOOSHA.background}")` }}
          onClick={moveToPointer}
          onFocus={stage ? walkToFocusedBuilding : undefined}
        >
          {stage ? streetWorld : (
            <>
              <div className="mt-promenade__deck" aria-hidden="true" />
              {destinations.map(({ id, route, icon }, index) => (
                <a
                  key={id}
                  className="mt-promenade__stop"
                  href={formatRoute(route)}
                  tabIndex={-1}
                  style={{ left: `${15 + 24 * index}%` }}
                >
                  <Icon name={icon} size={18} />
                  {t(`hub.shortcut.${id}`)}
                </a>
              ))}
            </>
          )}
          <SpriteActor
            character={character}
            action={action}
            actorRef={actor}
            onActionEnd={(id) => setAction((current) => (current === id ? null : current))}
            style={{ left: `${startAt}%` }}
          />
        </div>
      </div>
      {stage ? after : null}
      <div
        className="mt-promenade__hud"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          moveTo(target.current + (event.key === 'ArrowLeft' ? -12 : 12) * stepScale);
        }}
      >
        <div className={stage ? 'mt-promenade__location visually-hidden' : 'mt-promenade__location'}>
          <strong>{t(FOOSHA.nameKey)}</strong>
          <span>{t(FOOSHA.regionKey)}</span>
        </div>
        <div className="mt-promenade__controls" role="group" aria-label={stage ? t('hub.stage.character.move', { name: character.name }) : t('hub.harbor.move')}>
          {[
            { key: 'left', label: t('hub.harbor.left'), icon: 'back' as const, delta: -20 },
            { key: 'right', label: t('hub.harbor.right'), icon: 'forward' as const, delta: 20 },
          ].map(({ key, label, icon, delta }) => (
            <WalkCell key={key} stage={stage} caption={noRun ? noAnimText : label}>
              <button
                type="button"
                className="mt-promenade__direction"
                aria-label={label}
                title={stage || noRun ? (noRun ? noAnimText : label) : undefined}
                disabled={noRun}
                onClick={() => moveTo(target.current + delta * stepScale)}
              >
                <Icon name={icon} size={stage ? 28 : 22} />
              </button>
            </WalkCell>
          ))}
        </div>
        <div className="mt-promenade__controls mt-promenade__practice" role="group" aria-label={stage ? t('hub.stage.character.practice', { name: character.name }) : t('hub.harbor.practice')}>
          {PRACTICE_ACTIONS.map(({ id, icon }) => (
            <WalkCell key={id} stage={stage} caption={actions ? t(`hub.harbor.${id}`) : noAnimText}>
              <button
                type="button"
                className="mt-promenade__direction mt-promenade__action-button"
                aria-disabled={action !== null}
                title={stage || !actions ? (actions ? t(`hub.harbor.${id}`) : noAnimText) : undefined}
                disabled={!actions}
                onClick={() => playAction(id)}
              >
                <Icon name={icon} size={stage ? 28 : 18} />
                {stage ? <span className="visually-hidden">{t(`hub.harbor.${id}`)}</span> : t(`hub.harbor.${id}`)}
              </button>
            </WalkCell>
          ))}
        </div>
      </div>
    </section>
  );
}
