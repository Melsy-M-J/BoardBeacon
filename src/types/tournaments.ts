import { AIDifficulty, GameId } from '../types';
import { Badge } from './challenges';

export type TournamentMode = 'ai' | 'community';
export type TournamentStatus = 'active' | 'eliminated' | 'champion';
export type TournamentBracketSize = 4 | 8;

export interface DailyTournamentConfig {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  gameId: GameId;
  gameName: string;
  bracketSize: TournamentBracketSize;
  difficultyLabel: string;
  roundDifficulties: AIDifficulty[];
  roundWinCoins: number;
  roundWinXp: number;
  championBonusCoins: number;
  championBonusXp: number;
  communityBonusCoins: number;
  badgeRewardId: string;
}

export interface BracketParticipant {
  id: string;
  name: string;
  avatar: string;
  isUser: boolean;
  isRealPlayer?: boolean;
  difficulty?: AIDifficulty;
  seed: number;
}

export interface BracketMatch {
  id: string;
  round: number; // 1 = Quarterfinals (8-player) or Semifinals (4-player)
  slot: number;
  playerA: BracketParticipant | null;
  playerB: BracketParticipant | null;
  winnerId: string | null;
  status: 'pending' | 'ready' | 'completed';
  difficulty: AIDifficulty;
  scoreSummary?: string;
}

export interface TournamentBracketState {
  tournamentId: string;
  mode: TournamentMode;
  bracketSize: TournamentBracketSize;
  totalRounds: number;
  currentRound: number;
  matches: BracketMatch[];
}

export interface TournamentEntryDoc {
  uid: string;
  tournamentId: string;
  date: string;
  gameId: GameId;
  mode: TournamentMode;
  username: string;
  avatar: string;
  bracketSize: TournamentBracketSize;
  roundReached: number;
  wins: number;
  losses: number;
  draws: number;
  score: number;
  status: TournamentStatus;
  bracketJson: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ActiveTournamentMatch {
  tournament: DailyTournamentConfig;
  mode: TournamentMode;
  matchId: string;
  round: number;
  roundLabel: string;
  opponent: BracketParticipant;
  difficulty: AIDifficulty;
  boosted?: boolean;
}

export interface TournamentMatchOutcome {
  gameId?: GameId;
  tournamentTitle: string;
  roundLabel: string;
  opponentName: string;
  result: 'win' | 'loss' | 'draw';
  coinsAwarded: number;
  xpAwarded: number;
  newBadges: Badge[];
  tournamentStatus: TournamentStatus;
  nextRoundLabel?: string;
  isChampion: boolean;
  nextMatch?: ActiveTournamentMatch | null;
  updatedEntry?: Omit<TournamentEntryDoc, 'uid' | 'createdAt' | 'updatedAt'> | null;
}
