/**
 * Logic dùng chung của Thao trường Hải quân (màn cũ `DrillScreen` và cảnh `DrillScene`):
 * trạng thái, rAF chạy, timer đòn, bàn phím, camera, ảnh đã tải. Chỉ có MỘT bản ở đây;
 * hai nơi hiển thị chỉ gắn ref/handler vào DOM của mình.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, RefObject } from 'react';
import {
  BUTTON_STEP, KEY_STEP, START, actionTimeout, cameraScroll, clampPosition, drillState, facingFor, stepToward,
} from './logic';
import type { DrillAction, DrillState, Facing } from './logic';

export type SheetId = 'run' | 'attack' | 'skill' | 'fx';
export const ACTIONS = [
  { id: 'attack', icon: 'attack' },
  { id: 'skill', icon: 'energy' },
] as const;

function prefersReduced(node: Element | null): boolean {
  return node?.closest('[data-motion="reduced"]') != null || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface DrillController {
  viewport: RefObject<HTMLDivElement | null>;
  world: RefObject<HTMLDivElement | null>;
  actor: RefObject<HTMLDivElement | null>;
  facing: Facing;
  running: boolean;
  action: DrillAction | null;
  state: DrillState;
  lava: boolean;
  contrast: boolean;
  ready: ReadonlySet<SheetId>;
  toggleLava: () => void;
  toggleContrast: () => void;
  markReady: (id: SheetId, ok: boolean) => void;
  finishAction: (id: DrillAction) => void;
  playAction: (id: DrillAction) => void;
  stepLeft: () => void;
  stepRight: () => void;
  moveToPointer: (event: MouseEvent<HTMLDivElement>) => void;
}

export function useDrillController(): DrillController {
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const actor = useRef<HTMLDivElement>(null);
  const position = useRef(START);
  const target = useRef(START);
  const frame = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const [facing, setFacing] = useState<Facing>('right');
  const [running, setRunning] = useState(false);
  const [action, setAction] = useState<DrillAction | null>(null);
  const [lava, setLava] = useState(true);
  const [contrast, setContrast] = useState(false);
  // Ảnh nào đã tải được; idle là nền dự phòng nên chỉ ẩn khi ảnh của trạng thái hiện tại đã sẵn sàng.
  const [ready, setReady] = useState<ReadonlySet<SheetId>>(new Set());
  const state = drillState(running, action);

  function updateScene(): void {
    const scroller = viewport.current;
    const terrain = world.current;
    if (!scroller || !terrain || !actor.current) return;
    actor.current.style.left = `${position.current}%`;
    scroller.scrollLeft = cameraScroll(terrain.offsetWidth, scroller.clientWidth, position.current);
  }

  function stopFrame(): void {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }

  function stopTimer(): void {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  function markReady(id: SheetId, ok: boolean): void {
    setReady((current) => {
      if (current.has(id) === ok) return current;
      const next = new Set(current);
      if (ok) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  // Đặt camera trước khi vẽ khung đầu để khỏi nháy; ảnh đã nằm sẵn trong cache cũng được tính là sẵn sàng.
  useLayoutEffect(() => {
    updateScene();
    actor.current?.querySelectorAll<HTMLImageElement>('img[data-sheet]').forEach((img) => {
      if (img.complete && img.naturalWidth > 0) markReady(img.dataset.sheet as SheetId, true);
    });
  }, []);

  useEffect(() => {
    const scroller = viewport.current;
    const resize = new ResizeObserver(updateScene);
    if (scroller) resize.observe(scroller);
    return () => {
      resize.disconnect();
      stopFrame();
      stopTimer();
    };
  }, []);

  function moveTo(next: number): void {
    // Lệnh di chuyển mới huỷ đòn đang phát.
    stopTimer();
    setAction(null);
    target.current = clampPosition(next);
    const from = position.current;
    setFacing((current) => facingFor(from, target.current, current));
    if (prefersReduced(actor.current)) {
      stopFrame();
      position.current = target.current;
      setRunning(false);
      updateScene();
      return;
    }
    if (frame.current !== null || target.current === position.current) return;

    setRunning(true);
    let lastTime: number | null = null;
    function tick(time: number): void {
      const elapsed = lastTime === null ? 0 : time - lastTime;
      lastTime = time;
      // Giảm chuyển động bật giữa lúc chạy: nhảy thẳng tới đích.
      if (prefersReduced(actor.current)) position.current = target.current;
      position.current = stepToward(position.current, target.current, elapsed);
      updateScene();
      if (position.current === target.current) {
        frame.current = null;
        setRunning(false);
        return;
      }
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }

  function finishAction(id: DrillAction): void {
    stopTimer();
    setAction((current) => (current === id ? null : current));
  }

  function playAction(id: DrillAction): void {
    if (action !== null) return;
    // Bắt đầu đòn thì dừng chạy.
    stopFrame();
    target.current = position.current;
    setRunning(false);
    setAction(id);
    stopTimer();
    timer.current = window.setTimeout(() => finishAction(id), actionTimeout(id, prefersReduced(actor.current)));
  }

  // Phím mũi tên điều khiển cả khi tiêu điểm đang ở nút; bỏ qua ô nhập liệu.
  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.defaultPrevented) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="slider"]')) return;
    event.preventDefault();
    moveTo(target.current + (event.key === 'ArrowLeft' ? -KEY_STEP : KEY_STEP));
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent): void => keyHandler.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  function moveToPointer(event: MouseEvent<HTMLDivElement>): void {
    const bounds = world.current?.getBoundingClientRect();
    if (bounds?.width) moveTo(((event.clientX - bounds.left) * 100) / bounds.width);
  }

  return {
    viewport, world, actor, facing, running, action, state, lava, contrast, ready,
    toggleLava: () => setLava((v) => !v),
    toggleContrast: () => setContrast((v) => !v),
    markReady, finishAction, playAction,
    stepLeft: () => moveTo(target.current - BUTTON_STEP),
    stepRight: () => moveTo(target.current + BUTTON_STEP),
    moveToPointer,
  };
}
