/**
 * Địch khu 1 — cướp cảng băng "Móc Sắt": 4 lính khác dáng + boss Thuyền Trưởng Hàm Sắt.
 */
import { useId } from 'react';
import type { ReactElement } from 'react';
import { Eyes, HOOK, INK, MAT, Rivet, S, S2, SKIN, Shadow, Tube } from './kit';
import type { EnemyPortraits, PortraitArt } from './types';

const HAT = '#4a2e22';

/** Đầu người: khối da bo tròn. */
const Head = ({ x, y, r = 15 }: { x: number; y: number; r?: number }): ReactElement => (
  <circle cx={x} cy={y} r={r} fill={SKIN.b} {...S} />
);

const Plank = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }): ReactElement => (
  <rect x={x} y={y} width={w} height={h} fill={MAT.wood} {...S2} />
);

/** Lâu La Móc Sắt: gầy, lệch trái, móc sắt cong lớn vươn cao bên phải. */
const kepNeo: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <Shadow cy={116} />
      <Tube d="M22,80 L14,96" w={8} c={HOOK.brick} />
      <circle cx={13} cy={101} r={6.5} fill={SKIN.b} {...S} />
      <path d="M12,120 L18,70 Q40,60 66,70 L76,120 Z" fill={HOOK.brick} {...S} />
      {[82, 94, 106].map((y) => (
        <path key={y} d={`M15,${y} H73`} stroke={HOOK.amber} strokeWidth={5} strokeLinecap="butt" fill="none" />
      ))}
      <path d="M12,120 L18,70 Q40,60 66,70 L76,120 Z" fill="none" {...S} />
      <Tube d="M64,76 L80,58" w={9} c={HOOK.brick} />
      <Tube d="M82,56 L82,32 C82,6 108,6 106,28 C106,38 102,40 99,48" w={10} c={MAT.ironHl} />
      {hi && <path d="M82,40 L82,30" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" opacity={0.7} />}
      <Head x={42} y={48} />
      <path d="M26,44 Q26,21 44,21 Q58,22 58,44 Z" fill={HOOK.brickDk} {...S} />
      <path d="M32,28 Q12,26 10,46 Q20,40 30,40 Z" fill={HOOK.brickDk} {...S} />
      <path d="M24,40 Q42,33 60,40 L59,48 Q42,41 25,48 Z" fill={HOOK.amber} {...S} />
      <Eyes x1={36} x2={49} y={52} />
      {hi && <path d="M31,47 L39,49 M52,49 L58,47" stroke={INK} strokeWidth={2} strokeLinecap="round" />}
    </g>
  );
};

/** Gã Khiên Thùng: khiên tròn nắp thùng khổng lồ, chỉ ló mũ nồi + mắt. */
const truChan: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  const id = useId().replace(/:/g, '');
  return (
    <g>
      <defs>
        <clipPath id={`${id}-sh`}><circle cx={60} cy={84} r={40} /></clipPath>
      </defs>
      <Head x={60} y={42} r={15} />
      <Eyes x1={53} x2={67} y={44} r={2.4} />
      <path d="M43,40 Q43,19 60,19 Q77,19 77,40 L72,37 H48 Z" fill={MAT.iron} {...S} />
      <path d="M40,40 H80" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <path d="M44,34 H76" stroke={MAT.ironHl} strokeWidth={3} strokeLinecap="round" />
      <circle cx={60} cy={84} r={40} fill={MAT.wood} />
      <g clipPath={`url(#${id}-sh)`}>
        {[20, 36, 52, 68, 84].map((x, i) => (
          <rect key={x} x={x} y={40} width={16} height={90} fill={i % 2 ? MAT.woodHl : MAT.wood} stroke={INK} strokeWidth={hi ? 1.6 : 2.4} />
        ))}
      </g>
      <circle cx={60} cy={84} r={40} fill="none" {...S} />
      <circle cx={60} cy={84} r={32} fill="none" stroke={INK} strokeWidth={8.5} />
      <circle cx={60} cy={84} r={32} fill="none" stroke={MAT.ironHl} strokeWidth={5} />
      <circle cx={60} cy={84} r={10} fill={MAT.iron} {...S} />
      {hi && (
        <g>
          <circle cx={60} cy={84} r={4} fill={MAT.ironHl} stroke={INK} strokeWidth={1} />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <Rivet key={a} x={60 + 32 * Math.cos((a * Math.PI) / 180)} y={84 + 32 * Math.sin((a * Math.PI) / 180)} c={MAT.ironDk} r={1.6} />
          ))}
        </g>
      )}
    </g>
  );
};

