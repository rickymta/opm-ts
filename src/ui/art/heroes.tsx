/**
 * Tám thuỷ thủ phe ta của băng Sóng Bạc — hình học phẳng, viền mực, silhouette đi trước màu.
 */
import type { ReactElement } from 'react';
import { CREW, Eyes, Glow, INK, MAT, Rivet, S, S2, SKIN, Tube } from './kit';
import type { HeroPortraits, PortraitArt } from './types';

const Head = ({ cx, cy, rx, ry, c = SKIN.a }: { cx: number; cy: number; rx: number; ry: number; c?: string }): ReactElement => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={c} {...S} />
);

/** Trụ Buồm: khiên ván tàu bên trái, đầu lệch phải, khăn lam. */
const de_chan: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M36 122 L38 86 Q42 66 74 64 Q112 62 120 84 L122 122 Z" fill={CREW.navy} {...S} />
      <path d="M88 72 Q112 66 121 86 L121 98 Q104 84 84 84 Z" fill={CREW.blue} {...S} />
      <rect x="66" y="56" width="16" height="12" fill={SKIN.c} {...S} />
      <Head cx={76} cy={44} rx={19} ry={20} c={SKIN.c} />
      <path d="M57 40 Q58 22 76 22 Q94 22 95 40 Q76 34 57 40 Z" fill={CREW.sky} {...S} />
      <path d="M92 33 L116 24 L110 34 L118 42 L94 40 Z" fill={CREW.sky} {...S} />
      <circle cx={93} cy={36} r={4.5} fill={CREW.blue} {...S} />
      <Eyes x1={69} x2={84} y={48} />
      {hi && <path d="M66 41 Q70 39 74 41 M80 41 Q84 39 88 41" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />}
      <path d="M5 54 Q5 48 12 48 L52 48 Q58 48 58 54 L58 122 L5 122 Z" fill={MAT.wood} {...S} />
      {[17.5, 30, 42.5].map((x) => <path key={x} d={`M${x} 49 V121`} stroke={INK} strokeWidth={hi ? 2 : 2.5} />)}
      {[66, 104].map((y) => <rect key={y} x="4" y={y} width="55" height="9" fill={MAT.ironDk} {...S} />)}
      {hi && [11, 52].flatMap((x) => [70.5, 108.5].map((y) => <Rivet key={`${x}${y}`} x={x} y={y} c={MAT.ironHl} />))}
    </g>
  );
};

/** Lưỡi Triều: kiếm cong chéo, tóc buộc cao bay ngang sang trái. */
const tia_noi: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const hair = '#e0bd6e';
  return (
    <g>
      <Tube d="M52 32 Q30 24 6 44 Q-2 48 -4 56" w={10} c={hair} />
      <path d="M40 122 L44 84 Q48 72 62 72 Q76 72 80 84 L84 122 Z" fill={CREW.navyDk} {...S} />
      <path d="M54 72 L62 90 L70 72" fill={CREW.blue} {...S} />
      <rect x="55" y="60" width="14" height="14" fill={SKIN.b} {...S} />
      <Head cx={62} cy={45} rx={17} ry={19} c={SKIN.b} />
      <path d="M44 42 Q46 24 62 24 Q80 24 80 42 Q70 32 58 36 Q50 38 44 42 Z" fill={hair} {...S} />
      <circle cx={50} cy={31} r={5} fill={CREW.sky} {...S} />
      <Eyes x1={57} x2={71} y={47} r={2.4} />
      <path d="M14 112 Q70 94 108 10 Q92 78 22 116 Z" fill={MAT.ironHl} {...S} />
      {hi && <path d="M26 110 Q72 94 100 26" stroke="#fff" strokeWidth={1.6} fill="none" strokeLinecap="round" />}
      <path d="M13 100 L31 120" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M13 100 L31 120" stroke={MAT.brass} strokeWidth={5} strokeLinecap="round" />
      <path d="M2 118 L16 108" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M2 118 L16 108" stroke={MAT.brassDk} strokeWidth={5} strokeLinecap="round" />
    </g>
  );
};

