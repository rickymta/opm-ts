import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';
import type { Side } from '../../contracts/battle';
import type { PlaybackStep } from '../../state/types';
import { BannerEffect } from './effects/Banner';
import { FloatEffect, FxEffect, LabelEffect, SummonEffect, TagEffect } from './effects/Pop';
import { SkillEffect } from './effects/Skill';
import { centerOf, cellSelector, relBox, skillGeometry, unionBoxes, visualScale } from './measure';
import type { Box, Point, SkillGeometry } from './measure';
import { planStep } from './plan';
import type { EffectPlan } from './plan';
import './vfx.css';

/** Phần tử đã đo, sẵn sàng vẽ. */
interface Item {
  key: string;
  plan: EffectPlan;
  /** Hộp của đơn vị / ô liên quan (nếu có). */
  box: Box | null;
  geo: SkillGeometry | null;
  support: boolean;
  at: Point | null;
  /** Còn sống khi có bước mới tới (số nổi, nhãn, banner…); false = bị dọn ngay (đường bay kỹ năng). */
  persist: boolean;
  /** Mốc hết hạn (performance.now). */
  until: number;
}

const MAX_LIVE = 24;
const POP_MS = 900;
/** Banner nhỏ luôn hiện đủ lâu để đọc, kể cả khi bước có duration 0. */
const smallBannerMs = (d: number): number => Math.min(Math.max(d, 600), 800);

function readReduced(prop: boolean): boolean {
  if (prop) return true;
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.motion === 'reduced';
}

interface Measurer {
  cell(side: Side, slot: number): Box | null;
  unit(uid: string): Box | null;
  side(side: Side): Box | null;
  actorSide(uid: string): Side | null;
  size: Box;
}

function makeMeasurer(board: HTMLElement): Measurer {
  const r = board.getBoundingClientRect();
  // Bàn có thể nằm dưới một transform (sân khấu co giãn): rect đo là px thị giác, còn hiệu ứng được
  // định vị bằng px cục bộ trong bàn → chia cho hệ số co giãn (=1 khi không có transform).
  const k = visualScale(r.width, board.offsetWidth);
  // Gốc = mép trong (padding box) của board vì lớp VFX absolute inset:0.
  const origin = { left: r.left + board.clientLeft * k, top: r.top + board.clientTop * k, width: r.width, height: r.height };
  const box = (el: Element | null): Box | null => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return b.width === 0 && b.height === 0 ? null : relBox(b, origin, k);
  };
  return {
    cell: (side, slot) => box(board.querySelector(cellSelector(side, slot))),
    unit: (uid) => box(board.querySelector(`[data-uid="${uid}"]`)),
    side: (side) => {
      const boxes: Box[] = [];
      board.querySelectorAll(`[data-cell^="${side}-"]`).forEach((el) => {
        const b = box(el);
        if (b) boxes.push(b);
      });
      return unionBoxes(boxes);
    },
    actorSide: (uid) => {
      const cell = board.querySelector(`[data-uid="${uid}"]`)?.closest('[data-cell]');
      const v = cell?.getAttribute('data-cell') ?? '';
      return v.startsWith('ally-') ? 'ally' : v.startsWith('enemy-') ? 'enemy' : null;
    },
    size: { x: 0, y: 0, w: r.width / k, h: r.height / k },
  };
}

function resolvePlans(step: PlaybackStep, board: HTMLElement, now: number): Item[] {
  const m = makeMeasurer(board);
  const items: Item[] = [];
  const popLife = Math.min(Math.max(step.duration, 600), POP_MS);
  planStep(step).forEach((plan, i) => {
    const key = `${step.id}-${i}`;
    const base = { key, plan, box: null, geo: null, support: false, at: null, persist: true, until: now + POP_MS + 60 };
    switch (plan.type) {
      case 'skill': {
        const geo = skillGeometry(plan, m);
        const actorSide = m.actorSide(plan.actorUid);
        const support = plan.shape === 'self' || actorSide === plan.targetSide;
        if (!geo.region && !geo.actor) return;
        items.push({ ...base, geo, support, persist: false, until: now + step.duration + 120 });
        return;
      }
      case 'float':
      case 'label':
      case 'tag': {
        const box = m.unit(plan.uid);
        if (box) items.push({ ...base, box, until: now + popLife + 80 });
        return;
      }
      case 'fx': {
        const box = m.unit(plan.uid);
        if (box) items.push({ ...base, box });
        return;
      }
      case 'summon': {
        const box = m.cell(plan.side, plan.slot);
        if (box) items.push({ ...base, box });
        return;
      }
      case 'banner': {
        const sideBox = plan.side ? m.side(plan.side) : null;
        const at = centerOf(sideBox ?? m.size);
        const dur = plan.size === 'small' ? smallBannerMs(step.duration) : step.duration;
        items.push({ ...base, at, box: null, until: now + dur + 100, key: `${key}-b` });
      }
    }
  });
  return items;
}

