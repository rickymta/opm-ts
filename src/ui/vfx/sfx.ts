// Âm thanh theo nhịp phát: hàm thuần + hook.
import { useEffect, useRef } from 'react';
import { audio, sfxForSkill } from '../../audio';
import type { SfxName } from '../../audio';
import { NEGATIVE_STATUSES } from '../../contracts/battle';
import type { PlaybackStep } from '../../state/types';

export function sfxForStep(step: PlaybackStep): SfxName | null {
  const ev = step.events;
  const first = ev[0];
  if (!first) return null;
  switch (first.type) {
    case 'skillUsed':
      return sfxForSkill(first.kind, first.vfx);
    case 'damage':
      return ev.some((e) => e.type === 'damage' && e.shieldAbsorbed > 0 && e.shieldAfter === 0) ? 'shieldBreak' : 'hit';
    case 'heal':
      return 'heal';
    case 'shield':
      return 'shieldUp';
    case 'statusApplied':
      return ev.some((e) => e.type === 'statusApplied' && NEGATIVE_STATUSES.includes(e.status)) ? 'statusBad' : 'statusGood';
    case 'ko':
      return 'ko';
    case 'intent':
      return ev.some((e) => e.type === 'intent' && e.intent) ? 'bossIntent' : null;
    case 'energy':
      return ev.some((e) => e.type === 'energy' && e.delta > 0) ? 'energy' : null;
    case 'roundStart':
      return 'roundStart';
    case 'waveStart':
      return 'waveStart';
    case 'battleEnd':
      return first.result.outcome;
    case 'skillFizzled':
      return 'error';
    default:
      return null;
  }
}

/** Mỗi `step.id` mới phát đúng một âm. */
export function useBattleSfx(step: PlaybackStep | null): void {
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!step || last.current === step.id) return;
    last.current = step.id;
    const name = sfxForStep(step);
    if (name) audio.play(name);
  }, [step]);
}