/** Lang Rong: khăn trùm ngọc, túi thuốc, lọ thuỷ tinh giơ cao. */
const va_mach: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M12 122 Q14 82 52 80 Q86 80 96 106 L98 122 Z" fill={CREW.teal} {...S} />
      <path d="M92 110 L96 76 Q100 68 108 76 L110 108 Z" fill={CREW.tealDk} {...S} />
      <path d="M26 84 L84 122" stroke={MAT.woodDk} strokeWidth={7} strokeLinecap="round" />
      <path d="M26 84 L84 122" stroke={MAT.wood} strokeWidth={3.5} strokeLinecap="round" />
      <path d="M8 98 Q8 90 16 90 L38 90 Q44 90 44 98 L44 118 L8 118 Z" fill={MAT.woodDk} {...S} />
      <rect x="14" y="94" width="24" height="9" fill={MAT.wood} {...S2} />
      <circle cx={26} cy={99} r={2.5} fill={MAT.brassHl} />
      <circle cx={52} cy={52} r={27} fill={CREW.mint} {...S} />
      <ellipse cx={52} cy={57} rx={16} ry={15} fill={SKIN.a} {...S} />
      <Eyes x1={45} x2={59} y={57} />
      <path d="M46 31 Q52 25 58 31" stroke={CREW.jade} strokeWidth={4} fill="none" strokeLinecap="round" />
      <circle cx={102} cy={72} r={7} fill={SKIN.a} {...S} />
      <rect x="95" y="48" width="14" height="14" rx="3" fill={MAT.wood} {...S} />
      <path d="M92 36 Q92 22 102 22 Q112 22 112 36 Q112 52 102 54 Q92 52 92 36 Z" fill={MAT.glass} {...S} />
      <path d="M93 38 Q102 32 111 38 Q112 52 102 54 Q93 52 93 38 Z" fill={CREW.jade} />
      <path d="M92 36 Q92 22 102 22 Q112 22 112 36 Q112 52 102 54 Q92 52 92 36 Z" fill="none" {...S} />
      <rect x="97" y="12" width="10" height="12" fill={MAT.glass} {...S} />
      <rect x="96" y="5" width="12" height="9" rx="2" fill={MAT.woodDk} {...S} />
      {hi && <path d="M96 30 Q97 26 100 25" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" />}
    </g>
  );
};

/** Nòng Đôi: hai nòng pháo trụ bắt chéo sau lưng, kính bảo hộ đẩy lên trán. */
const canh_vit: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const barrel = (bx: number, a: number): ReactElement => (
    <g transform={`translate(${bx} 74) rotate(${a})`}>
      <Tube d="M0 8 V-67" w={15} c={MAT.ironDk} cap="butt" />
      <rect x="-11" y="-74" width="22" height="9" fill={MAT.brass} {...S} />
      <rect x="-5" y="-73" width="10" height="4" fill={INK} />
      <rect x="-10" y="-38" width="20" height="8" fill={MAT.brass} {...S} />
      {hi && <path d="M-3 -58 V-44 M-3 -24 V-8" stroke={MAT.iron} strokeWidth={2.5} strokeLinecap="round" />}
    </g>
  );
  return (
    <g>
      {barrel(48, -30.4)}
      {barrel(72, 30.4)}
      <path d="M12 122 Q16 84 44 80 L76 80 Q104 84 108 122 Z" fill={CREW.blue} {...S} />
      <path d="M44 80 L60 108 L76 80 Z" fill={CREW.silver} {...S} />
      <path d="M60 90 V122" stroke={INK} strokeWidth={2.5} />
      <rect x="53" y="62" width="14" height="14" fill={SKIN.b} {...S} />
      <Head cx={60} cy={52} rx={19} ry={20} c={SKIN.b} />
      <path d="M41 50 Q40 30 60 30 Q80 30 79 50 Q70 40 60 41 Q50 40 41 50 Z" fill="#2c3340" {...S} />
      <rect x="42" y="34" width="36" height="9" rx="4" fill={MAT.brassHl} {...S} />
      {[51, 69].map((x) => <circle key={x} cx={x} cy={38.5} r={5} fill={MAT.glass} {...S} />)}
      <Eyes x1={52} x2={68} y={56} />
      {hi && <path d="M50 49 Q53 47 57 49 M63 49 Q67 47 70 49" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />}
    </g>
  );
};

