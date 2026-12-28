import { DailyChallenge, Badge } from '../types/challenges';
import { generateDailyChallengeForDate } from './dailyPuzzleGenerator';

export const CHALLENGE_COMPLETION_COINS = 10;
export const BADGE_EARNED_COINS = 20;
export const ARCHIVE_UNLOCK_COST = 100;

export const ALL_BADGES: Badge[] = [
  {
    id: 'daily_starter',
    name: 'Daily Spark',
    description: 'Completed your first Daily Challenge on BoardBeacon.',
    icon: '⚡',
    rarity: 'Common',
  },
  {
    id: 'archive_scholar',
    name: 'Archive Explorer',
    description: 'Solved a previous-day puzzle from the Weekly Challenges Archive.',
    icon: '📜',
    rarity: 'Common',
  },
  {
    id: 'fork_master',
    name: 'Master of the Fork',
    description: 'Executed an unstoppable dual-threat fork in Tic-Tac-Toe.',
    icon: '🍴',
    rarity: 'Common',
  },
  {
    id: 'chess_tactician',
    name: 'Grandmaster Vision',
    description: 'Solved a tactical Chess Checkmate daily puzzle.',
    icon: '♟️',
    rarity: 'Rare',
  },
  {
    id: 'connect_genius',
    name: 'Four-Sight',
    description: 'Engineered a winning Connect Four disc drop in a Daily Challenge.',
    icon: '🎯',
    rarity: 'Rare',
  },
  {
    id: 'checker_hawk',
    name: 'Crown Reaper',
    description: 'Pulled off a multi-jump sequence to win a Checkers challenge.',
    icon: '🦅',
    rarity: 'Rare',
  },
  {
    id: 'sudoku_savant',
    name: 'Matrix Savant',
    description: 'Solved a Sudoku precision grid Daily Challenge.',
    icon: '🔢',
    rarity: 'Rare',
  },
  {
    id: 'memory_master',
    name: 'Memory Savant',
    description: 'Cleared a Memory Blitz Daily Challenge within the move limit.',
    icon: '🧠',
    rarity: 'Rare',
  },
  {
    id: 'hard_puzzle_victor',
    name: 'Crucible Solver',
    description: 'Conquered a Hard-difficulty Daily Challenge puzzle.',
    icon: '🛡️',
    rarity: 'Rare',
  },
  {
    id: 'streak_3',
    name: 'Triple Threat',
    description: 'Maintained a 3-day Daily Challenge completion streak.',
    icon: '🔥',
    rarity: 'Rare',
  },
  {
    id: 'challenge_collector_5',
    name: 'Puzzle Enthusiast',
    description: 'Completed 5 Daily Challenges across your BoardBeacon career.',
    icon: '🧩',
    rarity: 'Rare',
  },
  {
    id: 'streak_7',
    name: 'Weekly Champion',
    description: 'Conquered 7 Daily Challenges in a row without breaking streak.',
    icon: '👑',
    rarity: 'Epic',
  },
  {
    id: 'challenge_collector_10',
    name: 'Enigma Veteran',
    description: 'Completed 10 Daily Challenges across your BoardBeacon career.',
    icon: '🗝️',
    rarity: 'Epic',
  },
  {
    id: 'streak_14',
    name: 'Fortnight Tactician',
    description: 'Sustained a 14-day Daily Challenge streak without missing a beat.',
    icon: '☄️',
    rarity: 'Epic',
  },
  {
    id: 'puzzle_perfectionist',
    name: 'Beacon Legend',
    description: 'Accumulated over 1,000 XP across BoardBeacon challenges and matches.',
    icon: '🏆',
    rarity: 'Legendary',
  },
  {
    id: 'points_2500',
    name: 'Astral Sovereign',
    description: 'Reached 2,500+ total XP across challenges and daily play.',
    icon: '🌌',
    rarity: 'Legendary',
  },
  {
    id: 'streak_30',
    name: 'Eternal Flame',
    description: 'Held an extraordinary 30-day Daily Challenge streak.',
    icon: '💎',
    rarity: 'Legendary',
  },
  {
    id: 'tournament_contender',
    name: 'Bracket Contender',
    description: 'Entered your first Daily Tournament bracket on BoardBeacon.',
    icon: '🎟️',
    rarity: 'Common',
  },
  {
    id: 'tournament_finalist',
    name: "Finalist's Nerve",
    description: 'Reached the Championship Final in a Daily Tournament bracket.',
    icon: '⚔️',
    rarity: 'Rare',
  },
  {
    id: 'tournament_champion',
    name: 'Crown of the Day',
    description: 'Won a Daily Tournament bracket and claimed the daily trophy.',
    icon: '👑',
    rarity: 'Epic',
  },
  {
    id: 'tournament_giant_slayer',
    name: 'Giant Slayer',
    description: 'Conquered an 8-player Championship Daily Tournament bracket.',
    icon: '🛡️',
    rarity: 'Epic',
  },
  {
    id: 'tournament_grand_champion',
    name: 'Triple Crown',
    description: 'Won 3 Daily Tournament championships across your career.',
    icon: '🏅',
    rarity: 'Legendary',
  },
];

