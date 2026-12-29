import React, { useState, useContext } from 'react';
import { Game, GameId, AIDifficulty, DailyChallenge } from '../types';
import GameCard from './GameCard';
import { AuthContext } from '../contexts/AuthContext';
import { getTodayChallenge } from '../services/challengeService';
import { getDailyTournaments } from '../services/tournamentService';
import {
  Search,
  History,
  Sparkles,
  Trophy,
  Play,
  CheckCircle2,
  Flame,
  ArrowRight,
  Zap,
  Shield,
  Shuffle,
  Users,
} from 'lucide-react';

interface GameLobbyProps {
  games: Game[];
  onSelectGame: (gameId: GameId) => void;
  onOpenChallenges?: () => void;
  onOpenTournaments?: () => void;
  onOpenFriends?: () => void;
  onSelectChallenge?: (challenge: DailyChallenge) => void;
  onOpenMatches?: () => void;
  aiDifficulty?: AIDifficulty;
  onSetAiDifficulty?: (d: AIDifficulty) => void;
}

const DIFFICULTY_OPTIONS: Array<{
  id: AIDifficulty;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
}> = [
  {
    id: 'Easy',
    label: 'Easy',
    hint: '1-ply casual AI',
    icon: Sparkles,
    activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  },
  {
    id: 'Medium',
    label: 'Medium',
    hint: '2-ply tactical AI',
    icon: Shield,
    activeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50',
  },
  {
    id: 'Hard',
    label: 'Hard',
    hint: '3-ply advanced AI',
    icon: Flame,
    activeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  },
  {
    id: 'Impossible',
    label: 'Impossible',
    hint: 'Full minimax search',
    icon: Zap,
    activeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
  },
];

