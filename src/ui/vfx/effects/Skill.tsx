import type { ReactElement } from 'react';
import { centerOf, pathSlots, travelBetween } from '../measure';
import type { Box, SkillGeometry } from '../measure';
import type { EffectPlan, Flavour } from '../plan';
import { HeadGlyph, HexOutline } from './glyphs';
import { boxVars, ms, px, vars } from './util';

type SkillPlan = Extract<EffectPlan, { type: 'skill' }>;

interface DecoSpec {
  /** Số hạt toả ra quanh ô. */
  n: number;
  ring?: 'ring' | 'wide' | 'shock' | 'none';
  extra?: 'hex' | 'drop';
}

const DECO: Record<Flavour, DecoSpec> = {
  strike: { n: 6, ring: 'ring' },
  beam: { n: 0, ring: 'ring' },
  spin: { n: 4, ring: 'ring' },
  drill: { n: 8, ring: 'ring' },
  wave: { n: 0, ring: 'wide' },
  mist: { n: 5, ring: 'none' },
  heal: { n: 6, ring: 'none' },
  shield: { n: 0, ring: 'none', extra: 'hex' },
  sweep: { n: 4, ring: 'wide' },
  spore: { n: 9, ring: 'none' },
  pulse: { n: 5, ring: 'ring' },
  slam: { n: 0, ring: 'shock', extra: 'drop' },
};

type Mover = 'head' | 'tracer' | 'band' | 'none';

function moverFor(f: Flavour, shape: SkillPlan['shape']): Mover {
  if (shape === 'single') {
    if (f === 'beam') return 'tracer';
    return f === 'mist' || f === 'slam' ? 'none' : 'head';
  }
  if (shape === 'column' || shape === 'row') {
    if (f === 'spin' || f === 'drill') return 'head';
    if (f === 'strike' || f === 'beam' || f === 'wave' || f === 'sweep' || f === 'pulse') return 'band';
  }
  return 'none';
}

function cellSize(b: Box): number {
  return Math.min(b.w, b.h);
}

