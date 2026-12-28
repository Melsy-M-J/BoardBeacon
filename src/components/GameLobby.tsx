import React, { useState, useEffect, useRef, useContext } from 'react';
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
  Bot,
  Zap,
  Shield,
  Brain,
  Check,
  ChevronDown,
} from 'lucide-react';

interface GameLobbyProps {
  games: Game[];
  onSelectGame: (gameId: GameId) => void;
  onOpenChallenges?: () => void;
  onOpenTournaments?: () => void;
  onSelectChallenge?: (challenge: DailyChallenge) => void;
  onOpenMatches?: () => void;
  aiDifficulty?: AIDifficulty;
  onSetAiDifficulty?: (d: AIDifficulty) => void;
}

export const GameLobby: React.FC<GameLobbyProps> = ({
  games,
  onSelectGame,
  onOpenChallenges,
  onOpenTournaments,
  onSelectChallenge,
  onOpenMatches,
  aiDifficulty = 'Medium',
  onSetAiDifficulty,
}) => {
  const { user } = useContext(AuthContext);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  const todayChallenge = getTodayChallenge();
  const isTodaySolved = user.completedChallengeIds?.includes(todayChallenge.id);
  const featuredTournament = getDailyTournaments()[2];

  const handleDailyChallengeClick = () => {
    if (!isTodaySolved && onSelectChallenge) {
      onSelectChallenge(todayChallenge);
    } else if (onOpenChallenges) {
      onOpenChallenges();
    }
  };

  const categories = ['All', 'Strategy', 'Classic', 'Puzzle'];

  const DIFFICULTY_OPTIONS: Array<{
    id: AIDifficulty;
    name: string;
    tag: string;
    lookahead: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
    borderActive: string;
    badgeStyle: string;
  }> = [
    {
      id: 'Easy',
      name: 'Easy',
      tag: 'Casual',
      lookahead: '1-ply shallow',
      description: 'Relaxed play with random moves and forgiving blunders. Ideal for warmups.',
      icon: Sparkles,
      accentColor: 'text-emerald-400',
      borderActive: 'border-emerald-500/70 bg-emerald-500/10 ring-1 ring-emerald-500/40',
      badgeStyle: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    },
    {
      id: 'Medium',
      name: 'Medium',
      tag: 'Tactical',
      lookahead: '2-ply standard',
      description: 'Balanced opponent that blocks immediate wins and seizes obvious opportunities.',
      icon: Shield,
      accentColor: 'text-cyan-400',
      borderActive: 'border-cyan-500/70 bg-cyan-500/10 ring-1 ring-cyan-500/40',
      badgeStyle: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    },
    {
      id: 'Hard',
      name: 'Hard',
      tag: 'Advanced',
      lookahead: '3-ply lookahead',
      description: 'Aggressive heuristics, center-board control, piece protection, and proactive traps.',
      icon: Flame,
      accentColor: 'text-amber-400',
      borderActive: 'border-amber-500/70 bg-amber-500/10 ring-1 ring-amber-500/40',
      badgeStyle: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    },
    {
      id: 'Impossible',
      name: 'Impossible',
      tag: 'Grandmaster',
      lookahead: 'Full Minimax search',
      description: 'Exhaustive minimax calculation. Flawless defensive and offensive optimality.',
      icon: Zap,
      accentColor: 'text-rose-400',
      borderActive: 'border-rose-500/80 bg-rose-500/15 ring-2 ring-rose-500/50 shadow-lg shadow-rose-500/20',
      badgeStyle: 'bg-rose-500/25 text-rose-300 border-rose-500/60 shadow-sm shadow-rose-500/30',
    },
  ];

  const currentOption = DIFFICULTY_OPTIONS.find((d) => d.id === aiDifficulty) || DIFFICULTY_OPTIONS[1];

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
    <div className="w-full flex flex-col gap-6 sm:gap-8 pb-12">
      {/* Daily Challenge Highlight Banner */}
      {onOpenChallenges && (
        <div
          onClick={handleDailyChallengeClick}
          className="relative overflow-hidden rounded-3xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] p-4 sm:p-5 shadow-xl hover:border-amber-400/80 transition-all cursor-pointer group flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform shadow-md">
              <Flame className="w-6 h-6 fill-current animate-pulse text-orange-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  Daily Challenge Available
                </span>
                <span className="text-[10px] font-mono text-[var(--theme-text-secondary)]">
                  {todayChallenge.dayOfWeek}
                </span>
                {isTodaySolved && (
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.2 rounded font-bold uppercase border border-emerald-500/40 flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Solved
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[var(--theme-text-primary)] group-hover:text-amber-300 transition-colors">
                {todayChallenge.title}
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5 line-clamp-1">
                {todayChallenge.objective}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] opacity-70 block">Reward</span>
              <span className="text-xs font-bold text-amber-400 font-mono">
                +{todayChallenge.points} XP {todayChallenge.badgeReward ? '· Badge' : ''}
              </span>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDailyChallengeClick();
              }}
              className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md transition-transform active:scale-95 cursor-pointer ${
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

      {/* Daily Tournaments Quick Entry */}
      {onOpenTournaments && (
        <div
          onClick={onOpenTournaments}
          style={{
            backgroundColor: 'var(--theme-surface-card)',
            borderColor: 'var(--theme-border-hairline)',
          }}
          className="rounded-2xl border p-4 sm:p-5 hover:border-[var(--theme-accent-primary)]/70 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[var(--theme-accent-primary)]/15 border border-[var(--theme-accent-primary)]/30 text-[var(--theme-accent-primary)] flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-[var(--theme-text-secondary)]">
                Daily Tournaments · 3 active brackets · AI &amp; Community
              </div>
              <h3 className="text-base font-bold text-[var(--theme-text-primary)] truncate">
                {featuredTournament.title} ({featuredTournament.gameName})
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-3 justify-between sm:justify-end shrink-0">
            <div className="text-right">
              <span className="text-[11px] text-[var(--theme-text-secondary)] block">Top Prize</span>
              <span className="text-xs font-bold font-mono tabular-nums text-yellow-400">
                +{featuredTournament.championBonusCoins} coins · Badges
              </span>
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
              className="px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <span>Enter Hub</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* AI Difficulty Level Selector Section */}
      <div
        ref={dropdownRef}
        className="relative rounded-3xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] p-5 sm:p-6 shadow-xl flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--theme-border-hairline)] pb-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--theme-accent-primary)]/20 text-[var(--theme-accent-primary)] border border-[var(--theme-accent-primary)]/40 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-[var(--theme-text-primary)]">
                  AI Opponent Difficulty Selector
                </h3>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[var(--theme-bg-canvas)]/80 text-[var(--theme-accent-primary)] border border-[var(--theme-border-hairline)]">
                  Live AI Logic Parameter
                </span>
              </div>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                Sets the evaluation depth, tactical heuristics, and minimax lookahead before launching any match.
              </p>
            </div>
          </div>

          {/* Interactive Dropdown Trigger */}
          <div className="relative flex-shrink-0 self-start sm:self-auto z-30">
            <button
              type="button"
              id="ai-difficulty-dropdown-trigger"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={isDropdownOpen}
              className="flex items-center gap-3 bg-[var(--theme-bg-canvas)]/80 hover:bg-[var(--theme-bg-canvas)] px-3.5 py-2 rounded-2xl border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/50 transition-all cursor-pointer shadow-sm group select-none"
            >
              <div className="flex flex-col items-start text-left">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--theme-text-secondary)] opacity-70">
                  AI Difficulty Dropdown
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <currentOption.icon className={`w-3.5 h-3.5 ${currentOption.accentColor}`} />
                  <span className="text-xs font-black uppercase text-[var(--theme-text-primary)]">
                    {aiDifficulty}
                  </span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${currentOption.badgeStyle}`}>
                    {currentOption.tag}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--theme-border-hairline)]">
                <span className="text-[11px] font-bold text-[var(--theme-accent-primary)] hidden sm:inline">
                  {isDropdownOpen ? 'Hide' : 'Change'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[var(--theme-text-secondary)] group-hover:text-[var(--theme-text-primary)] transition-transform duration-200 ${
                    isDropdownOpen ? 'rotate-180 text-[var(--theme-accent-primary)]' : ''
                  }`}
                />
              </div>
            </button>
          </div>
        </div>

        {/* 4 Interactive Difficulty Cards Appearing From Dropdown */}
        {isDropdownOpen && (
          <div className="pt-3 border-t border-[var(--theme-border-hairline)] flex flex-col gap-3 animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="flex items-center justify-between text-xs text-[var(--theme-text-secondary)] px-1">
              <span className="font-semibold uppercase tracking-wider text-[10px]">
                Select AI Opponent Level
              </span>
              <span className="font-mono text-[10px] opacity-75">
                Click to set active logic parameter
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const isSelected = aiDifficulty === opt.id;
                const Icon = opt.icon;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onSetAiDifficulty?.(opt.id);
                    }}
                    className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between gap-2.5 transition-all cursor-pointer relative overflow-hidden group ${
                      isSelected
                        ? opt.borderActive
                        : 'bg-[var(--theme-bg-canvas)]/50 border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/40 hover:bg-[var(--theme-bg-canvas)]/80 text-[var(--theme-text-secondary)]'
                    }`}
                  >
                    {/* Active selection dot */}
                    {isSelected && (
                      <div className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[var(--theme-accent-primary)] text-slate-950 flex items-center justify-center shadow-md">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}

                    <div>
                      <div className="flex items-center gap-2">
                        <div
                          className={`p-1.5 rounded-xl border ${
                            isSelected
                              ? opt.badgeStyle
                              : 'bg-slate-800/60 border-slate-700/60 text-slate-400 group-hover:text-white'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-extrabold text-[var(--theme-text-primary)] block">
                            {opt.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--theme-text-secondary)] opacity-80 block">
                            {opt.tag} · {opt.lookahead}
                          </span>
                        </div>
                      </div>

                      <p className="text-[11px] text-[var(--theme-text-secondary)] mt-2 leading-relaxed">
                        {opt.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[var(--theme-border-hairline)] flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-[var(--theme-text-secondary)] opacity-70">
                        Logic Engine
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          isSelected ? opt.accentColor : 'text-[var(--theme-text-secondary)]'
                        }`}
                      >
                        {isSelected ? '● ACTIVE' : 'Select'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[var(--theme-surface-card)] rounded-xl border border-[var(--theme-border-hairline)] w-full sm:w-auto overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[var(--theme-accent-primary)] text-slate-950 shadow-md font-bold'
                  : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] hover:bg-[var(--theme-bg-canvas)]/40'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[var(--theme-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search games..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-xl pl-9 pr-4 py-2 text-xs text-[var(--theme-text-primary)] placeholder-[var(--theme-text-secondary)] focus:outline-none focus:border-[var(--theme-accent-primary)]/70 transition-colors"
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
          No games found matching "{searchQuery}".
        </div>
      )}

      {/* Recent Match Activity (if any games were played) */}
      {user.recentGames && user.recentGames.length > 0 && (
        <div className="mt-4 bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-2xl p-5 flex flex-col gap-3">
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
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[var(--theme-text-primary)] text-xs">
                      {match.gameName}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded uppercase ${
                        match.result === 'win'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : match.result === 'loss'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-700/40 text-[var(--theme-text-secondary)]'
                      }`}
                    >
                      {match.result}
                    </span>
                    {match.difficulty && (
                      <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-slate-800/80 text-[var(--theme-accent-primary)] border border-slate-700/60 font-semibold">
                        AI: {match.difficulty}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5 block">
                    {match.turns} moves · {match.durationSeconds}s duration
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[var(--theme-accent-primary)] font-medium">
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
