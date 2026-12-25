import { UserProfile } from '../types';
import { Badge } from '../types/challenges';

export interface GameAchievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
  category: 'Progression' | 'Skill' | 'Mastery';
  conditionText: string;
  targetValue: number;
  unit: string;
  evaluate: (user: UserProfile) => {
    current: number;
    max: number;
    isUnlocked: boolean;
  };
}

export const LOGIN_STREAK_BONUSES = [25, 35, 50, 65, 80, 100, 150] as const;

export function getLoginBonusForStreak(streakDay: number): number {
  const idx = Math.min(Math.max(1, streakDay), LOGIN_STREAK_BONUSES.length) - 1;
  return LOGIN_STREAK_BONUSES[idx];
}

export const GAME_ACHIEVEMENTS: GameAchievement[] = [
  {
    id: 'first_match',
    name: 'Opening Move',
    description: 'Complete your very first recorded match in any BoardBeacon game.',
    icon: '🎲',
    rarity: 'Common',
    category: 'Progression',
    conditionText: 'Play 1 match',
    targetValue: 1,
    unit: 'match',
    evaluate: (user) => {
      const played = user.globalStats?.gamesPlayed || 0;
      return {
        current: Math.min(1, played),
        max: 1,
        isUnlocked: played >= 1,
      };
    },
  },
  {
    id: 'first_win',
    name: 'First Win',
    description: 'Claim your very first victory in any game against the AI.',
    icon: '🏆',
    rarity: 'Common',
    category: 'Progression',
    conditionText: 'Win 1 match',
    targetValue: 1,
    unit: 'win',
    evaluate: (user) => {
      const wins = user.globalStats?.gamesWon || 0;
      return {
        current: Math.min(1, wins),
        max: 1,
        isUnlocked: wins >= 1,
      };
    },
  },
  {
    id: 'board_veteran',
    name: 'Board Veteran',
    description: 'Engage in battle across 10 total recorded matches in BoardBeacon.',
    icon: '⚔️',
    rarity: 'Common',
    category: 'Progression',
    conditionText: 'Play 10 matches',
    targetValue: 10,
    unit: 'matches',
    evaluate: (user) => {
      const played = user.globalStats?.gamesPlayed || 0;
      return {
        current: Math.min(10, played),
        max: 10,
        isUnlocked: played >= 10,
      };
    },
  },
  {
    id: 'seasoned_competitor',
    name: 'Seasoned Competitor',
    description: 'Play 25 total recorded matches across any BoardBeacon modes.',
    icon: '🛡️',
    rarity: 'Rare',
    category: 'Progression',
    conditionText: 'Play 25 matches',
    targetValue: 25,
    unit: 'matches',
    evaluate: (user) => {
      const played = user.globalStats?.gamesPlayed || 0;
      return {
        current: Math.min(25, played),
        max: 25,
        isUnlocked: played >= 25,
      };
    },
  },
  {
    id: 'arena_centurion',
    name: 'Arena Centurion',
    description: 'Log 50 total matches across your BoardBeacon tabletop career.',
    icon: '🏛️',
    rarity: 'Epic',
    category: 'Progression',
    conditionText: 'Play 50 matches',
    targetValue: 50,
    unit: 'matches',
    evaluate: (user) => {
      const played = user.globalStats?.gamesPlayed || 0;
      return {
        current: Math.min(50, played),
        max: 50,
        isUnlocked: played >= 50,
      };
    },
  },
  {
    id: 'login_streak_3',
    name: 'Daily Regular',
    description: 'Check in to BoardBeacon on 3 consecutive days to build momentum.',
    icon: '🗓️',
    rarity: 'Rare',
    category: 'Progression',
    conditionText: '3-day login streak',
    targetValue: 3,
    unit: 'days',
    evaluate: (user) => {
      const streak = Math.max(user.bestLoginStreak || 0, user.loginStreak || 0);
      return {
        current: Math.min(3, streak),
        max: 3,
        isUnlocked: streak >= 3,
      };
    },
  },
  {
    id: 'login_streak_7',
    name: 'Weekly Devotee',
    description: 'Visit BoardBeacon for 7 consecutive days to earn the maximum daily login bonus.',
    icon: '✨',
    rarity: 'Epic',
    category: 'Progression',
    conditionText: '7-day login streak',
    targetValue: 7,
    unit: 'days',
    evaluate: (user) => {
      const streak = Math.max(user.bestLoginStreak || 0, user.loginStreak || 0);
      return {
        current: Math.min(7, streak),
        max: 7,
        isUnlocked: streak >= 7,
      };
    },
  },
  {
    id: 'loyal_regular_15',
    name: 'Dedicated Patron',
    description: 'Check in to BoardBeacon across 15 total active days.',
    icon: '🌟',
    rarity: 'Epic',
    category: 'Progression',
    conditionText: '15 total login days',
    targetValue: 15,
    unit: 'days',
    evaluate: (user) => {
      const days = user.totalLoginDays || 0;
      return {
        current: Math.min(15, days),
        max: 15,
        isUnlocked: days >= 15,
      };
    },
  },
  {
    id: 'win_streak',
    name: 'Win Streak',
    description: 'Demonstrate consistency by securing 3 consecutive victories.',
    icon: '🔥',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Reach a 3-game win streak',
    targetValue: 3,
    unit: 'streak',
    evaluate: (user) => {
      const streak = Math.max(
        user.globalStats?.bestStreak || 0,
        user.globalStats?.winStreak || 0
      );
      return {
        current: Math.min(3, streak),
        max: 3,
        isUnlocked: streak >= 3,
      };
    },
  },
  {
    id: 'versatile_champion',
    name: 'Versatile Champion',
    description: 'Prove your tactical breadth by winning matches in at least 3 distinct games.',
    icon: '🎭',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win across 3 distinct games',
    targetValue: 3,
    unit: 'games',
    evaluate: (user) => {
      const statsList = user.stats ? Object.values(user.stats) : [];
      const gamesWonCount = statsList.filter(
        (s) => s && s.gamesWon > 0
      ).length;
      return {
        current: Math.min(3, gamesWonCount),
        max: 3,
        isUnlocked: gamesWonCount >= 3,
      };
    },
  },
  {
    id: 'all_rounder',
    name: 'All-Rounder',
    description: 'Claim victory in at least 6 different BoardBeacon games.',
    icon: '🧭',
    rarity: 'Epic',
    category: 'Skill',
    conditionText: 'Win across 6 distinct games',
    targetValue: 6,
    unit: 'games',
    evaluate: (user) => {
      const statsList = user.stats ? Object.values(user.stats) : [];
      const gamesWonCount = statsList.filter(
        (s) => s && s.gamesWon > 0
      ).length;
      return {
        current: Math.min(6, gamesWonCount),
        max: 6,
        isUnlocked: gamesWonCount >= 6,
      };
    },
  },
  {
    id: 'swift_victor',
    name: 'Speed Demon',
    description: 'Execute a lightning-fast triumph in 60 seconds or fewer.',
    icon: '⚡',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win a match under 60 seconds',
    targetValue: 1,
    unit: 'win',
    evaluate: (user) => {
      const hasQuickWin = Boolean(
        user.recentGames?.some(
          (g) => g.result === 'win' && g.durationSeconds > 0 && g.durationSeconds <= 60
        )
      );
      return {
        current: hasQuickWin ? 1 : 0,
        max: 1,
        isUnlocked: hasQuickWin,
      };
    },
  },
  {
    id: 'precision_finisher',
    name: 'Precision Finisher',
    description: 'Wrap up a victory in 10 moves or fewer with surgical efficiency.',
    icon: '🎯',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win in 10 moves or fewer',
    targetValue: 1,
    unit: 'win',
    evaluate: (user) => {
      const hasEfficientWin = Boolean(
        user.recentGames?.some(
          (g) => g.result === 'win' && g.turns > 0 && g.turns <= 10
        )
      );
      return {
        current: hasEfficientWin ? 1 : 0,
        max: 1,
        isUnlocked: hasEfficientWin,
      };
    },
  },
  {
    id: 'chess_victor',
    name: 'Royal Tactician',
    description: 'Outplay your opponent to secure 3 victories on the Chess board.',
    icon: '♟️',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win 3 Chess matches',
    targetValue: 3,
    unit: 'wins',
    evaluate: (user) => {
      const wins = user.stats?.chess?.gamesWon || 0;
      return {
        current: Math.min(3, wins),
        max: 3,
        isUnlocked: wins >= 3,
      };
    },
  },
  {
    id: 'checkers_victor',
    name: 'Diagonal Ace',
    description: 'Capture and crown your way to 3 victories in Checkers.',
    icon: '🔴',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win 3 Checkers matches',
    targetValue: 3,
    unit: 'wins',
    evaluate: (user) => {
      const wins = user.stats?.checkers?.gamesWon || 0;
      return {
        current: Math.min(3, wins),
        max: 3,
        isUnlocked: wins >= 3,
      };
    },
  },
  {
    id: 'puzzle_ace',
    name: 'Mind Sculptor',
    description: 'Secure 5 total wins across Sudoku, Memory Match, and Mahjong.',
    icon: '🧩',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win 5 puzzle/brain games',
    targetValue: 5,
    unit: 'wins',
    evaluate: (user) => {
      const wins =
        (user.stats?.sudoku?.gamesWon || 0) +
        (user.stats?.['memory-game']?.gamesWon || 0) +
        (user.stats?.mahjong?.gamesWon || 0);
      return {
        current: Math.min(5, wins),
        max: 5,
        isUnlocked: wins >= 5,
      };
    },
  },
  {
    id: 'master_strategist',
    name: 'Master Strategist',
    description: 'Outsmart and defeat an AI opponent on Hard or Impossible difficulty.',
    icon: '🧠',
    rarity: 'Epic',
    category: 'Mastery',
    conditionText: 'Win on Hard or Impossible',
    targetValue: 1,
    unit: 'win',
    evaluate: (user) => {
      const hasHardWin = Boolean(
        user.recentGames?.some(
          (g) =>
            g.result === 'win' &&
            (g.difficulty === 'Hard' || g.difficulty === 'Impossible')
        )
      );
      return {
        current: hasHardWin ? 1 : 0,
        max: 1,
        isUnlocked: hasHardWin,
      };
    },
  },
  {
    id: 'impossible_slayer',
    name: 'Impossible Slayer',
    description: 'Conquer the AI at its peak strength on Impossible difficulty.',
    icon: '🐉',
    rarity: 'Legendary',
    category: 'Mastery',
    conditionText: 'Win on Impossible difficulty',
    targetValue: 1,
    unit: 'win',
    evaluate: (user) => {
      const hasImpossibleWin = Boolean(
        user.recentGames?.some(
          (g) => g.result === 'win' && g.difficulty === 'Impossible'
        )
      );
      return {
        current: hasImpossibleWin ? 1 : 0,
        max: 1,
        isUnlocked: hasImpossibleWin,
      };
    },
  },
  {
    id: 'tactical_dominance',
    name: 'Dominator',
    description: 'Establish undisputed dominance by collecting 10 total AI match victories.',
    icon: '👑',
    rarity: 'Epic',
    category: 'Mastery',
    conditionText: 'Win 10 total matches',
    targetValue: 10,
    unit: 'wins',
    evaluate: (user) => {
      const wins = user.globalStats?.gamesWon || 0;
      return {
        current: Math.min(10, wins),
        max: 10,
        isUnlocked: wins >= 10,
      };
    },
  },
  {
    id: 'grand_champion',
    name: 'Grand Champion',
    description: 'Amass 25 total victories across all BoardBeacon arenas.',
    icon: '🏅',
    rarity: 'Epic',
    category: 'Mastery',
    conditionText: 'Win 25 total matches',
    targetValue: 25,
    unit: 'wins',
    evaluate: (user) => {
      const wins = user.globalStats?.gamesWon || 0;
      return {
        current: Math.min(25, wins),
        max: 25,
        isUnlocked: wins >= 25,
      };
    },
  },
  {
    id: 'unbroken_legend',
    name: 'Unbroken Legend',
    description: 'Achieve god-tier composure with an unstoppable streak of 5 consecutive wins.',
    icon: '💎',
    rarity: 'Legendary',
    category: 'Mastery',
    conditionText: 'Reach a 5-game win streak',
    targetValue: 5,
    unit: 'streak',
    evaluate: (user) => {
      const streak = Math.max(
        user.globalStats?.bestStreak || 0,
        user.globalStats?.winStreak || 0
      );
      return {
        current: Math.min(5, streak),
        max: 5,
        isUnlocked: streak >= 5,
      };
    },
  },
  {
    id: 'immortal_streak',
    name: 'Immortal Streak',
    description: 'String together 10 consecutive match victories without a single defeat.',
    icon: '☄️',
    rarity: 'Legendary',
    category: 'Mastery',
    conditionText: 'Reach a 10-game win streak',
    targetValue: 10,
    unit: 'streak',
    evaluate: (user) => {
      const streak = Math.max(
        user.globalStats?.bestStreak || 0,
        user.globalStats?.winStreak || 0
      );
      return {
        current: Math.min(10, streak),
        max: 10,
        isUnlocked: streak >= 10,
      };
    },
  },
  {
    id: 'chomp_strategist',
    name: 'Sweet Poison',
    description: 'Outsmart your opponent in Chomp and force them to take the poisoned corner.',
    icon: '🍫',
    rarity: 'Rare',
    category: 'Skill',
    conditionText: 'Win 1 Chomp match',
    targetValue: 1,
    unit: 'win',
    evaluate: (user) => {
      const wins = user.stats?.chomp?.gamesWon || 0;
      return {
        current: Math.min(1, wins),
        max: 1,
        isUnlocked: wins >= 1,
      };
    },
  },
  {
    id: 'grand_conqueror',
    name: 'Grand Conqueror',
    description: 'Achieve mastery across the entire library by winning in all 10 games.',
    icon: '🌍',
    rarity: 'Legendary',
    category: 'Mastery',
    conditionText: 'Win in all 10 games',
    targetValue: 10,
    unit: 'games',
    evaluate: (user) => {
      const entries = user.stats ? Object.entries(user.stats) : [];
      const gamesWonCount = entries.filter(
        ([gameId, s]) => gameId !== 'catan' && s && s.gamesWon > 0
      ).length;
      return {
        current: Math.min(10, gamesWonCount),
        max: 10,
        isUnlocked: gamesWonCount >= 10,
      };
    },
  },
];

