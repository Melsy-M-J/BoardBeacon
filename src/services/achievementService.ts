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
    id: 'versatile_champion',
    name: 'Versatile Champion',
    description: 'Prove your tactical breadth by winning matches in at least 3 distinct games.',
    icon: '🌟',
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
    category: 'Mastery',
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