/** Mỏ Neo: mỏ neo sắt nằm ngang vác sau gáy, chữ T rộng. */
const diem_neo: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M4 122 Q8 90 36 86 L84 86 Q112 90 116 122 Z" fill={CREW.navy} {...S} />
      <path d="M40 86 L60 106 L80 86" fill={CREW.navyDk} {...S} />
      {hi && <path d="M14 110 Q16 98 26 94 M106 110 Q104 98 94 94" stroke={CREW.blue} strokeWidth={2.5} fill="none" strokeLinecap="round" />}
      <Tube d="M10 40 H100" w={7} c={MAT.iron} />
      <Tube d="M30 10 Q-6 40 30 70" w={8} c={MAT.iron} />
      <path d="M22 2 L42 12 L26 20 Z M22 78 L42 68 L26 60 Z" fill={MAT.ironHl} {...S} />
      <Tube d="M92 26 V54" w={6} c={MAT.ironDk} />
      <circle cx={108} cy={40} r={7} fill="none" stroke={INK} strokeWidth={8.5} />
      <circle cx={108} cy={40} r={7} fill="none" stroke={MAT.ironHl} strokeWidth={4} />
      <rect x="52" y="68" width="16" height="22" fill={SKIN.c} {...S} />
      <Head cx={60} cy={58} rx={15} ry={16} c={SKIN.c} />
      <path d="M45 54 Q46 40 60 40 Q74 40 75 54 Q68 48 60 48 Q52 48 45 54 Z" fill="#2c3340" {...S} />
      <Eyes x1={54} x2={66} y={60} r={2.3} />
      {[36, 84].map((x) => <circle key={x} cx={x} cy={40} r={6.5} fill={SKIN.c} {...S} />)}
    </g>
  );
};

/** Mắt Hải Âu: hoa tiêu nhỏ, ống nhòm dài chéo, lông hải âu thanh. */
const do_song: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M8 122 Q10 94 34 92 L54 92 Q74 94 76 122 Z" fill={CREW.pale} {...S} />
      <path d="M34 92 L44 108 L54 92 Z" fill={CREW.blue} {...S} />
      <Head cx={42} cy={76} rx={15} ry={15} c={SKIN.a} />
      <path d="M40 62 Q28 14 24 14 Q36 18 45 62 Z" fill={MAT.sail} {...S2} />
      {hi && <path d="M38 56 Q31 34 27 20" stroke={CREW.pale} strokeWidth={1.4} fill="none" strokeLinecap="round" />}
      <path d="M27 68 Q28 56 42 56 Q56 56 57 68 Q42 62 27 68 Z" fill={CREW.blue} {...S} />
      <path d="M22 69 Q24 66 30 67 L56 67" stroke={INK} strokeWidth={4.5} fill="none" strokeLinecap="round" />
      <path d="M22 69 Q24 66 30 67 L56 67" stroke={CREW.sky} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <circle cx={36} cy={78} r={2.6} fill={INK} />
      <Tube d="M52 78 L74 58" w={11} c={MAT.brass} cap="butt" />
      <Tube d="M72 60 L94 40" w={8.5} c={MAT.brassHl} cap="butt" />
      <Tube d="M92 42 L112 22" w={6.5} c={MAT.brass} cap="butt" />
      <path d="M110 24 L118 16" stroke={INK} strokeWidth={9} strokeLinecap="butt" />
      <path d="M110 24 L118 16" stroke={MAT.glass} strokeWidth={5} strokeLinecap="butt" />
      <circle cx={52} cy={86} r={5} fill={SKIN.a} {...S} />
    </g>
  );
};

