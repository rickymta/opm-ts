/**
 * Chân dung địch khu 2 — sinh vật rạn san hô (tím / hồng / cam lửa). SVG nguyên bản, hình học phẳng.
 */
import type { EnemyPortraits, PortraitArt } from './types';
import { Glow, INK, REEF, S, S2, Shadow, Tube } from './kit';

const pt = (a: number, l: number, x: number, y: number): [number, number] => [x + Math.sin(a) * l, y - Math.cos(a) * l];

/** Sứa Lửa: chuông vòm + xúc tu rủ. */
const dayLeo: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const tents = [[22, -6], [41, 5], [60, -5], [79, 6], [98, -6]] as const;
  return (
    <g>
      {tents.map(([x, k], i) => (
        <g key={i}>
          <Tube d={`M${x} 56 C${x + k} 70 ${x - k} 84 ${x + k * 0.6} 98 S${x} 110 ${x + k * 0.5} 112`} w={8} c={i % 2 ? REEF.flame : REEF.pink} />
          <circle cx={x + k * 0.5} cy={110} r={4.5} fill={REEF.flameHl} stroke={INK} strokeWidth={2} />
        </g>
      ))}
      <path d="M10 64 C8 28 32 12 60 12 C88 12 112 28 110 64 Q102 70 94 64 Q86 70 77 64 Q68 70 60 64 Q52 70 43 64 Q34 70 26 64 Q18 70 10 64 Z" fill={REEF.flame} {...S} />
      <path d="M22 50 C24 32 38 22 54 21 C40 28 34 38 33 52 Z" fill={REEF.flameHl} />
      {hi && <path d="M60 16 L60 60 M36 24 Q40 44 38 60 M84 24 Q80 44 82 60" fill="none" stroke={REEF.shellDk} strokeWidth={2} opacity={0.5} />}
      <circle cx={44} cy={46} r={5.5} fill={REEF.venom} stroke={INK} strokeWidth={2} />
      <circle cx={76} cy={46} r={5.5} fill={REEF.venom} stroke={INK} strokeWidth={2} />
      <circle cx={45} cy={47} r={2.4} fill={INK} />
      <circle cx={77} cy={47} r={2.4} fill={INK} />
    </g>
  );
};

/** Hải Quỳ Mẹ: trụ lùn + vành xúc tu xoè. */
const bauBaoTu: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const angs = [-78, -58, -39, -20, 0, 20, 39, 58, 78];
  return (
    <g>
      <Shadow cy={113} rx={34} />
      {angs.map((a, i) => {
        const r = (a * Math.PI) / 180;
        const [x, y] = pt(r, 50 - Math.abs(a) * 0.12, 60, 88);
        const [cx, cy] = pt(r * 0.55, 30, 60, 88);
        return (
          <g key={i}>
            <Tube d={`M60 90 Q${cx} ${cy} ${x} ${y}`} w={9} c={i % 2 ? REEF.pink : REEF.coralHl} />
            <circle cx={x} cy={y} r={6} fill={REEF.flameHl} stroke={INK} strokeWidth={2.2} />
          </g>
        );
      })}
      <path d="M34 112 Q30 98 38 84 L82 84 Q90 98 86 112 Z" fill={REEF.pinkDk} {...S} />
      <ellipse cx={60} cy={85} rx={22} ry={7} fill={REEF.pink} {...S} />
      <ellipse cx={60} cy={85} rx={11} ry={3.8} fill={INK} />
      {hi && <path d="M44 94 Q42 102 44 110 M76 94 Q78 102 76 110" fill="none" stroke={REEF.pink} strokeWidth={2.2} opacity={0.7} />}
      {hi && [[22, 44, 3.5], [96, 30, 3], [66, 14, 4]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={REEF.flameHl} stroke={INK} strokeWidth={1.6} opacity={0.9} />)}
    </g>
  );
};