/** Gã Rót Rượu: béo tròn, thùng rượu ngang trên vai trái, cốc lớn sủi bọt bên phải. */
const boSac: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <Shadow cy={116} />
      <ellipse cx={64} cy={100} rx={36} ry={30} fill={HOOK.brick} {...S} />
      <path d="M44,120 Q64,92 84,120 Z" fill={HOOK.soot} {...S} />
      <Tube d="M86,92 L96,66" w={9} c={SKIN.b} />
      <Head x={64} y={52} r={16} />
      <Eyes x1={57} x2={71} y={54} />
      <path d="M52,40 Q64,30 77,40 Q64,36 52,40 Z" fill={HOOK.amber} {...S2} />
      {hi && <path d="M55,64 Q64,70 73,64" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />}
      {/* thùng rượu ngang */}
      <rect x={12} y={68} width={36} height={28} rx={4} fill={MAT.wood} {...S} />
      {[22, 38].map((x) => <rect key={x} x={x} y={68} width={5} height={28} fill={MAT.ironHl} {...S2} />)}
      <ellipse cx={12} cy={82} rx={6} ry={14} fill={MAT.woodHl} {...S} />
      <rect x={28} y={62} width={6} height={8} fill={MAT.iron} {...S2} />
      {hi && <path d="M18,74 H46 M18,90 H46" stroke={MAT.woodDk} strokeWidth={1.6} />}
      {/* cốc */}
      <path d="M86,32 H110 L107,60 H89 Z" fill={MAT.wood} {...S} />
      <path d="M87.5,40 H108.5" stroke={MAT.ironHl} strokeWidth={5} />
      <path d="M88,34 H108 V38 H88 Z" fill={HOOK.ale} />
      <path d="M85,32 Q84,20 92,23 Q96,15 102,22 Q112,20 111,32 Z" fill={HOOK.foam} {...S} />
      <path d="M110,40 Q118,42 116,52 Q114,56 108,54" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
      <circle cx={97} cy={52} r={0} />
      <circle cx={96} cy={64} r={7} fill={SKIN.b} {...S} />
    </g>
  );
};

/** Xạ Thủ Súng Kíp: nòng dài ngang tì má, mũ vành rộng sụp. */
const sungDinh: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      <path d="M36,120 Q40,80 74,78 Q108,80 118,120 Z" fill={HOOK.brick} {...S} />
      <path d="M36,120 Q40,80 62,79 L66,120 Z" fill={HOOK.brickDk} {...S2} />
      <path d="M58,86 L74,100 L90,86" fill="none" stroke={HOOK.amber} strokeWidth={4} strokeLinejoin="round" />
      <Head x={72} y={50} r={14} />
      <path d="M62,50 L70,52" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={80} cy={49} r={2.4} fill={INK} />
      {hi && <path d="M76,43 L84,45" stroke={INK} strokeWidth={2} strokeLinecap="round" />}
      <path d="M54,38 Q56,18 74,18 Q92,18 90,38 Z" fill={MAT.wood} {...S} />
      <path d="M54,35 H90" stroke={HOOK.amber} strokeWidth={4} />
      <path d="M36,40 Q50,30 74,36 Q98,30 112,40 Q96,46 74,42 Q52,46 36,40 Z" fill={MAT.wood} {...S} />
      {/* súng */}
      <path d="M82,60 L112,56 L118,70 L96,72 Z" fill={MAT.wood} {...S} />
      <path d="M0,60 H92" stroke={INK} strokeWidth={10.5} strokeLinecap="round" />
      <path d="M0,60 H92" stroke={MAT.ironHl} strokeWidth={6} strokeLinecap="round" />
      <rect x={52} y={54} width={12} height={12} rx={2} fill={MAT.brass} {...S2} />
      <circle cx={48} cy={64} r={7} fill={SKIN.a} {...S} />
      <circle cx={100} cy={70} r={7} fill={SKIN.a} {...S} />
      <circle cx={6} cy={60} r={6.5} fill={HOOK.glow} stroke={HOOK.amber} strokeWidth={2.5} />
      {hi && (
        <g>
          <path d="M6,57 H44" stroke="#fff" strokeWidth={1.8} opacity={0.7} strokeLinecap="round" />
          <circle cx={14} cy={46} r={5} fill="#fff" opacity={0.35} />
          <circle cx={22} cy={40} r={3.5} fill="#fff" opacity={0.25} />
        </g>
      )}
    </g>
  );
};