function popDur(step: PlaybackStep | null, fallback: number): number {
  return Math.min(Math.max(step?.duration ?? fallback, 600), POP_MS);
}

export function VfxLayer(props: {
  step: PlaybackStep | null;
  boardRef: RefObject<HTMLElement | null>;
  speed: 'normal' | 'fast';
  reducedMotion: boolean;
}): ReactElement | null {
  const { step, boardRef, speed } = props;
  const reduced = readReduced(props.reducedMotion);
  const [items, setItems] = useState<Item[]>([]);
  const [durById, setDurById] = useState<Record<number, number>>({});
  const seen = useRef<number | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (!step || seen.current === step.id) return;
    const board = boardRef.current;
    if (!board) return;
    seen.current = step.id;
    const now = performance.now();
    const fresh = resolvePlans(step, board, now);
    const hasBanner = fresh.some((i) => i.plan.type === 'banner');
    setDurById((d) => ({ ...d, [step.id]: step.duration }));
    setItems((prev) => {
      // Bước mới: dọn đường bay kỹ năng cũ + banner cũ (nếu có banner mới); giữ số nổi tới hết hạn.
      const kept = prev.filter((i) => i.until > now && i.persist && !(hasBanner && i.plan.type === 'banner'));
      return [...kept, ...fresh].slice(-MAX_LIVE);
    });
  }, [step, boardRef]);

  // Dọn phần tử hết hạn bằng một timer duy nhất.
  useLayoutEffect(() => {
    if (items.length === 0) return;
    window.clearTimeout(timer.current);
    const next = Math.min(...items.map((i) => i.until));
    timer.current = window.setTimeout(
      () => setItems((prev) => prev.filter((i) => i.until > performance.now())),
      Math.max(30, next - performance.now() + 20),
    );
  }, [items]);

  if (items.length === 0) return null;
  const dur = (key: string): number => durById[Number.parseInt(key, 10)] ?? popDur(step, 700);

  return (
    <div className="vfx-layer" aria-hidden="true" data-speed={speed} data-reduced={reduced ? 'true' : 'false'}>
      {items.map((it) => {
        const p = it.plan;
        const d = dur(it.key);
        switch (p.type) {
          case 'skill':
            return it.geo ? <SkillEffect key={it.key} plan={p} geo={it.geo} support={it.support} dur={d} reduced={reduced} /> : null;
          case 'float':
            return it.box ? <FloatEffect key={it.key} plan={p} box={it.box} dur={popDur(null, d)} reduced={reduced} /> : null;
          case 'label':
            return it.box ? <LabelEffect key={it.key} plan={p} box={it.box} dur={popDur(null, d)} reduced={reduced} /> : null;
          case 'tag':
            return it.box ? <TagEffect key={it.key} plan={p} box={it.box} dur={popDur(null, d)} reduced={reduced} /> : null;
          case 'fx':
            return it.box ? <FxEffect key={it.key} plan={p} box={it.box} dur={d} reduced={reduced} /> : null;
          case 'summon':
            return it.box ? <SummonEffect key={it.key} box={it.box} dur={d} reduced={reduced} /> : null;
          case 'banner':
            return it.at ? (
              <BannerEffect key={it.key} plan={p} at={it.at} dur={p.size === 'small' ? smallBannerMs(d) : d} reduced={reduced} />
            ) : null;
        }
      })}
    </div>
  );
}