export interface AchievementEvaluation {
  achievement: GameAchievement;
  current: number;
  max: number;
  isUnlocked: boolean;
  percentage: number;
  badge: Badge;
  unlockedAt?: number;
}

/**
 * Evaluates all game achievements against user profile / local storage game results.
 */
export function evaluateAllAchievements(user: UserProfile): {
  evaluations: AchievementEvaluation[];
  unlockedCount: number;
  totalCount: number;
  overallPercentage: number;
  newBadgesToUnlock: Badge[];
} {
  const currentUnlockedMap = new Map<string, Badge>();
  (user.unlockedBadges || []).forEach((b) => {
    currentUnlockedMap.set(b.id, b);
  });

  const newBadgesToUnlock: Badge[] = [];
  const evaluations: AchievementEvaluation[] = [];

  for (const ach of GAME_ACHIEVEMENTS) {
    const progress = ach.evaluate(user);
    const existing = currentUnlockedMap.get(ach.id);
    const isUnlocked = progress.isUnlocked || Boolean(existing);

    let unlockedAt = existing?.unlockedAt;
    if (progress.isUnlocked && !existing) {
      unlockedAt = Date.now();
      const newBadge: Badge = {
        id: ach.id,
        name: ach.name,
        description: ach.description,
        icon: ach.icon,
        rarity: ach.rarity,
        unlockedAt,
      };
      newBadgesToUnlock.push(newBadge);
    }

    const percentage = Math.min(
      100,
      Math.round((progress.current / Math.max(1, progress.max)) * 100)
    );

    evaluations.push({
      achievement: ach,
      current: progress.current,
      max: progress.max,
      isUnlocked,
      percentage: isUnlocked ? 100 : percentage,
      unlockedAt,
      badge: {
        id: ach.id,
        name: ach.name,
        description: ach.description,
        icon: ach.icon,
        rarity: ach.rarity,
        unlockedAt,
      },
    });
  }

  const unlockedCount = evaluations.filter((e) => e.isUnlocked).length;
  const totalCount = evaluations.length;
  const overallPercentage =
    totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  return {
    evaluations,
    unlockedCount,
    totalCount,
    overallPercentage,
    newBadgesToUnlock,
  };
}