/** Cá Chuồn Gai: nhìn nghiêng lao chéo, vây ngực như cánh. */
const ongTho: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g transform="translate(60 62) rotate(-20) scale(1.0) translate(-60 -62)">
      <path d="M38 62 L8 40 L18 62 L8 84 Z" fill={REEF.coralHl} {...S} />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${56 + i * 6} 49 L${60 + i * 6} 36 L${64 + i * 6} 50 Z`} fill={REEF.pinkDk} {...S2} />)}
      <path d="M112 62 L84 44 Q54 36 34 54 L26 62 L34 70 Q54 88 84 82 Z" fill={REEF.coral} {...S} />
      <path d="M112 62 L84 68 Q54 74 32 68 L34 70 Q54 84 84 78 Z" fill={REEF.sand} />
      <path d="M112 62 L84 44 Q54 36 34 54 L26 62 L34 70 Q54 88 84 82 Z" fill="none" {...S} />
      <path d="M84 50 L66 14 L40 14 L54 52 Z" fill={REEF.coralHl} {...S} />
      <path d="M84 74 L66 110 L40 110 L54 72 Z" fill={REEF.coralHl} {...S} />
      {hi && <path d="M76 50 L62 16 M66 52 L50 16 M76 74 L62 108 M66 72 L50 108" fill="none" stroke={REEF.coralDk} strokeWidth={1.4} />}
      <circle cx={92} cy={56} r={4} fill={REEF.venom} stroke={INK} strokeWidth={1.8} />
      <circle cx={93} cy={56} r={1.8} fill={INK} />
    </g>
  );
};

/** Tường San Hô: khối chữ nhật rộng, đỉnh răng cưa. */
const tuongRe: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const rows: [number, number[], string[]][] = [
    [40, [8, 38, 70, 112], [REEF.coral, REEF.coralDk, REEF.coral]],
    [64, [8, 26, 58, 90, 112], [REEF.coralDk, REEF.coral, REEF.coralHl, REEF.coral]],
    [88, [8, 40, 76, 112], [REEF.coral, REEF.coralDk, REEF.coral]],
  ];
  return (
    <g>
      <Shadow cy={113} rx={50} />
      {[[12, 36], [30, 28], [50, 34], [68, 27], [88, 33], [104, 37]].map(([x, y], i) => (
        <path key={i} d={`M${x - 10} 44 L${x - 5} ${y - 4} L${x + 1} ${y - 8} L${x + 6} ${y - 3} L${x + 11} 44 Z`} fill={i % 2 ? REEF.coralHl : REEF.pink} {...S} />
      ))}
      {rows.map(([y, xs, cs], r) =>
        cs.map((c, i) => <rect key={`${r}${i}`} x={xs[i]} y={y} width={xs[i + 1] - xs[i]} height={24} rx={5} fill={c} {...S} />),
      )}
      <rect x={8} y={40} width={104} height={72} rx={5} fill="none" {...S} />
      <ellipse cx={38} cy={66} rx={10} ry={8} fill={INK} />
      <ellipse cx={82} cy={66} rx={10} ry={8} fill={INK} />
      <circle cx={38} cy={66} r={3.6} fill={REEF.venom} />
      <circle cx={82} cy={66} r={3.6} fill={REEF.venom} />
      {hi && <path d="M14 48 L30 48 M44 72 L62 72 M18 96 L34 96" stroke={REEF.coralHl} strokeWidth={2.2} strokeLinecap="round" opacity={0.8} />}
      {hi && [[20, 76], [100, 96]].map(([x, y], i) => <path key={i} d={`M${x} ${y - 8} L${x + 2.5} ${y - 2.5} L${x + 8} ${y - 2} L${x + 3.5} ${y + 2} L${x + 5} ${y + 8} L${x} ${y + 4.5} L${x - 5} ${y + 8} L${x - 3.5} ${y + 2} L${x - 8} ${y - 2} L${x - 2.5} ${y - 2.5} Z`} fill={REEF.flame} {...S2} />)}
      {hi && [[58, 100], [64, 46], [96, 52]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} fill={REEF.sand} stroke={INK} strokeWidth={1.5} />)}
    </g>
  );
};

/** Cua Con: nhỏ, mai bầu dục dẹt, hai càng chữ V. */
const mamNon: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <Shadow cy={104} rx={26} />
      {[-1, 1].map((s) =>
        [78, 88, 98].map((y, i) => <Tube key={`${s}${i}`} d={`M${60 + s * 14} ${y - 4} L${60 + s * (28 + i * 2)} ${y + 2 - i * 3} L${60 + s * (32 + i * 3)} ${y + 10}`} w={3.5} c={REEF.shellDk} />),
      )}
      <Tube d="M46 78 Q34 74 32 58" w={5} c={REEF.shellDk} />
      <Tube d="M74 78 Q86 74 90 66" w={5} c={REEF.shellDk} />
      <path d="M32 58 C20 56 18 38 28 32 C30 42 38 44 40 40 C44 48 40 58 32 58 Z" fill={REEF.flame} {...S} />
      <path d="M90 66 C82 66 80 52 86 48 C88 54 94 55 95 52 C99 58 96 66 90 66 Z" fill={REEF.flame} {...S} />
      <Tube d="M54 74 L52 60" w={2.5} c={REEF.shellDk} />
      <Tube d="M66 74 L68 60" w={2.5} c={REEF.shellDk} />
      <circle cx={52} cy={58} r={4.4} fill={REEF.sand} stroke={INK} strokeWidth={2} />
      <circle cx={68} cy={58} r={4.4} fill={REEF.sand} stroke={INK} strokeWidth={2} />
      <circle cx={52} cy={58} r={1.8} fill={INK} />
      <circle cx={68} cy={58} r={1.8} fill={INK} />
      <ellipse cx={60} cy={86} rx={26} ry={14} fill={REEF.shell} {...S} />
      <path d="M40 80 Q48 72 60 72 Q52 76 46 84 Z" fill={REEF.flameHl} opacity={0.85} />
      {hi && [[54, 88], [66, 84], [60, 94]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.2} fill={REEF.shellDk} />)}
    </g>
  );
};

/** BOSS Mẫu Hậu San Hô: thân phân nhánh như gạc + mặt nạ + vương miện rạn. */
const timRe: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const br: [string, string][] = [
    ['M52 80 C34 78 20 70 10 56', 'M24 70 L14 74'],
    ['M52 70 C34 62 24 50 18 32', 'M28 52 L12 44'],
    ['M54 60 C42 44 36 28 34 8', 'M40 34 L26 22'],
  ];
  const mir = (d: string) => d.replace(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g, (_, x, y) => `${120 - Number(x)} ${y}`);
  return (
    <g>
      <Shadow cy={114} rx={42} />
      <Glow cx={60} cy={88} r={30} c={REEF.pink} o={0.35} />
      {br.flatMap(([d, k]) => [d, mir(d), ...(hi ? [k, mir(k)] : [])]).map((d, i) => <Tube key={i} d={d} w={i % (hi ? 4 : 2) < 2 ? 11 : 5} c={REEF.coral} />)}
      {br.flatMap(([d]) => [d, mir(d)]).map((d, i) => {
        const m = d.match(/(\d+) (\d+)$/);
        return m ? <circle key={i} cx={Number(m[1])} cy={Number(m[2])} r={4.6} fill={REEF.coralHl} stroke={INK} strokeWidth={2} /> : null;
      })}
      <path d="M36 114 Q44 92 46 70 L74 70 Q76 92 84 114 Z" fill={REEF.coralDk} {...S} />
      <path d="M60 36 L44 46 L40 66 L48 84 L72 84 L80 66 L76 46 Z" fill={REEF.coral} {...S} />
      <path d="M46 50 L56 44 L48 66 L44 62 Z" fill={REEF.coralHl} />
      <path d="M44 62 L56 66 L54 72 L43 68 Z M76 62 L64 66 L66 72 L77 68 Z" fill={INK} />
      <path d="M47 63 L55 66 M73 63 L65 66" stroke={REEF.venom} strokeWidth={2.6} strokeLinecap="round" />
      <path d="M54 76 L60 80 L66 76" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      <path d="M40 40 L44 18 L52 32 L60 12 L68 32 L76 18 L80 40 Q60 46 40 40 Z" fill={REEF.flameHl} {...S} />
      {hi && <path d="M44 38 Q60 43 76 38" fill="none" stroke={REEF.flame} strokeWidth={2.4} strokeLinecap="round" />}
      <circle cx={60} cy={36} r={3.2} fill="#fff" stroke={INK} strokeWidth={1.6} />
      <circle cx={60} cy={98} r={8} fill="#fff4f8" {...S} />
      <circle cx={57.5} cy={95.5} r={2.4} fill="#fff" />
    </g>
  );
};

export const reefPortraits: Pick<EnemyPortraits, 'day_leo' | 'bau_bao_tu' | 'ong_tho' | 'tuong_re' | 'mam_non' | 'tim_re'> = {
  day_leo: dayLeo,
  bau_bao_tu: bauBaoTu,
  ong_tho: ongTho,
  tuong_re: tuongRe,
  mam_non: mamNon,
  tim_re: timRe,
};
