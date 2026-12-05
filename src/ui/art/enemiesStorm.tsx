/**
 * Khu 3 — hạm đội Sấm: 5 địch (mận sẫm / đồng / chớp vàng) + Đèn Hiệu (vật phe ta).
 */
import { useId } from 'react';
import type { ReactElement } from 'react';
import { Bolt, CREW, Eyes, Glow, INK, MAT, Rivet, S, S2, Shadow, SKIN, STORM, Tube } from './kit';
import type { EnemyPortraits, PortraitArt } from './types';

const RAIN = '#8a8f9c';
const CLOUD_HI = '#86729a';

/** Pháo Thủ Loạt: khẩu pháo mạn tàu + pháo thủ cầm que mồi. */
const tuPhong: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <Shadow cy={116} rx={46} />
      {/* pháo thủ phía sau */}
      <path d="M62,76 Q66,56 88,54 Q112,56 116,78 L116,100 L62,100Z" fill={STORM.plum} {...S} />
      <circle cx={88} cy={38} r={13} fill={SKIN.b} {...S} />
      <path d="M74,36 Q76,22 90,22 Q104,24 102,36 Q88,32 74,36Z" fill={STORM.plumDk} {...S} />
      <ellipse cx={89} cy={22} rx={16} ry={4} fill={STORM.wine} {...S} />
      <Eyes x1={84} x2={95} y={40} r={2.2} />
      <Tube d="M74,64 L50,56 L30,36" w={7} c={MAT.woodHl} />
      <circle cx={74} cy={64} r={6} fill={SKIN.b} {...S2} />
      <Glow cx={29} cy={35} r={22} c={STORM.bolt} />
      <circle cx={29} cy={35} r={6} fill={STORM.bolt} {...S} />
      {/* giá + bánh xe */}
      <path d="M50,92 L116,92 L116,118 L44,118Z" fill={MAT.wood} {...S} />
      <circle cx={92} cy={106} r={13} fill={MAT.woodDk} {...S} />
      <circle cx={92} cy={106} r={4} fill={MAT.iron} {...S2} />
      {hi && <path d="M54,102 L112,102 M52,110 L112,110" stroke={MAT.woodDk} strokeWidth={1.5} />}
      {/* thân nòng chéo */}
      <g transform="translate(36,70) rotate(21)">
        <path d="M0,-12 L64,-17 L64,17 L0,12Z" fill={MAT.iron} {...S} />
        <path d="M0,-12 L64,-17 L64,-8 L0,-5Z" fill={MAT.ironHl} opacity={0.6} />
        {[16, 34, 52].map((x) => (
          <rect key={x} x={x} y={-17} width={7} height={34} rx={2} fill={STORM.copper} {...S} />
        ))}
        <circle cx={66} cy={0} r={11} fill={STORM.copperDk} {...S} />
      </g>
      {/* miệng nòng */}
      <circle cx={34} cy={69} r={16} fill={STORM.copper} {...S} />
      <circle cx={34} cy={69} r={11} fill={STORM.copperHl} {...S2} />
      <circle cx={34} cy={69} r={8} fill={INK} />
      {hi && <circle cx={31} cy={66} r={2.5} fill={MAT.iron} opacity={0.5} />}
    </g>
  );
};

