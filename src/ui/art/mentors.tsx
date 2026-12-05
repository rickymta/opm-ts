/**
 * Ba người hướng dẫn tân thủ — hình học phẳng, viền mực, silhouette đi trước màu.
 */
import { CREW, Eyes, Glow, INK, MAT, Rivet, S, S2, SKIN, Tube } from './kit';
import type { MentorPortraits, PortraitArt } from './types';

const LAMP = '#ffd27a';

/** Lão Đăng: người gác hải đăng già, áo khoác nâu ấm, đèn dầu giơ cao bên trái. */
const mentor_common: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const coat = '#8a6a4a';
  const dk = '#5a4330';
  return (
    <g>
      <Glow cx={23} cy={34} r={36} c={LAMP} o={0.9} />
      <Tube d="M40 100 L27 62" w={13} c={coat} />
      <path d="M6 122 Q12 86 46 80 L78 80 Q110 86 114 122 Z" fill={coat} {...S} />
      <path d="M46 80 L36 108 L56 100 Z M78 80 L88 108 L68 100 Z" fill={dk} {...S} />
      <path d="M62 98 V122" stroke={INK} strokeWidth={2.5} />
      {[104, 114].map((y) => <circle key={y} cx={62} cy={y} r={2.6} fill={MAT.woodHl} {...S2} />)}
      <ellipse cx={62} cy={80} rx={20} ry={9} fill="#efe3c4" {...S} />
      <Head />
      <path d="M10 22 Q23 2 36 22" stroke={MAT.brassDk} strokeWidth={3} fill="none" strokeLinecap="round" />
      <path d="M11 46 H35 L38 54 H8 Z" fill={MAT.brass} {...S} />
      <ellipse cx={23} cy={34} rx={10} ry={12} fill="#fff1c2" {...S} />
      <path d="M23 24 Q31 34 23 43 Q15 34 23 24 Z" fill="#ff9a2e" {...S2} />
      <path d="M23 31 Q27 36 23 41 Q19 36 23 31 Z" fill={LAMP} />
      {hi && [14, 32].map((x) => <path key={x} d={`M${x} 26 V43`} stroke={MAT.brassDk} strokeWidth={2.5} strokeLinecap="round" />)}
      <path d="M12 24 H34 L31 18 H15 Z" fill={MAT.brass} {...S} />
      <circle cx={23} cy={16} r={2.8} fill={MAT.brass} {...S2} />
      <circle cx={27} cy={61} r={6} fill={SKIN.b} {...S} />
    </g>
  );
  function Head() {
    return (
      <g>
        <ellipse cx={66} cy={58} rx={17} ry={19} fill={SKIN.b} {...S} />
        <path d="M49 54 Q46 62 50 68 Q52 56 52 50 Z M83 54 Q86 62 82 68 Q80 56 80 50 Z" fill="#dfe6ea" {...S2} />
        <path d="M50 62 Q52 80 66 80 Q80 80 82 62 Q74 70 66 70 Q58 70 50 62 Z" fill="#dfe6ea" {...S} />
        <Eyes x1={59} x2={73} y={57} r={2.3} />
        {hi && <path d="M54 51 Q59 47 64 51 M68 51 Q73 47 78 51" stroke="#dfe6ea" strokeWidth={3.5} fill="none" strokeLinecap="round" />}
      </g>
    );
  }
};

