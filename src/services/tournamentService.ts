import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  serverTimestamp,
  getDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AIDifficulty,
  BracketMatch,
  BracketParticipant,
  DailyTournamentConfig,
  GameId,
  TournamentBracketSize,
  TournamentBracketState,
  TournamentEntryDoc,
  TournamentMode,
  TournamentStatus,
  UserProfile,
} from '../types';
import { Badge } from '../types/challenges';
import { ALL_BADGES, getTodayDateString } from './challengeService';

export const TOURNAMENT_BADGE_IDS = [
  'tournament_contender',
  'tournament_finalist',
  'tournament_champion',
  'tournament_giant_slayer',
  'tournament_grand_champion',
] as const;

interface GameRotationItem {
  gameId: GameId;
  gameName: string;
  cupTitle: string;
  duelTitle: string;
  championshipTitle: string;
}

const TOURNAMENT_GAME_POOL: GameRotationItem[] = [
  {
    gameId: 'tic-tac-toe',
    gameName: 'Tic-Tac-Toe',
    cupTitle: 'Gridiron Sprint Cup',
    duelTitle: 'Three-in-a-Row Open',
    championshipTitle: 'Grand Grid Championship',
  },
  {
    gameId: 'connect-four',
    gameName: 'Connect Four',
    cupTitle: 'Disc Drop Showdown',
    duelTitle: 'Vertical Four Classic',
    championshipTitle: 'Beacon Four Championship',
  },
  {
    gameId: 'checkers',
    gameName: 'Checkers',
    cupTitle: 'Diagonal Crown Cup',
    duelTitle: 'Jump Tactics Invitational',
    championshipTitle: 'Royal Checkers Open',
  },
  {
    gameId: 'chess',
    gameName: 'Chess',
    cupTitle: 'Rapid Gambit Cup',
    duelTitle: 'Clubmaster Chess Series',
    championshipTitle: 'Beacon Chess Championship',
  },
  {
    gameId: 'chomp',
    gameName: 'Chomp',
    cupTitle: 'Poison Square Cup',
    duelTitle: 'Endgame Chomp Open',
    championshipTitle: 'Corner Trap Championship',
  },
  {
    gameId: 'ludo',
    gameName: 'Ludo',
    cupTitle: 'Home Stretch Cup',
    duelTitle: 'Four-Token Rally',
    championshipTitle: 'Crown Dice Championship',
  },
  {
    gameId: 'snake-and-ladder',
    gameName: 'Snakes & Ladders',
    cupTitle: 'Ladder Climb Cup',
    duelTitle: 'Centurion Climb Open',
    championshipTitle: 'Summit Board Championship',
  },
];

// Clearly labeled AI challenger roster for Solo AI brackets (never presented as real users)
const AI_OPPONENTS: Array<{ name: string; avatar: string }> = [
  { name: 'AI · Rook', avatar: '🤖' },
  { name: 'AI · Bishop', avatar: '♟️' },
  { name: 'AI · Knight', avatar: '🛡️' },
  { name: 'AI · Cipher', avatar: '⚙️' },
  { name: 'AI · Tempo', avatar: '⏱️' },
  { name: 'AI · Gambit', avatar: '🎲' },
  { name: 'AI · Meridian', avatar: '🧭' },
  { name: 'AI · Vanguard', avatar: '⚔️' },
  { name: 'AI · Bastion', avatar: '🏰' },
  { name: 'AI · Sentinel', avatar: '🎯' },
];