export function SkillEffect(props: {
  plan: SkillPlan;
  geo: SkillGeometry;
  support: boolean;
  dur: number;
  reduced: boolean;
}): ReactElement {
  const { plan, geo, support, reduced } = props;
  const dur = Math.max(160, props.dur * (plan.small ? 0.75 : 1));
  const cls = [
    'vfx-skill',
    `vfx-f--${plan.flavour}`,
    support ? 'vfx-tone--sup' : 'vfx-tone--atk',
    `vfx-shape--${plan.shape}`,
    plan.small ? 'vfx-small' : '',
  ]
    .filter(Boolean)
    .join(' ');
  // Ô được tô: đúng `slots`; nếu rỗng thì dùng đường đi để vẫn thấy vùng.
  const cells = geo.affected.length > 0 ? geo.affected : geo.path.map((box, i) => ({ slot: i, box }));

  if (reduced) {
    return (
      <div className={`${cls} vfx-skill--reduced`} style={vars({ '--vfx-dur': ms(150) })}>
        {cells.map((c) => (
          <i key={c.slot} className="vfx-rflash" style={boxVars(c.box)} />
        ))}
        {plan.shape === 'self' && geo.actor ? <i className="vfx-rflash" style={boxVars(geo.actor)} /> : null}
      </div>
    );
  }

  const order = pathSlots(plan.shape, plan.targetSlot, plan.slots);
  const lineLen = Math.max(order.length - 1, 1);
  /** Thời điểm hiệu ứng "chạm" ô theo hình dạng. */
  const arrive = (slot: number): number => {
    switch (plan.shape) {
      case 'single':
        return dur * 0.5;
      case 'self':
        return dur * 0.35;
      case 'all':
        return dur * 0.3;
      default: {
        const i = Math.max(order.indexOf(slot), 0);
        return dur * (0.12 + 0.42 * (i / lineLen));
      }
    }
  };

  const mover = moverFor(plan.flavour, plan.shape);
  const from = geo.from;
  const to = geo.to;
  const tr = from && to ? travelBetween(from, to) : null;
  const firstBox = geo.path[0] ?? cells[0]?.box ?? null;
  const headSize = plan.shape === 'single' ? (plan.small ? 24 : 34) : Math.max(28, (firstBox ? cellSize(firstBox) : 40) * 0.85);

  return (
    <div className={cls} style={vars({ '--vfx-dur': ms(dur) })}>
      {/* Khung bracket + nháy ô: đúng các ô bị ảnh hưởng */}
      {cells.map((c) => (
        <span key={c.slot} className="vfx-cell" style={boxVars(c.box, { '--d': ms(arrive(c.slot) * 0.8) })}>
          <i className="vfx-cell__flash" style={vars({ '--d': ms(arrive(c.slot) * 0.6) })} />
          <i className="vfx-cell__bracket" />
        </span>
      ))}

      {/* Mover */}
      {mover === 'head' && from && to && tr ? (
        <span
          className="vfx-head"
          style={vars({
            '--x0': px(from.x),
            '--y0': px(from.y),
            '--dx': px(tr.dx),
            '--dy': px(tr.dy),
            '--rot': `${tr.rotDeg}deg`,
            '--sz': px(headSize),
          })}
        >
          <span className="vfx-head__body">
            <HeadGlyph flavour={plan.flavour} />
          </span>
        </span>
      ) : null}
      {mover === 'tracer' && from && to && tr ? (
        <span
          className="vfx-tracer"
          style={vars({ '--x0': px(from.x), '--y0': px(from.y), '--len': px(tr.len), '--rot': `${tr.rotDeg}deg` })}
        />
      ) : null}
      {mover === 'band' && firstBox && tr ? (
        <span
          className="vfx-band"
          style={boxVars(firstBox, { '--dx': px(tr.dx), '--dy': px(tr.dy), '--grad': `${tr.gradDeg}deg` })}
        />
      ) : null}

      {/* Xung lan cả lưới (all) / vòng thu lại quanh người dùng (self) */}
      {plan.shape === 'all' && geo.region ? <span className="vfx-pulse" style={boxVars(geo.region)} /> : null}
      {plan.shape === 'self' && geo.actor ? <span className="vfx-selfring" style={boxVars(geo.actor)} /> : null}

      {/* Trang trí theo flavour tại từng ô (hoặc tại người dùng với self) */}
      {plan.shape === 'self' && geo.actor ? (
        <Deco flavour={plan.flavour} box={geo.actor} delay={arrive(0)} small={plan.small} />
      ) : (
        cells.map((c) => <Deco key={c.slot} flavour={plan.flavour} box={c.box} delay={arrive(c.slot)} small={plan.small} />)
      )}
    </div>
  );
}

function Deco(props: { flavour: Flavour; box: Box; delay: number; small: boolean }): ReactElement {
  const { flavour, box, small } = props;
  const spec = DECO[flavour];
  const c = centerOf(box);
  const r = Math.max(14, cellSize(box) * 0.38);
  const n = small ? Math.ceil(spec.n / 2) : spec.n;
  const parts: ReactElement[] = [];
  for (let i = 0; i < n; i += 1) {
    const jitter = ((i * 37) % 11) / 11;
    parts.push(
      <i
        key={i}
        style={vars({
          '--a': `${(360 / n) * i + (flavour === 'heal' || flavour === 'spore' || flavour === 'mist' ? 0 : 20)}deg`,
          '--r': px(r * (0.7 + jitter * 0.6)),
          '--ox': px((jitter - 0.5) * r * 1.3),
          '--pd': ms(i * 28),
        })}
      />,
    );
  }
  return (
    <span className="vfx-deco" style={vars({ '--cx': px(c.x), '--cy': px(c.y), '--d': ms(props.delay), '--cs': px(cellSize(box)) })}>
      {spec.ring && spec.ring !== 'none' ? <b className={`vfx-ring vfx-ring--${spec.ring}`} /> : null}
      {spec.extra === 'drop' ? <b className="vfx-slam" /> : null}
      {spec.extra === 'hex' ? <HexOutline className="vfx-hexplate" /> : null}
      {parts}
    </span>
  );
}