// Per-date memoization cache so repeated renders return the exact generated puzzle instantly
const CHALLENGE_CACHE = new Map<string, DailyChallenge>();

// Helper to get formatted date string YYYY-MM-DD
export function getTodayDateString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get deterministic, non-repeating challenge for a given Date (different game every consecutive day)
export function getChallengeForDate(dateObj: Date): DailyChallenge {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  const cached = CHALLENGE_CACHE.get(dateStr);
  if (cached) return cached;

  const generated = generateDailyChallengeForDate(dateObj, ALL_BADGES);
  CHALLENGE_CACHE.set(dateStr, generated);
  return generated;
}

// Get today's challenge
export function getTodayChallenge(): DailyChallenge {
  return getChallengeForDate(new Date());
}

// Get challenges for the current week (7 days)
export function getWeekChallenges(): DailyChallenge[] {
  const list: DailyChallenge[] = [];
  const today = new Date();

  // Get Monday of current week
  const currentDay = today.getDay(); // 0 is Sunday
  const diffToMonday = (currentDay + 6) % 7; // distance back to Monday
  const monday = new Date(today);
  monday.setDate(today.getDate() - diffToMonday);

  for (let i = 0; i < 7; i++) {
    const target = new Date(monday);
    target.setDate(monday.getDate() + i);
    list.push(getChallengeForDate(target));
  }

  return list;
}

// Format seconds into HH:MM:SS until tomorrow midnight
export function getTimeUntilNextChallenge(): { hours: number; minutes: number; seconds: number } {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const diffMs = tomorrow.getTime() - now.getTime();
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));

  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  return { hours, minutes, seconds };
}

export function evaluateChallengeMilestoneBadges(params: {
  completedCount: number;
  dailyStreak: number;
  bestDailyStreak?: number;
  points: number;
  existingBadgeIds: Set<string>;
}): Badge[] {
  const { completedCount, dailyStreak, bestDailyStreak = 0, points, existingBadgeIds } = params;
  const peakStreak = Math.max(dailyStreak, bestDailyStreak);
  const checks: Array<{ id: string; met: boolean }> = [
    { id: 'daily_starter', met: completedCount >= 1 },
    { id: 'challenge_collector_5', met: completedCount >= 5 },
    { id: 'challenge_collector_10', met: completedCount >= 10 },
    { id: 'streak_3', met: peakStreak >= 3 },
    { id: 'streak_7', met: peakStreak >= 7 },
    { id: 'streak_14', met: peakStreak >= 14 },
    { id: 'streak_30', met: peakStreak >= 30 },
    { id: 'puzzle_perfectionist', met: points >= 1000 },
    { id: 'points_2500', met: points >= 2500 },
  ];

  const unlocked: Badge[] = [];
  const now = Date.now();
  for (const check of checks) {
    if (check.met && !existingBadgeIds.has(check.id)) {
      const def = ALL_BADGES.find((b) => b.id === check.id);
      if (def) {
        unlocked.push({ ...def, unlockedAt: now });
        existingBadgeIds.add(check.id);
      }
    }
  }
  return unlocked;
}