function hashDateSeed(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getRoundLabel(round: number, totalRounds: number): string {
  const remaining = totalRounds - round;
  if (remaining === 0) return 'Final';
  if (remaining === 1) return 'Semifinals';
  if (remaining === 2) return 'Quarterfinals';
  return `Round ${round}`;
}

export function getDailyTournaments(dateStr: string = getTodayDateString()): DailyTournamentConfig[] {
  const seed = hashDateSeed(`tournaments_${dateStr}`);
  const len = TOURNAMENT_GAME_POOL.length;
  const idxA = seed % len;
  const idxB = (seed + 2) % len;
  const idxC = (seed + 4) % len;

  const gameA = TOURNAMENT_GAME_POOL[idxA];
  const gameB = TOURNAMENT_GAME_POOL[idxB];
  const gameC = TOURNAMENT_GAME_POOL[idxC];

  return [
    {
      id: `tour_${dateStr}_cup`,
      date: dateStr,
      title: gameA.cupTitle,
      subtitle: 'Fast 4-player bracket — win 2 matches to claim the daily cup.',
      gameId: gameA.gameId,
      gameName: gameA.gameName,
      bracketSize: 4,
      difficultyLabel: 'Medium → Hard',
      roundDifficulties: ['Medium', 'Hard'],
      roundWinCoins: 15,
      roundWinXp: 60,
      championBonusCoins: 60,
      championBonusXp: 200,
      communityBonusCoins: 25,
      badgeRewardId: 'tournament_champion',
    },
    {
      id: `tour_${dateStr}_duel`,
      date: dateStr,
      title: gameB.duelTitle,
      subtitle: 'Tactical 4-player bracket scaled from Easy warmup to Hard finale.',
      gameId: gameB.gameId,
      gameName: gameB.gameName,
      bracketSize: 4,
      difficultyLabel: 'Easy → Hard',
      roundDifficulties: ['Easy', 'Hard'],
      roundWinCoins: 15,
      roundWinXp: 60,
      championBonusCoins: 55,
      championBonusXp: 180,
      communityBonusCoins: 25,
      badgeRewardId: 'tournament_finalist',
    },
    {
      id: `tour_${dateStr}_champ`,
      date: dateStr,
      title: gameC.championshipTitle,
      subtitle: 'Full 8-player knockout — survive Quarterfinals, Semis, and the Final.',
      gameId: gameC.gameId,
      gameName: gameC.gameName,
      bracketSize: 8,
      difficultyLabel: 'Medium → Impossible',
      roundDifficulties: ['Medium', 'Hard', 'Impossible'],
      roundWinCoins: 20,
      roundWinXp: 80,
      championBonusCoins: 120,
      championBonusXp: 350,
      communityBonusCoins: 35,
      badgeRewardId: 'tournament_giant_slayer',
    },
  ];
}

export function getTimeUntilNextReset(): string {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, next.getTime() - now.getTime());
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

export function buildTournamentBracket(params: {
  tournament: DailyTournamentConfig;
  mode: TournamentMode;
  user: UserProfile;
  communityEntrants?: TournamentEntryDoc[];
}): TournamentBracketState {
  const { tournament, mode, user, communityEntrants = [] } = params;
  const size: TournamentBracketSize = tournament.bracketSize;
  const totalRounds = size === 8 ? 3 : 2;
  const seed = hashDateSeed(`${tournament.id}_${user.id}_${mode}`);

  const userParticipant: BracketParticipant = {
    id: user.id,
    name: user.username || 'You',
    avatar: user.avatar || '🎲',
    isUser: true,
    isRealPlayer: true,
    seed: 1,
  };

  const opponents: BracketParticipant[] = [];

  if (mode === 'community') {
    // Seed real registered entrants (excluding current user) first
    const realOthers = communityEntrants
      .filter((e) => e.uid !== user.id)
      .sort((a, b) => b.score - a.score || b.wins - a.wins)
      .slice(0, size - 1);

    realOthers.forEach((entry, idx) => {
      opponents.push({
        id: entry.uid,
        name: entry.username,
        avatar: entry.avatar || '🎲',
        isUser: false,
        isRealPlayer: true,
        difficulty: tournament.roundDifficulties[Math.min(idx, tournament.roundDifficulties.length - 1)] || 'Medium',
        seed: idx + 2,
      });
    });
  }

  // Fill remaining slots clearly as AI challengers so every bracket is immediately playable
  const needed = size - 1 - opponents.length;
  for (let i = 0; i < needed; i++) {
    const ai = AI_OPPONENTS[(seed + i) % AI_OPPONENTS.length];
    const diffIdx = Math.min(
      i % tournament.roundDifficulties.length,
      tournament.roundDifficulties.length - 1
    );
    opponents.push({
      id: `ai_${seed}_${i}`,
      name: mode === 'community' ? `${ai.name} (Fill)` : ai.name,
      avatar: ai.avatar,
      isUser: false,
      isRealPlayer: false,
      difficulty: tournament.roundDifficulties[diffIdx] || 'Medium',
      seed: opponents.length + 2,
    });
  }

  const allSeeds = [userParticipant, ...opponents];
  const matches: BracketMatch[] = [];

  // Round 1 pairings (user always plays match 0 for clear focal progression)
  const r1Count = size / 2;
  for (let slot = 0; slot < r1Count; slot++) {
    const pA = slot === 0 ? allSeeds[0] : allSeeds[slot * 2];
    const pB = allSeeds[slot * 2 + 1] || allSeeds[1];
    const isUserMatch = Boolean(pA?.isUser || pB?.isUser);
    matches.push({
      id: `r1_m${slot}`,
      round: 1,
      slot,
      playerA: pA || null,
      playerB: pB || null,
      winnerId: null,
      status: isUserMatch ? 'ready' : 'pending',
      difficulty: tournament.roundDifficulties[0] || 'Medium',
    });
  }

  // Subsequent rounds
  for (let r = 2; r <= totalRounds; r++) {
    const count = size / Math.pow(2, r);
    const diff =
      tournament.roundDifficulties[Math.min(r - 1, tournament.roundDifficulties.length - 1)] ||
      'Hard';
    for (let slot = 0; slot < count; slot++) {
      matches.push({
        id: `r${r}_m${slot}`,
        round: r,
        slot,
        playerA: null,
        playerB: null,
        winnerId: null,
        status: 'pending',
        difficulty: diff,
      });
    }
  }

  return {
    tournamentId: tournament.id,
    mode,
    bracketSize: size,
    totalRounds,
    currentRound: 1,
    matches,
  };
}

export function parseBracketJson(raw: string): TournamentBracketState | null {
  try {
    const parsed = JSON.parse(raw) as TournamentBracketState;
    if (!parsed || !Array.isArray(parsed.matches) || !parsed.totalRounds) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function findActiveUserMatch(bracket: TournamentBracketState): BracketMatch | null {
  return (
    bracket.matches.find(
      (m) =>
        m.status === 'ready' &&
        (m.playerA?.isUser || m.playerB?.isUser) &&
        m.playerA &&
        m.playerB
    ) || null
  );
}

function advanceWinnerIntoNextRound(
  matches: BracketMatch[],
  completedMatch: BracketMatch,
  winner: BracketParticipant,
  totalRounds: number
): void {
  if (completedMatch.round >= totalRounds) return;
  const nextRound = completedMatch.round + 1;
  const nextSlot = Math.floor(completedMatch.slot / 2);
  const nextMatch = matches.find((m) => m.round === nextRound && m.slot === nextSlot);
  if (!nextMatch) return;

  if (completedMatch.slot % 2 === 0) {
    nextMatch.playerA = winner;
  } else {
    nextMatch.playerB = winner;
  }

  if (nextMatch.playerA && nextMatch.playerB && !nextMatch.winnerId) {
    nextMatch.status = 'ready';
  }
}

function pickSimulatedWinner(
  m: BracketMatch,
  seed: number
): BracketParticipant | null {
  if (!m.playerA && !m.playerB) return null;
  if (!m.playerA) return m.playerB;
  if (!m.playerB) return m.playerA;
  // Slight preference for real players when simulating background pairings
  const biasA = m.playerA.isRealPlayer ? 0.58 : 0.5;
  const roll = ((seed + m.round * 31 + m.slot * 17) % 100) / 100;
  return roll < biasA ? m.playerA : m.playerB;
}

export function resolveBracketMatch(params: {
  bracket: TournamentBracketState;
  tournament: DailyTournamentConfig;
  matchId: string;
  userResult: 'win' | 'loss' | 'draw';
  turns: number;
  durationSeconds: number;
}): {
  updatedBracket: TournamentBracketState;
  status: TournamentStatus;
  roundReached: number;
  winsDelta: number;
  lossesDelta: number;
  drawsDelta: number;
  scoreDelta: number;
  coinsAwarded: number;
  xpAwarded: number;
  isChampion: boolean;
  reachedFinal: boolean;
  nextRoundLabel?: string;
} {
  const { bracket, tournament, matchId, userResult, turns, durationSeconds } = params;
  const clonedMatches: BracketMatch[] = bracket.matches.map((m) => ({
    ...m,
    playerA: m.playerA ? { ...m.playerA } : null,
    playerB: m.playerB ? { ...m.playerB } : null,
  }));

  const target = clonedMatches.find((m) => m.id === matchId);
  if (!target || !target.playerA || !target.playerB) {
    return {
      updatedBracket: bracket,
      status: 'active',
      roundReached: bracket.currentRound,
      winsDelta: 0,
      lossesDelta: 0,
      drawsDelta: 0,
      scoreDelta: 0,
      coinsAwarded: 0,
      xpAwarded: 0,
      isChampion: false,
      reachedFinal: false,
    };
  }

  const userPlayer = target.playerA.isUser ? target.playerA : target.playerB;
  const opponentPlayer = target.playerA.isUser ? target.playerB : target.playerA;

  if (userResult === 'draw') {
    target.scoreSummary = `Draw (${turns} turns) · Replay`;
    return {
      updatedBracket: {
        ...bracket,
        matches: clonedMatches,
      },
      status: 'active',
      roundReached: bracket.currentRound,
      winsDelta: 0,
      lossesDelta: 0,
      drawsDelta: 1,
      scoreDelta: 10,
      coinsAwarded: 0,
      xpAwarded: 5,
      isChampion: false,
      reachedFinal: target.round === bracket.totalRounds,
      nextRoundLabel: getRoundLabel(target.round, bracket.totalRounds),
    };
  }

  const userWon = userResult === 'win';
  const matchWinner = userWon ? userPlayer : opponentPlayer;
  target.winnerId = matchWinner.id;
  target.status = 'completed';
  target.scoreSummary = userWon
    ? `Won in ${turns}t · ${durationSeconds}s`
    : `Lost in ${turns}t`;

  advanceWinnerIntoNextRound(clonedMatches, target, matchWinner, bracket.totalRounds);

  // Resolve opposing non-user matches in the same round so the bracket advances visibly
  const simSeed = hashDateSeed(`${tournament.id}_${matchId}_${turns}_${durationSeconds}`);
  for (const m of clonedMatches) {
    if (
      m.round === target.round &&
      m.id !== target.id &&
      m.status !== 'completed' &&
      m.playerA &&
      m.playerB
    ) {
      const w = pickSimulatedWinner(m, simSeed);
      if (w) {
        m.winnerId = w.id;
        m.status = 'completed';
        m.scoreSummary = 'Advanced';
        advanceWinnerIntoNextRound(clonedMatches, m, w, bracket.totalRounds);
      }
    }
  }

  // If the user was eliminated, simulate the rest of the bracket to crown the tournament winner
  if (!userWon) {
    for (let r = target.round + 1; r <= bracket.totalRounds; r++) {
      for (const m of clonedMatches) {
        if (m.round === r && m.status !== 'completed' && m.playerA && m.playerB) {
          const w = pickSimulatedWinner(m, simSeed + r * 97);
          if (w) {
            m.winnerId = w.id;
            m.status = 'completed';
            m.scoreSummary = 'Finalized';
            advanceWinnerIntoNextRound(clonedMatches, m, w, bracket.totalRounds);
          }
        }
      }
    }
    return {
      updatedBracket: {
        ...bracket,
        currentRound: target.round,
        matches: clonedMatches,
      },
      status: 'eliminated',
      roundReached: target.round,
      winsDelta: 0,
      lossesDelta: 1,
      drawsDelta: 0,
      scoreDelta: 15,
      coinsAwarded: 0,
      xpAwarded: 15,
      isChampion: false,
      reachedFinal: target.round === bracket.totalRounds,
    };
  }

  const isChampion = target.round >= bracket.totalRounds;
  const nextRound = isChampion ? bracket.totalRounds : target.round + 1;
  const reachedFinal = isChampion || nextRound === bracket.totalRounds;

  const efficiencyBonus = Math.max(0, 40 - Math.min(40, turns));
  const modeBonusCoins = bracket.mode === 'community' ? tournament.communityBonusCoins : 0;
  const coinsAwarded =
    tournament.roundWinCoins +
    (isChampion ? tournament.championBonusCoins : 0) +
    modeBonusCoins;
  const xpAwarded =
    tournament.roundWinXp + (isChampion ? tournament.championBonusXp : 0);
  const scoreDelta = (target.round * 100) + efficiencyBonus + (isChampion ? 250 : 0);

  return {
    updatedBracket: {
      ...bracket,
      currentRound: nextRound,
      matches: clonedMatches,
    },
    status: isChampion ? 'champion' : 'active',
    roundReached: nextRound,
    winsDelta: 1,
    lossesDelta: 0,
    drawsDelta: 0,
    scoreDelta,
    coinsAwarded,
    xpAwarded,
    isChampion,
    reachedFinal,
    nextRoundLabel: isChampion ? undefined : getRoundLabel(nextRound, bracket.totalRounds),
  };
}

export function evaluateTournamentBadges(params: {
  existingBadges: Badge[];
  enteredTournament: boolean;
  reachedFinal: boolean;
  wonTournament: boolean;
  wonEightPlayer: boolean;
  totalChampionshipsWon: number;
}): Badge[] {
  const existingIds = new Set(params.existingBadges.map((b) => b.id));
  const newlyUnlocked: Badge[] = [];

  const maybeGrant = (badgeId: string) => {
    if (existingIds.has(badgeId)) return;
    const def = ALL_BADGES.find((b) => b.id === badgeId);
    if (!def) return;
    existingIds.add(badgeId);
    newlyUnlocked.push({ ...def, unlockedAt: Date.now() });
  };

  if (params.enteredTournament) maybeGrant('tournament_contender');
  if (params.reachedFinal) maybeGrant('tournament_finalist');
  if (params.wonTournament) maybeGrant('tournament_champion');
  if (params.wonEightPlayer) maybeGrant('tournament_giant_slayer');
  if (params.totalChampionshipsWon >= 3) maybeGrant('tournament_grand_champion');

  return newlyUnlocked;
}

export function getTournamentChampionshipCount(user: UserProfile): number {
  const txCount = (user.coinTransactions || []).filter(
    (tx) => tx.category === 'tournament' && tx.reason.includes('Champion')
  ).length;
  return txCount;
}

function hydrateEntry(data: Record<string, any>): TournamentEntryDoc {
  return {
    uid: String(data.uid || ''),
    tournamentId: String(data.tournamentId || ''),
    date: String(data.date || ''),
    gameId: String(data.gameId || 'tic-tac-toe') as GameId,
    mode: data.mode === 'community' ? 'community' : 'ai',
    username: String(data.username || 'Challenger').slice(0, 32),
    avatar: String(data.avatar || '🎲').slice(0, 16),
    bracketSize: data.bracketSize === 8 ? 8 : 4,
    roundReached: Math.max(1, Math.min(4, Number(data.roundReached) || 1)),
    wins: Math.max(0, Math.min(3, Number(data.wins) || 0)),
    losses: Math.max(0, Math.min(1, Number(data.losses) || 0)),
    draws: Math.max(0, Math.min(50, Number(data.draws) || 0)),
    score: Math.max(0, Math.min(10000, Number(data.score) || 0)),
    status:
      data.status === 'champion' || data.status === 'eliminated' ? data.status : 'active',
    bracketJson: String(data.bracketJson || ''),
    createdAt: typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : undefined,
    updatedAt: typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : undefined,
  };
}

export function subscribeToTournamentEntries(
  tournamentId: string,
  onUpdate: (entries: TournamentEntryDoc[]) => void
): Unsubscribe {
  const path = `tournaments/${tournamentId}/entries`;
  const q = query(collection(db, 'tournaments', tournamentId, 'entries'), where('tournamentId', '==', tournamentId));
  return onSnapshot(
    q,
    (snap) => {
      const entries = snap.docs
        .map((d) => hydrateEntry(d.data() as Record<string, any>))
        .sort((a, b) => {
          const rank = (s: TournamentStatus) => (s === 'champion' ? 3 : s === 'active' ? 2 : 1);
          return rank(b.status) - rank(a.status) || b.score - a.score || b.wins - a.wins;
        });
      onUpdate(entries);
    },
    (error) => {
      console.error('Tournament entries subscription error:', error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveTournamentEntry(
  uid: string,
  entry: Omit<TournamentEntryDoc, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `tournaments/${entry.tournamentId}/entries/${uid}`;
  const ref = doc(db, 'tournaments', entry.tournamentId, 'entries', uid);
  const serializedBracket = entry.bracketJson.slice(0, 12000);

  const sanitizedBase = {
    username: (entry.username || 'Challenger').trim().slice(0, 32) || 'Challenger',
    avatar: (entry.avatar || '🎲').trim().slice(0, 16) || '🎲',
    mode: entry.mode === 'community' ? 'community' : 'ai',
    roundReached: Math.max(1, Math.min(4, Math.round(entry.roundReached))),
    wins: Math.max(0, Math.min(3, Math.round(entry.wins))),
    losses: Math.max(0, Math.min(1, Math.round(entry.losses))),
    draws: Math.max(0, Math.min(50, Math.round(entry.draws))),
    score: Math.max(0, Math.min(10000, Math.round(entry.score))),
    status: entry.status,
    bracketJson: serializedBracket,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, sanitizedBase);
    } else {
      await setDoc(ref, {
        uid,
        tournamentId: entry.tournamentId,
        date: entry.date.slice(0, 20),
        gameId: String(entry.gameId).slice(0, 32),
        bracketSize: entry.bracketSize === 8 ? 8 : 4,
        ...sanitizedBase,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