/** Hạm trưởng Thạch Vi: vai vuông thẳng, mũ lưỡi trai, ống nhòm đồng nhỏ. */
const mentor_marine: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M8 122 V92 Q8 84 18 84 H102 Q112 84 112 92 V122 Z" fill={CREW.slate} {...S} />
      <path d="M8 122 V92 Q8 84 18 84 H34 V122 Z M112 122 V92 Q112 84 102 84 H86 V122 Z" fill={CREW.navy} {...S} />
      {[8, 86].map((x) => <rect key={x} x={x} y={84} width={26} height={9} fill={CREW.slateDk} {...S2} />)}
      {[13, 91].map((x) => <path key={x} d={`M${x} 85 V92`} stroke={CREW.silver} strokeWidth={3} />)}
      <rect x="48" y="70" width="24" height="18" fill={CREW.slateDk} {...S} />
      {[52, 68].flatMap((x) => [95, 105, 115].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r={2.8} fill={CREW.silver} {...S2} />))}
      <ellipse cx={80} cy={64} rx={7} ry={6} fill="#14181f" {...S} />
      <ellipse cx={60} cy={54} rx={16} ry={18} fill={SKIN.a} {...S} />
      <Eyes x1={53} x2={67} y={58} r={2.3} />
      {hi && <path d="M49 52 H57 M63 52 H71" stroke={INK} strokeWidth={2} strokeLinecap="round" />}
      <path d="M37 46 L40 22 H80 L83 46 Z" fill={CREW.navyDk} {...S} />
      <rect x="37" y="37" width="46" height="9" fill={CREW.silver} {...S} />
      <circle cx={60} cy={29} r={2.6} fill={CREW.silver} />
      <path d="M38 46 H82 Q80 56 60 56 Q40 56 38 46 Z" fill="#1a2430" {...S} />
      <Tube d="M28 104 L43 101" w={6} c={MAT.brass} />
      <Tube d="M13 107 L28 104" w={9} c={MAT.brassHl} />
      {[[28, 104], [12, 107]].map(([x, y]) => <path key={x} d={`M${x} ${y - 6} V${y + 6}`} stroke={MAT.brassDk} strokeWidth={3.2} strokeLinecap="round" />)}
      <ellipse cx={8} cy={107.5} rx={2.8} ry={5.5} fill={MAT.glass} {...S2} />
      <circle cx={44} cy={101} r={5} fill={SKIN.a} {...S} />
    </g>
  );
};

/** Thuyền trưởng Gió Nồm: khăn san hô bay, vest da, la bàn đồng giữa ngực. */
const mentor_pirate: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const coral = '#e8674f';
  const coralDk = '#a83a2e';
  return (
    <g transform="rotate(-5 60 120)">
      <path d="M10 124 Q14 86 44 82 L72 82 Q104 86 110 124 Z" fill="#efe3c4" {...S} />
      <path d="M44 82 L72 82 L58 108 Z" fill={SKIN.c} {...S} />
      <path d="M16 124 Q20 92 42 84 L56 110 L50 124 Z M104 124 Q98 92 74 84 L60 110 L68 124 Z" fill={MAT.woodDk} {...S} />
      <path d="M44 84 L58 112 L72 84" stroke={MAT.brassDk} strokeWidth={2.5} fill="none" />
      <circle cx={58} cy={106} r={12.5} fill={MAT.brass} {...S} />
      <circle cx={58} cy={106} r={9} fill={MAT.glass} {...S2} />
      <path d="M58 99.5 L61 106 L55 106 Z" fill={coral} />
      <path d="M58 112.5 L61 106 L55 106 Z" fill={MAT.sail} />
      {hi && <Rivet x={58} y={93} c={MAT.brassHl} />}
      <rect x="49" y="68" width="16" height="14" fill={SKIN.c} {...S} />
      <ellipse cx={56} cy={52} rx={22} ry={20} fill="#2a1f1a" {...S} />
      <ellipse cx={56} cy={54} rx={17} ry={18} fill={SKIN.c} {...S} />
      <path d="M31 46 Q32 24 56 24 Q80 24 80 46 Q56 36 31 46 Z" fill={coral} {...S} />
      <path d="M78 36 Q100 26 120 36 L108 40 L121 52 Q98 48 80 44 Z" fill={coral} {...S} />
      <path d="M80 40 Q96 40 114 46" stroke={coralDk} strokeWidth={3} fill="none" strokeLinecap="round" />
      <circle cx={79} cy={39} r={5.5} fill={coralDk} {...S} />
      <Eyes x1={48} x2={64} y={54} r={2.4} />
      {hi && <path d="M49 63 Q57 70 66 62" stroke={INK} strokeWidth={2.4} fill="none" strokeLinecap="round" />}
      {hi && <circle cx={37} cy={62} r={3} fill="none" stroke={MAT.brass} strokeWidth={2} />}
    </g>
  );
};

export const MENTOR_PORTRAITS: MentorPortraits = { mentor_common, mentor_marine, mentor_pirate };