/** Mù Sương: áo choàng mũ nhọn, hai mắt sáng, đèn bão, làn sương cuộn. */
const mu_suong: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M58 6 Q30 40 26 72 L4 122 L116 122 L92 72 Q88 40 58 6 Z" fill={CREW.slate} {...S} />
      <path d="M58 6 Q88 40 92 72 L116 122 L74 122 Q80 60 58 6 Z" fill={CREW.slateDk} {...S} />
      <ellipse cx={56} cy={56} rx={18} ry={22} fill="#0a141c" {...S} />
      <ellipse cx={49} cy={52} rx={4.5} ry={2.8} fill={CREW.pale} />
      <ellipse cx={63} cy={52} rx={4.5} ry={2.8} fill={CREW.pale} />
      {hi && <path d="M40 94 Q58 82 76 94" stroke={CREW.slateDk} strokeWidth={2.5} fill="none" strokeLinecap="round" />}
      <Tube d="M-2 72 Q22 52 40 74 Q56 86 74 78" w={5} c={CREW.pale} />
      <Tube d="M122 60 Q98 44 82 66" w={5} c={CREW.pale} />
      {hi && <Tube d="M70 112 Q92 98 120 108" w={4.5} c={CREW.pale} />}
      <Glow cx={24} cy={96} r={30} c={CREW.pale} o={0.9} />
      <path d="M24 70 V82" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <path d="M12 84 Q24 78 36 84 L34 112 L14 112 Z" fill={CREW.mint} {...S} />
      <path d="M14 84 L34 84 M14 112 L34 112" stroke={MAT.brass} strokeWidth={5} />
      <path d="M10 82 H38 M10 114 H38" stroke={INK} strokeWidth={1} opacity={0} />
      <rect x="18" y="88" width="12" height="20" rx="3" fill="#fff" opacity={0.85} />
      <circle cx={36} cy={86} r={6} fill={SKIN.c} {...S} />
    </g>
  );
};

/** Lao Móc: cây lao thẳng đầu ngạnh, cuộn thừng quấn chéo ngực. */
const khoan_tang: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M10 122 Q12 82 44 78 L76 78 Q108 82 112 122 Z" fill={CREW.teal} {...S} />
      <path d="M44 78 L60 96 L76 78 Z" fill={CREW.tealDk} {...S} />
      <rect x="73" y="64" width="14" height="14" fill={SKIN.d} {...S} />
      <Head cx={80} cy={52} rx={18} ry={19} c={SKIN.d} />
      <path d="M62 50 Q61 32 80 32 Q99 32 98 50 Q89 40 80 42 Q71 40 62 50 Z" fill="#4a3a2a" {...S} />
      <Eyes x1={73} x2={87} y={55} />
      <g transform="translate(28 30) rotate(-43.7)">
        <Tube d="M0 0 V150" w={5} c={MAT.wood} cap="butt" />
        <path d="M0 -36 L11 -14 L17 -2 L6 -7 L5 6 L-5 6 L-6 -7 L-17 -2 L-11 -14 Z" fill={MAT.ironHl} {...S} />
        {hi && <path d="M0 -28 V0" stroke={MAT.iron} strokeWidth={2.5} />}
      </g>
      {[0, 11, 22].map((o) => <Tube key={o} d={`M16 ${78 + o} Q56 ${84 + o} 104 ${112 + o}`} w={7} c={MAT.rope} dash={hi ? '3 3' : undefined} />)}
    </g>
  );
};

export const heroPortraits: HeroPortraits = { de_chan, tia_noi, va_mach, canh_vit, diem_neo, do_song, mu_suong, khoan_tang };
