export type RankTierId =
  | 'novice'
  | 'apprentice'
  | 'knight'
  | 'strategist'
  | 'tactical'
  | 'commander'
  | 'champion'
  | 'grandmaster'
  | 'sovereign'
  | 'immortal';

export interface RankTier {
  id: RankTierId;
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
    maxXp: 199,
    summary: 'Starting rank for every newly verified BoardBeacon player.',
    accentText: 'text-slate-300',
    badgeBg: 'bg-slate-500/15 border-slate-500/30',
  },
  {
    id: 'apprentice',
    title: 'Board Apprentice',
    minXp: 200,
    maxXp: 399,
    summary: 'Unlocked at 200 Total XP after completing initial daily puzzles and logins.',
    accentText: 'text-sky-400',
    badgeBg: 'bg-sky-500/15 border-sky-500/30',
  },
  {
    id: 'knight',
    title: 'Beacon Knight',
    minXp: 400,
    maxXp: 699,
    summary: 'Unlocked at 400 Total XP through steady daily puzzles and login streaks.',
    accentText: 'text-cyan-400',
    badgeBg: 'bg-cyan-500/15 border-cyan-500/30',
  },
  {
    id: 'strategist',
    title: 'Field Strategist',
    minXp: 700,
    maxXp: 999,
    summary: 'Unlocked at 700 Total XP for sharpened foresight across multiple boards.',
    accentText: 'text-teal-400',
    badgeBg: 'bg-teal-500/15 border-teal-500/30',
  },
  {
    id: 'tactical',
    title: 'Tactical Master',
    minXp: 1000,
    maxXp: 1499,
    summary: 'Unlocked at 1,000 Total XP for tactical mastery (also awards Beacon Legend badge).',
    accentText: 'text-emerald-400',
    badgeBg: 'bg-emerald-500/15 border-emerald-500/30',
  },
  {
    id: 'commander',
    title: 'Citadel Commander',
    minXp: 1500,
    maxXp: 2199,
    summary: 'Unlocked at 1,500 Total XP through disciplined multi-week challenge streaks.',
    accentText: 'text-lime-400',
    badgeBg: 'bg-lime-500/15 border-lime-500/30',
  },
  {
    id: 'champion',
    title: 'Beacon Champion',
    minXp: 2200,
    maxXp: 2999,
    summary: 'Unlocked at 2,200 Total XP among dedicated tabletop competitors.',
    accentText: 'text-amber-400',
    badgeBg: 'bg-amber-500/15 border-amber-500/30',
  },
  {
    id: 'grandmaster',
    title: 'Beacon Grandmaster',
    minXp: 3000,
    maxXp: 4499,
    summary: 'Unlocked at 3,000 Total XP for enduring strategic dominance.',
    accentText: 'text-orange-400',
    badgeBg: 'bg-orange-500/15 border-orange-500/30',
  },
  {
    id: 'sovereign',
    title: 'Astral Sovereign',
    minXp: 4500,
    maxXp: 6999,
    summary: 'Unlocked at 4,500 Total XP for elite mastery across seasons of play.',
    accentText: 'text-purple-400',
    badgeBg: 'bg-purple-500/15 border-purple-500/30',
  },
  {
    id: 'immortal',
    title: 'Immortal Luminary',
    minXp: 7000,
    maxXp: null,
    summary: 'Apex rank title unlocked at 7,000+ Total XP — pinnacle of the BoardBeacon order.',
    accentText: 'text-rose-400',
    badgeBg: 'bg-rose-500/15 border-rose-500/30',
  },
];

export const STARTING_BONUS_XP = 120;

export function getRankProgress(points: number): {
  points: number;
  currentTier: RankTier;
  nextTier: RankTier | null;
  tierNumber: number;
  totalTiers: number;
  nextTierPoints: number;
  xpToNext: number;
  progressPercent: number;
} {
  const safePoints = Math.max(0, Math.round(points || 0));
  let currentIdx = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (safePoints >= RANK_TIERS[i].minXp) {
      currentIdx = i;
      break;
    }
  }

  const currentTier = RANK_TIERS[currentIdx];
  const nextTier = currentIdx < RANK_TIERS.length - 1 ? RANK_TIERS[currentIdx + 1] : null;
  const nextTierPoints = nextTier ? nextTier.minXp : currentTier.minXp;
  const xpToNext = nextTier ? Math.max(0, nextTier.minXp - safePoints) : 0;
  const progressPercent = nextTier
    ? Math.min(100, Math.round((safePoints / nextTierPoints) * 100))
    : 100;

  return {
    points: safePoints,
    currentTier,
    nextTier,
    tierNumber: currentIdx + 1,
    totalTiers: RANK_TIERS.length,
    nextTierPoints,
    xpToNext,
    progressPercent,
  };
}