/** Kẻ Thả Lưới: thuỷ binh áo mưa giăng lưới quạt. */
const mayHam: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const clip = useId().replace(/:/g, '') + '-net';
  const NET = '8,8 98,10 8,78';
  const step = hi ? 9 : 14;
  const lines: ReactElement[] = [];
  for (let k = -120; k < 140; k += step) {
    lines.push(<path key={`a${k}`} d={`M${k},0 L${k + 120},120`} />);
    lines.push(<path key={`b${k}`} d={`M${k + 120},0 L${k},120`} />);
  }
  return (
    <g>
      {/* thân người bên phải-dưới */}
      <Tube d="M110,88 L98,20" w={9} c={STORM.plum} />
      <Tube d="M76,92 L68,36" w={9} c={STORM.plum} />
      <path d="M52,120 L56,92 Q64,78 90,78 Q116,80 118,96 L118,120Z" fill={STORM.plum} {...S} />
      <path d="M72,80 Q90,92 108,80" fill="none" stroke={STORM.plumHl} strokeWidth={3} />
      <path d="M68,66 Q66,42 90,40 Q112,42 110,66 Q108,82 90,82 Q70,82 68,66Z" fill={STORM.plumDk} {...S} />
      <ellipse cx={90} cy={64} rx={12} ry={13} fill={SKIN.c} {...S2} />
      <Eyes x1={85} x2={95} y={63} r={2.2} />
      <path d="M72,50 Q90,34 108,50 Q90,44 72,50Z" fill={STORM.plum} {...S2} />
      {/* lưới */}
      <polygon points={NET} fill={STORM.plumDk} opacity={0.55} />
      <clipPath id={clip}>
        <polygon points={NET} />
      </clipPath>
      <g clipPath={`url(#${clip})`} stroke={INK} strokeWidth={4.6} opacity={0.6}>{lines}</g>
      <g clipPath={`url(#${clip})`} stroke={MAT.rope} strokeWidth={2.8}>{lines}</g>
      <Tube d={`M8,8 L98,10 L8,78 Z`} w={5} c={MAT.ropeDk} dash={hi ? '3 3' : undefined} />
      {[[30, 62], [50, 44], [70, 28]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={6} fill={MAT.ironDk} {...S} />
      ))}
      <circle cx={10} cy={76} r={7} fill={MAT.ironDk} {...S} />
      <circle cx={98} cy={12} r={6.5} fill={SKIN.c} {...S2} />
      <circle cx={70} cy={34} r={6.5} fill={SKIN.c} {...S2} />
      {hi && [[30, 62], [50, 44], [70, 28]].map(([x, y]) => <circle key={`h${x}`} cx={x - 2} cy={y - 2} r={1.8} fill={RAIN} />)}
    </g>
  );
};

/** Vệ Binh Sấm: lính giáp đồng, mũ có mào, giáo dựng thẳng. */
const linhVanhDai: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      {/* giáo */}
      <rect x={103} y={18} width={6} height={102} fill={MAT.wood} {...S} />
      <path d="M106,3 C118,14 118,28 106,36 C94,28 94,14 106,3Z" fill={MAT.ironHl} {...S} />
      <path d="M106,8 L106,32" stroke={MAT.iron} strokeWidth={2} />
      {hi && <path d="M100,40 L112,40 L106,56Z" fill={STORM.wine} {...S2} />}
      {/* thân */}
      <path d="M6,120 L10,96 Q14,80 36,78 L62,78 Q84,80 88,96 L92,120Z" fill={STORM.plum} {...S} />
      <path d="M22,120 L26,84 Q48,76 70,84 L74,120Z" fill={STORM.copper} {...S} />
      <path d="M30,92 L38,100 L46,92 L54,100 L62,92 L66,98" fill="none" stroke={STORM.bolt} strokeWidth={3.4} />
      <ellipse cx={14} cy={92} rx={14} ry={11} fill={STORM.copperDk} {...S} />
      <ellipse cx={82} cy={92} rx={14} ry={11} fill={STORM.copperDk} {...S} />
      {hi && <path d="M22,110 L74,110" stroke={STORM.copperHl} strokeWidth={2} />}
      {/* đầu + mũ */}
      <rect x={34} y={64} width={28} height={16} fill={SKIN.c} {...S} />
      <path d="M30,56 Q30,34 48,34 Q66,34 66,56 L66,68 Q48,74 30,68Z" fill={SKIN.b} {...S} />
      <path d="M26,52 Q26,26 48,26 Q70,26 70,52 L64,52 L64,44 L32,44 L32,52Z" fill={MAT.iron} {...S} />
      <rect x={44} y={42} width={8} height={26} fill={MAT.ironHl} {...S2} />
      <path d="M28,36 Q48,2 70,36 L64,38 Q48,14 34,38Z" fill={STORM.wine} {...S} />
      <Eyes x1={39} x2={57} y={54} r={2.6} />
      {hi && <Rivet x={31} y={36} c={STORM.copperHl} />}
    </g>
  );
};

