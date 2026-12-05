/** Huy hiệu nguyên bản (SVG thuần) của hai lá cờ: Hải quân = ngọn đèn đều trong khiên; Hải tặc = ngọn lửa trên hai lưỡi kiếm. */
import { useId } from 'react';
import type { ReactElement } from 'react';
import type { FactionId } from '../../../../contracts/profile';

export function FactionEmblem({ id }: { id: FactionId }): ReactElement {
  const uid = useId().replace(/:/g, '');
  if (id === 'marine') {
    return (
      <svg className="in-emblem" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${uid}-sh`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbf3dc" />
            <stop offset="1" stopColor="#d9c791" />
          </linearGradient>
          <radialGradient id={`${uid}-lamp`} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#fff6c8" />
            <stop offset="1" stopColor="#efc56e" />
          </radialGradient>
        </defs>
        <path d="M80 10 L138 30 V84 C138 120 112 144 80 152 C48 144 22 120 22 84 V30 Z" fill={`url(#${uid}-sh)`} stroke="#1b2a33" strokeWidth="6" strokeLinejoin="round" />
        <path d="M80 22 L128 38 V84 C128 112 107 133 80 141 C53 133 32 112 32 84 V38 Z" fill="none" stroke="#1d4f8f" strokeWidth="3" />
        <g stroke="#efc56e" strokeWidth="5" strokeLinecap="round" opacity=".9">
          <path d="M80 52 L52 38 M80 52 L42 52 M80 52 L52 66 M80 52 L108 38 M80 52 L118 52 M80 52 L108 66" />
        </g>
        <path d="M68 118 L72 62 H88 L92 118 Z" fill="#1d4f8f" stroke="#1b2a33" strokeWidth="4" strokeLinejoin="round" />
        <rect x="70" y="86" width="20" height="10" fill="#fbf3dc" stroke="#1b2a33" strokeWidth="2" />
        <rect x="66" y="52" width="28" height="12" rx="3" fill="#1b2a33" />
        <circle cx="80" cy="46" r="10" fill={`url(#${uid}-lamp)`} stroke="#1b2a33" strokeWidth="4" />
        <path d="M34 124 Q48 114 62 124 T92 124 T126 124" fill="none" stroke="#1d4f8f" strokeWidth="5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="in-emblem" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${uid}-fl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#f0806a" />
        </linearGradient>
      </defs>
      <g stroke="#1b2a33" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M30 128 L118 36" stroke="#f3e7c9" strokeWidth="10" />
        <path d="M130 128 L42 36" stroke="#f3e7c9" strokeWidth="10" />
      </g>
      <g fill="#c9973f" stroke="#1b2a33" strokeWidth="4">
        <circle cx="28" cy="132" r="9" />
        <circle cx="132" cy="132" r="9" />
        <path d="M110 46 l14 -14 l8 8 l-14 14 z" />
        <path d="M50 46 l-14 -14 l-8 8 l14 14 z" />
      </g>
      <path
        d="M80 20 C100 52 122 66 116 100 C112 126 94 138 80 138 C64 138 46 126 44 102 C42 82 60 74 64 52 C72 66 78 58 80 20 Z"
        fill={`url(#${uid}-fl)`}
        stroke="#1b2a33"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path d="M80 70 C92 90 100 98 96 112 C93 124 86 128 80 128 C72 128 65 122 64 112 C63 100 72 94 74 84 C77 90 79 84 80 70 Z" fill="#fff3cf" stroke="#1b2a33" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