export const GameLobby: React.FC<GameLobbyProps> = ({
  games,
  onSelectGame,
  onOpenChallenges,
  onOpenTournaments,
  onOpenFriends,
  onSelectChallenge,
  onOpenMatches,
  aiDifficulty = 'Medium',
  onSetAiDifficulty,
}) => {
  const { user } = useContext(AuthContext);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const todayChallenge = getTodayChallenge();
  const isTodaySolved = user.completedChallengeIds?.includes(todayChallenge.id);
  const featuredTournament = getDailyTournaments()[2];

  const lastPlayedMatch = user.recentGames?.[0] || null;
  const lastPlayedGame = lastPlayedMatch
    ? games.find((g) => g.id === lastPlayedMatch.gameId) || null
    : null;

  const handleDailyChallengeClick = () => {
    if (!isTodaySolved && onSelectChallenge) {
      onSelectChallenge(todayChallenge);
    } else if (onOpenChallenges) {
      onOpenChallenges();
    }
  };

  const handleRandomGame = () => {
    if (games.length === 0) return;
    const pool = games.filter((g) => !g.isComingSoon);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) onSelectGame(chosen.id);
  };

  const categories = ['All', 'Strategy', 'Classic', 'Puzzle'];

  const filteredGames = games.filter((game) => {
    const matchesSearch =
      game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      game.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat =
      selectedCategory === 'All' ||
      game.category === selectedCategory ||
      (selectedCategory === 'Strategy' && ['chess', 'checkers', 'connect-four', 'chomp'].includes(game.id)) ||
      (selectedCategory === 'Classic' && ['tic-tac-toe', 'snake-and-ladder', 'ludo'].includes(game.id)) ||
      (selectedCategory === 'Puzzle' && ['sudoku', 'memory-game', 'mahjong'].includes(game.id));
    return matchesSearch && matchesCat;
  });

  return (
    <div className="w-full flex flex-col gap-5 sm:gap-6 pb-12">
      {/* Daily Challenge Highlight Banner */}
      {onOpenChallenges && (
        <div
          onClick={handleDailyChallengeClick}
          className="relative overflow-hidden rounded-3xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] p-4 sm:p-5 shadow-xl hover:border-amber-400/80 transition-all cursor-pointer group flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform shadow-md">
              <Flame className="w-6 h-6 fill-current text-orange-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-semibold text-amber-400">Daily Challenge</span>
                <span aria-hidden="true" className="text-[var(--theme-text-muted)]">·</span>
                <span className="font-mono text-[var(--theme-text-secondary)]">
                  {todayChallenge.dayOfWeek}
                </span>
                {isTodaySolved && (
                  <>
                    <span aria-hidden="true" className="text-[var(--theme-text-muted)]">·</span>
                    <span className="text-emerald-300 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Solved
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[var(--theme-text-primary)] group-hover:text-amber-300 transition-colors truncate">
                {todayChallenge.title}
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5 line-clamp-1">
                {todayChallenge.objective}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end shrink-0">
            <div className="text-right">
              <span className="text-[11px] text-[var(--theme-text-secondary)] block">Reward</span>
              <span className="text-xs font-bold text-amber-400 font-mono tabular-nums">
                +{todayChallenge.points} XP{todayChallenge.badgeReward ? ' · Badge' : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDailyChallengeClick();
              }}
              className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md transition-transform active:scale-95 cursor-pointer whitespace-nowrap ${
                isTodaySolved
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20'
              }`}
            >
              <span>{isTodaySolved ? 'View Hub' : 'Play Puzzle'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Control Strip: Quick Play + AI Difficulty Segmented Picker */}
      <div className="rounded-2xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] p-3 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Compact AI Difficulty */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-[var(--theme-text-secondary)] mr-1 whitespace-nowrap">
            AI Level:
          </span>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--theme-bg-canvas)]/80 border border-[var(--theme-border-hairline)] overflow-x-auto max-w-full">
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = aiDifficulty === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.hint}
                  aria-pressed={active}
                  onClick={() => onSetAiDifficulty?.(opt.id)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? opt.activeClass
                      : 'border-transparent text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Play Actions: Resume Last + Random Game */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {lastPlayedGame && (
            <button
              type="button"
              onClick={() => onSelectGame(lastPlayedGame.id)}
              className="px-3 py-2 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/60 text-xs font-semibold text-[var(--theme-text-primary)] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={`Jump back into ${lastPlayedGame.name}`}
            >
              <Play className="w-3.5 h-3.5 fill-current text-[var(--theme-accent-primary)]" />
              <span>Resume {lastPlayedGame.name}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRandomGame}
            className="px-3 py-2 rounded-xl bg-[var(--theme-accent-primary)]/15 border border-[var(--theme-accent-primary)]/40 hover:bg-[var(--theme-accent-primary)]/25 text-xs font-semibold text-[var(--theme-accent-primary)] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Random Game</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Category Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[var(--theme-surface-card)] rounded-xl border border-[var(--theme-border-hairline)] w-full sm:w-auto overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[var(--theme-accent-primary)] text-slate-950 shadow-md font-bold'
                  : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] hover:bg-[var(--theme-bg-canvas)]/40'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Fixed Search Input (proper padding so icon never clips placeholder) */}
        <div className="relative w-full sm:w-72 min-w-0">
          <Search className="w-4 h-4 text-[var(--theme-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search games"
            placeholder="Search games..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-xl pl-10 pr-4 py-2 text-xs text-[var(--theme-text-primary)] placeholder:text-[var(--theme-text-secondary)] focus:outline-none focus:border-[var(--theme-accent-primary)]/70 transition-colors"
          />
        </div>
      </div>

      {/* Games Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {filteredGames.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            onSelect={onSelectGame}
            difficulty={aiDifficulty}
          />
        ))}
      </div>

      {filteredGames.length === 0 && (
        <div className="text-center py-12 text-slate-500 text-sm">
          No games found matching &ldquo;{searchQuery}&rdquo;.
        </div>
      )}

      {/* Friend Challenges & Daily Tournaments Quick Entry Row */}
      {(onOpenFriends || onOpenTournaments) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {onOpenFriends && (
            <div
              onClick={onOpenFriends}
              style={{
                backgroundColor: 'var(--theme-surface-card)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="rounded-2xl border p-4 sm:p-5 hover:border-[var(--theme-accent-primary)]/70 transition-colors cursor-pointer flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[var(--theme-accent-primary)]/15 border border-[var(--theme-accent-primary)]/30 text-[var(--theme-accent-primary)] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-[var(--theme-text-secondary)]">
                    Live 1v1 · Shareable Room Code
                  </div>
                  <h3 className="text-base font-bold text-[var(--theme-text-primary)] truncate">
                    Play with a Friend
                  </h3>
                  <p className="text-xs text-[var(--theme-text-secondary)] truncate">
                    Tic-Tac-Toe &amp; Connect Four
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenFriends();
                }}
                className="px-3.5 py-2 rounded-xl border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)] text-xs font-bold text-[var(--theme-text-primary)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Open Rooms</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {onOpenTournaments && (
            <div
              onClick={onOpenTournaments}
              style={{
                backgroundColor: 'var(--theme-surface-card)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="rounded-2xl border p-4 sm:p-5 hover:border-[var(--theme-accent-primary)]/70 transition-colors cursor-pointer flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-[var(--theme-text-secondary)]">
                    Daily Tournaments · 3 brackets
                  </div>
                  <h3 className="text-base font-bold text-[var(--theme-text-primary)] truncate">
                    {featuredTournament.title}
                  </h3>
                  <p className="text-xs font-mono tabular-nums text-yellow-400 truncate">
                    +{featuredTournament.championBonusCoins} coins · Exclusive Badges
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTournaments();
                }}
                style={{
                  backgroundColor: 'var(--theme-accent-primary)',
                  color: '#020617',
                }}
                className="px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Enter Hub</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Recent Match Activity (if any games were played) */}
      {user.recentGames && user.recentGames.length > 0 && (
        <div className="mt-2 bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--theme-accent-primary)]" />
              <span
                onClick={onOpenMatches}
                onKeyDown={(e) => {
                  if (onOpenMatches && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onOpenMatches();
                  }
                }}
                role={onOpenMatches ? 'button' : undefined}
                tabIndex={onOpenMatches ? 0 : undefined}
                title={onOpenMatches ? 'View all previous matches' : undefined}
                className={
                  onOpenMatches
                    ? 'cursor-pointer hover:text-[var(--theme-accent-primary)] hover:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-accent-primary)] rounded'
                    : undefined
                }
              >
                Recently Completed Matches
              </span>
            </h3>
            {(() => {
              const totalRecorded = Math.max(
                user.globalStats?.gamesPlayed || 0,
                user.recentGames.length
              );
              return onOpenMatches ? (
                <button
                  type="button"
                  onClick={onOpenMatches}
                  className="text-xs text-[var(--theme-text-secondary)] hover:text-[var(--theme-accent-primary)] transition-colors cursor-pointer"
                >
                  {totalRecorded} recorded · View all
                </button>
              ) : (
                <span className="text-xs text-[var(--theme-text-secondary)]">
                  {totalRecorded} recorded
                </span>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {user.recentGames.slice(0, 4).map((match) => (
              <div
                key={match.id}
                onClick={() => onSelectGame(match.gameId)}
                className="p-3 rounded-xl bg-[var(--theme-bg-canvas)]/70 border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/50 flex items-center justify-between cursor-pointer transition-all hover:bg-[var(--theme-bg-canvas)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[var(--theme-text-primary)] text-xs truncate">
                      {match.gameName}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        match.result === 'win'
                          ? 'text-emerald-400'
                          : match.result === 'loss'
                          ? 'text-rose-400'
                          : 'text-[var(--theme-text-secondary)]'
                      }`}
                    >
                      {match.result}
                    </span>
                    {match.difficulty && (
                      <span className="text-[11px] font-mono text-[var(--theme-text-secondary)]">
                        · {match.difficulty}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--theme-text-secondary)] mt-0.5 block">
                    {match.turns} moves · {match.durationSeconds}s
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[var(--theme-accent-primary)] font-medium shrink-0">
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default GameLobby;