/** Cột Thu Lôi: cột buồm đồng, chĩa thu sét, hai tia sét vàng. */
const cocPhatXung: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <Shadow cy={112} rx={34} />
      <Bolt d="M60,12 L84,16 L76,26 L104,34 L112,30" c={STORM.bolt} w={4} />
      <Bolt d="M60,12 L36,18 L44,28 L16,36 L8,32" c={STORM.bolt} w={4} />
      <Glow cx={60} cy={12} r={28} c={STORM.bolt} />
      <Tube d="M60,104 L60,26" w={12} c={STORM.copper} />
      <Tube d="M38,50 L82,50" w={6} c={MAT.wood} />
      {[64, 78, 92].map((y) => (
        <ellipse key={y} cx={60} cy={y} rx={9.5} ry={3.5} fill="none" stroke={STORM.copperHl} strokeWidth={3} />
      ))}
      <Tube d="M60,30 L60,8 M60,22 Q48,22 49,10 M60,22 Q72,22 71,10" w={4} c={MAT.brassHl} />
      <circle cx={60} cy={7} r={3.2} fill={STORM.boltHl} {...S2} />
      <path d="M34,98 L86,98 L92,114 L28,114Z" fill={MAT.wood} {...S} />
      <rect x={32} y={96} width={56} height={6} rx={2} fill={MAT.ironDk} {...S2} />
      {hi && <path d="M36,108 L84,108" stroke={MAT.woodDk} strokeWidth={1.6} />}
      {hi && <Rivet x={40} y={99} c={MAT.ironHl} />}
      {hi && <Rivet x={80} y={99} c={MAT.ironHl} />}
    </g>
  );
};

/** BOSS Đô Đốc Bão: mũ hai sừng, áo choàng mận, mây giông và sét. */
const baoVanhDai: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      {/* mây giông */}
      {[[14, 40, 22, STORM.cloudDk], [104, 42, 24, STORM.cloudDk], [34, 20, 24, CLOUD_HI], [86, 18, 26, CLOUD_HI],
        [60, 10, 22, STORM.cloudDk], [8, 66, 14, CLOUD_HI], [112, 68, 14, CLOUD_HI]].map(([x, y, r, c], i) => (
        <circle key={i} cx={x as number} cy={y as number} r={r as number} fill={c as string} {...S} />
      ))}
      <Bolt d="M18,32 L26,48 L14,54 L24,72 L16,92" c={STORM.bolt} w={4.5} />
      <Bolt d="M102,32 L94,48 L106,54 L96,72 L104,92" c={STORM.bolt} w={4.5} />
      {/* vai áo */}
      <path d="M2,120 L8,96 Q28,78 46,78 L60,104 L74,78 Q92,78 112,96 L118,120Z" fill={STORM.plum} {...S} />
      <path d="M44,74 L60,120 L76,74 L88,64 L90,86 L72,120 L48,120 L30,86 L32,64Z" fill={STORM.wine} {...S} />
      <path d="M32,62 L46,78 L44,98 L30,86Z M88,62 L74,78 L76,98 L90,86Z" fill={STORM.plumDk} {...S} />
      <path d="M46,78 L60,106 L74,78" fill="none" stroke={STORM.copper} strokeWidth={3.4} />
      {[92, 102, 112].map((y) => (
        <g key={y}>
          <circle cx={53} cy={y} r={3} fill={MAT.brass} {...S2} />
          <circle cx={67} cy={y} r={3} fill={MAT.brass} {...S2} />
        </g>
      ))}
      <ellipse cx={14} cy={100} rx={13} ry={7} fill={STORM.copper} {...S} />
      <ellipse cx={106} cy={100} rx={13} ry={7} fill={STORM.copper} {...S} />
      {hi && [6, 11, 16, 21].map((x) => <path key={x} d={`M${x},106 L${x - 1},116 M${120 - x},106 L${121 - x},116`} stroke={STORM.copperHl} strokeWidth={2} />)}
      {/* đầu */}
      <rect x={50} y={66} width={20} height={14} fill={SKIN.c} {...S} />
      <path d="M40,48 Q40,38 60,38 Q80,38 80,48 L80,62 Q78,76 60,78 Q42,76 40,62Z" fill={SKIN.b} {...S} />
      <path d="M40,52 L44,52 L44,70 L50,76 Q42,74 40,62Z M80,52 L76,52 L76,70 L70,76 Q78,74 80,62Z" fill="#a9afb8" {...S2} />
      <path d="M41,60 L44,66 Q60,68 76,66 L79,60 L80,66 Q78,84 60,86 Q42,84 40,66Z" fill="#a9afb8" {...S2} />
      <path d="M52,73 L68,73" stroke={INK} strokeWidth={2.4} />
      <circle cx={52} cy={56} r={3.6} fill={STORM.bolt} {...S2} />
      <circle cx={68} cy={56} r={3.6} fill={STORM.bolt} {...S2} />
      <circle cx={52} cy={56} r={1.4} fill={INK} />
      <circle cx={68} cy={56} r={1.4} fill={INK} />
      {hi && <path d="M47,50 L57,52 M73,50 L63,52" stroke={INK} strokeWidth={2.4} />}
      {/* mũ hai sừng */}
      <path d="M2,26 Q60,-4 118,26 Q60,66 2,26Z" fill={STORM.plumDk} {...S} />
      <path d="M2,26 Q60,66 118,26" fill="none" stroke={STORM.copper} strokeWidth={4} />
      <circle cx={60} cy={34} r={5.5} fill={MAT.brass} {...S2} />
      {hi && <path d="M22,24 Q60,6 98,24" fill="none" stroke={STORM.plumHl} strokeWidth={2} />}
    </g>
  );
};

