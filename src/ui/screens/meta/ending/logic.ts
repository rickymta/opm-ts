import type { HeroId } from '../../../../contracts/content';
import type { ProfileStats } from '../../../../contracts/profile';
import { mostUsedHero, winRate } from '../_shared/format';

export interface JourneyStats {
  battles: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  totalRounds: number;
  favorite: { heroId: HeroId; count: number } | null;
}

export function journeyStats(profile: { stats?: ProfileStats | null }): JourneyStats {
  const s = profile.stats;
  const wins = s?.wins ?? 0;
  const losses = s?.losses ?? 0;
  const draws = s?.draws ?? 0;
  return {
    battles: s?.battles ?? 0,
    wins,
    losses,
    draws,
    winRate: winRate(wins, losses, draws),
    totalRounds: s?.totalRounds ?? 0,
    favorite: mostUsedHero(s?.heroUsage),
  };
}