/** BOSS Thuyền Trưởng Hàm Sắt. */
const cauTruc: PortraitArt = ({ detail }) => {
  const hi = detail === 'high';
  return (
    <g>
      {/* áo khoác vai rộng */}
      <path d="M-4,120 L0,86 Q8,72 38,70 L82,70 Q112,72 120,86 L124,120 Z" fill={HOOK.brick} {...S} />
      <path d="M-4,120 L0,86 Q8,72 22,72 L28,84 L16,120 Z M124,120 L120,86 Q112,72 98,72 L92,84 L104,120 Z" fill={HOOK.brickDk} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M6,86 Q14,76 28,76 M114,86 Q106,76 92,76" fill="none" stroke={HOOK.amber} strokeWidth={4} strokeLinecap="round" />
      <path d="M36,70 L40,58 L50,76 L60,84 L70,76 L80,58 L84,70 L74,86 H46 Z" fill={HOOK.rust} stroke={HOOK.amber} strokeWidth={3} strokeLinejoin="round" />
      <path d="M36,70 L40,58 L50,76 L60,84 L70,76 L80,58 L84,70" fill="none" {...S} />
      {hi && [0, 1, 2].map((i) => <Rivet key={i} x={52 + i * 8} y={98 + (i === 1 ? 4 : 0)} c={HOOK.amber} r={2.2} />)}
      {/* nắm đấm xích */}
      <Tube d="M82,108 L96,68" w={12} c={HOOK.rust} />
      <rect x={85} y={44} width={26} height={26} rx={9} fill={SKIN.c} {...S} />
      {([[96, 76, 0], [92, 89, 90], [88, 102, 0], [100, 86, 90], [110, 78, 0], [111, 92, 90]] as const)
        .filter((_, i) => hi || i < 3)
        .map(([x, y, r], i) => (
          <g key={i} transform={`rotate(${r} ${x} ${y})`} fill="none">
            <ellipse cx={x} cy={y} rx={8.5} ry={5.2} stroke={INK} strokeWidth={7.5} />
            <ellipse cx={x} cy={y} rx={8.5} ry={5.2} stroke={MAT.ironHl} strokeWidth={3.6} />
          </g>
        ))}
      {/* đầu */}
      <rect x={42} y={30} width={36} height={36} rx={13} fill={SKIN.b} {...S} />
      <Eyes x1={52} x2={68} y={48} r={3.2} />
      <circle cx={52} cy={48} r={1.4} fill={HOOK.amber} />
      <circle cx={68} cy={48} r={1.4} fill={HOOK.amber} />
      <path d="M46,41 L57,46 M74,41 L63,46" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      <path d="M45,38 L52,56" stroke={HOOK.brickDk} strokeWidth={2.2} strokeLinecap="round" />
      {/* hàm sắt */}
      <path d="M42,56 H78 L76,66 Q60,76 44,66 Z" fill={MAT.ironHl} {...S} />
      <path d="M44,60 H76" stroke={MAT.iron} strokeWidth={2.2} />
      {[48, 54, 60, 66, 72].map((x) => <path key={x} d={`M${x},60 V71`} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />)}
      {hi && [46, 74].map((x) => <Rivet key={x} x={x} y={59} c={MAT.ironDk} r={1.6} />)}
      {/* mũ dẹt */}
      <path d="M44,34 L46,16 H74 L76,34 Z" fill={HAT} {...S} />
      <path d="M45,29 H75" stroke={HOOK.amber} strokeWidth={5} />
      <path d="M45,26.5 H75 M45,31.5 H75" stroke={INK} strokeWidth={1.4} />
      <ellipse cx={60} cy={34} rx={42} ry={6} fill={HAT} {...S} />
      {hi && <path d="M30,33 Q44,30 60,30" stroke={MAT.woodHl} strokeWidth={1.6} fill="none" opacity={0.6} strokeLinecap="round" />}
    </g>
  );
};

export const harborPortraits: Pick<EnemyPortraits, 'kep_neo' | 'tru_chan' | 'bo_sac' | 'sung_dinh' | 'cau_truc'> = {
  kep_neo: kepNeo,
  tru_chan: truChan,
  bo_sac: boSac,
  sung_dinh: sungDinh,
  cau_truc: cauTruc,
};