/** Đèn Hiệu (vật phe ta): đèn tín hiệu đồng trên giá ba chân. */
const mayPhat: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <Shadow cy={112} rx={38} />
      <Tube d="M60,72 L26,108" w={6} c={MAT.wood} />
      <Tube d="M60,72 L94,108" w={6} c={MAT.wood} />
      <Tube d="M60,72 L60,106" w={5} c={MAT.woodDk} />
      <Glow cx={60} cy={52} r={46} c={CREW.pale} o={0.55} />
      {[[60, 52, 60, 14], [60, 52, 22, 28], [60, 52, 98, 28], [60, 52, 14, 56], [60, 52, 106, 56]].slice(0, hi ? 5 : 3).map(([x1, y1, x2, y2], i) => (
        <Bolt key={i} d={`M${x1 + (x2 - x1) * 0.55},${y1 + (y2 - y1) * 0.55} L${x2},${y2}`} c={CREW.pale} w={3} halo={CREW.sky} />
      ))}
      <path d="M60,8 Q70,8 70,18 M60,8 Q50,8 50,18" fill="none" stroke={INK} strokeWidth={5} />
      <path d="M60,8 Q70,8 70,18 M60,8 Q50,8 50,18" fill="none" stroke={MAT.brassHl} strokeWidth={2.5} />
      <path d="M36,32 L60,16 L84,32Z" fill={MAT.brass} {...S} />
      <rect x={34} y={30} width={52} height={44} rx={8} fill={MAT.brassDk} {...S} />
      <circle cx={60} cy={52} r={17} fill={CREW.sky} {...S} />
      <circle cx={60} cy={52} r={11} fill={CREW.pale} />
      <circle cx={56} cy={48} r={3} fill="#fff" opacity={0.85} />
      <rect x={32} y={68} width={56} height={8} rx={3} fill={MAT.brass} {...S2} />
      {hi && <Rivet x={40} y={36} c={MAT.brassHl} />}
      {hi && <Rivet x={80} y={36} c={MAT.brassHl} />}
    </g>
  );
};

export const stormPortraits: Pick<EnemyPortraits, 'tu_phong' | 'may_ham' | 'linh_vanh_dai' | 'coc_phat_xung' | 'bao_vanh_dai' | 'may_phat'> = {
  tu_phong: tuPhong,
  may_ham: mayHam,
  linh_vanh_dai: linhVanhDai,
  coc_phat_xung: cocPhatXung,
  bao_vanh_dai: baoVanhDai,
  may_phat: mayPhat,
};
