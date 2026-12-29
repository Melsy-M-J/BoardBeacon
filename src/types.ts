import React from 'react';
export * from './types/recorder';
export * from './types/challenges';
export * from './types/theme';
export * from './types/tournaments';
export * from './types/multiplayer';
import { Badge } from './types/challenges';
import { ThemeId } from './types/theme';

export type GameId =
  | 'tic-tac-toe'
  | 'connect-four'
  | 'checkers'
  | 'chess'
  | 'memory-game'
  | 'sudoku'
  | 'ludo'
  | 'snake-and-ladder'
  | 'mahjong'
  | 'catan'
  | 'chomp';

export type AIDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Impossible';

export interface GameComponentProps {
  onBackToLobby: () => void;
  gameName: string;
  difficulty?: AIDifficulty;
}

export interface Game {
  id: GameId;
  name: string;
  description: string;
  category?: 'Strategy' | 'Classic' | 'Puzzle' | 'Casual';
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  players?: string;
  component: React.ComponentType<GameComponentProps>;
  icon: React.ComponentType<{ className?: string }>;
  isComingSoon?: boolean;
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  gamesDrawn: number;
  winStreak: number;
  bestStreak: number;
}

export interface UserAccountDetails {
  uid: string;
  email: string;
  role: 'player';
  authProvider: 'password' | 'google';
  emailVerified: boolean;
}

export interface LeaderboardPlayer {
  uid: string;
  username: string;
  avatar: string;
  points: number;
  gamesPlayed: number;
  gamesWon: number;
  bestStreak: number;
  isPublic: boolean;
}

export interface CoinTransaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  reason: string;
  category: 'challenge' | 'badge' | 'archive_unlock' | 'referral' | 'tournament' | 'shop_purchase';
  timestamp: number;
}

export interface ReferralRecord {
  referredUid: string;
  referredName: string;
  referrerUid: string;
  code: string;
  referrerCoins: number;
  referredCoins: number;
  referrerClaimed: boolean;
  createdAt: number;
}

export interface XpTransaction {
  id: string;
  amount: number;
  reason: string;
  category: 'challenge' | 'daily_login' | 'welcome_bonus' | 'match' | 'tournament';
  timestamp: number;
}

export interface MatchHistoryEntry {
  id: string;
  gameId: GameId;
  gameName: string;
  date: number;
  result: 'win' | 'loss' | 'draw';
  turns: number;
  durationSeconds: number;
  difficulty?: AIDifficulty;
  moveHistorySummary?: string[];
}

export interface UserProfile {
  id: string;
  username: string;
  email?: string;
  role?: 'player';
  authProvider?: 'password' | 'google';
  emailVerified?: boolean;
  avatar: string;
  soundEnabled: boolean;
  theme?: ThemeId;
  aiDifficulty?: AIDifficulty;
  seenGuideIds?: string[];
  points: number;
  coins: number;
  dailyStreak: number;
  bestDailyStreak?: number;
  lastChallengeDate?: string;
  streakActivityDates?: string[];
  loginStreak?: number;
  bestLoginStreak?: number;
  lastLoginDate?: string;
  totalLoginDays?: number;
  lastLoginBonus?: {
    date: string;
    pointsAwarded: number;
    streakDay: number;
  };
  completedChallengeIds: string[];
  unlockedChallengeIds: string[];
  coinTransactions: CoinTransaction[];
  xpTransactions?: XpTransaction[];
  unlockedBadges: Badge[];
  stats: Record<GameId, UserStats>;
  globalStats: UserStats;
  recentGames: MatchHistoryEntry[];
  ownedThemes?: ThemeId[];
  ownedAvatars?: string[];
  streakFreezes?: number;
  hintTokens?: number;
  tournamentBoosts?: number;
}

