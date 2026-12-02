export interface RankTier {
  id: 'novice' | 'knight' | 'tactical' | 'grandmaster';
  title: string;
  minXp: number;
  maxXp: number | null;
  summary: string;
  accentText: string;
  badgeBg: string;
}

export const RANK_TIERS: RankTier[] = [
  {
    id: 'novice',
    title: 'Novice Challenger',
    minXp: 0,
    maxXp: 299,
    summary: 'Starting rank for every newly verified BoardBeacon player.',
    accentText: 'text-slate-300',
    badgeBg: 'bg-slate-500/15 border-slate-500/30',
  },
  {
    id: 'knight',
    title: 'Beacon Knight',
    minXp: 300,
    maxXp: 599,
    summary: 'Unlocked at 300 Total XP through daily puzzles and login streaks.',
    accentText: 'text-cyan-400',
    badgeBg: 'bg-cyan-500/15 border-cyan-500/30',
  },
  {
    id: 'tactical',
    title: 'Tactical Master',
    minXp: 600,
    maxXp: 999,
    summary: 'Unlocked at 600 Total XP for consistent tactical puzzle mastery.',
    accentText: 'text-amber-400',
    badgeBg: 'bg-amber-500/15 border-amber-500/30',
  },
  {
    id: 'grandmaster',
    title: 'Beacon Grandmaster',
    minXp: 1000,
    maxXp: null,
    summary: 'Highest rank title unlocked at 1,000+ Total XP (also awards Beacon Legend badge).',
    accentText: 'text-emerald-400',
    badgeBg: 'bg-emerald-500/15 border-emerald-500/30',
  },
];

export const STARTING_BONUS_XP = 120;

export function getRankProgress(points: number): {
  points: number;
  currentTier: RankTier;
  nextTier: RankTier | null;
  nextTierPoints: number;
  xpToNext: number;
  progressPercent: number;
} {
  const safePoints = Math.max(0, Math.round(points || 0));
  const currentTier =
    safePoints >= 1000
      ? RANK_TIERS[3]
      : safePoints >= 600
      ? RANK_TIERS[2]
      : safePoints >= 300
      ? RANK_TIERS[1]
      : RANK_TIERS[0];

  const currentIdx = RANK_TIERS.findIndex((t) => t.id === currentTier.id);
  const nextTier = currentIdx < RANK_TIERS.length - 1 ? RANK_TIERS[currentIdx + 1] : null;
  const nextTierPoints = nextTier ? nextTier.minXp : 1000;
  const xpToNext = nextTier ? Math.max(0, nextTier.minXp - safePoints) : 0;
  const progressPercent = Math.min(100, Math.round((safePoints / nextTierPoints) * 100));

  return {
    points: safePoints,
    currentTier,
    nextTier,
    nextTierPoints,
    xpToNext,
    progressPercent,
  };
}
