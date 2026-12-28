import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { GameId, MatchHistoryEntry } from '../types';
import { fetchUserMatches } from '../services/firestoreService';
import { ArrowLeft, ArrowUpDown, ChevronDown, ChevronUp, History, Play, Search } from 'lucide-react';
import { PaginationControls } from './PaginationControls';

interface MatchHistoryPageProps {
  onBack: () => void;
  onSelectGame: (gameId: GameId) => void;
}

type ResultFilter = 'all' | 'win' | 'loss' | 'draw';
type SortOption =
  | 'date-desc'
  | 'date-asc'
  | 'turns-desc'
  | 'turns-asc'
  | 'duration-desc'
  | 'duration-asc';

function formatMatchDateTime(timestamp: number): string {
  try {
    const d = new Date(timestamp);
    const datePart = d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const timePart = d.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${datePart} · ${timePart}`;
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export const MatchHistoryPage: React.FC<MatchHistoryPageProps> = ({
  onBack,
  onSelectGame,
}) => {
  const { user, firebaseUser } = useContext(AuthContext);
  const { currentTheme } = useContext(ThemeContext);
  const [cloudMatches, setCloudMatches] = useState<MatchHistoryEntry[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [gameFilter, setGameFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [expandedMatchIds, setExpandedMatchIds] = useState<Record<string, boolean>>({});
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const loadMatches = useCallback(async () => {
    if (!firebaseUser?.uid) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const records = await fetchUserMatches(firebaseUser.uid);
      setCloudMatches(records);
    } catch {
      setLoadError('Could not load extended match archive from the database. Showing recent matches.');
    } finally {
      setIsLoading(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  const allMatches = useMemo(() => {
    const map = new Map<string, MatchHistoryEntry>();
    for (const m of user.recentGames || []) {
      map.set(m.id, m);
    }
    if (cloudMatches) {
      for (const m of cloudMatches) {
        map.set(m.id, m);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.date - a.date);
  }, [user.recentGames, cloudMatches]);

  const gameOptions = useMemo(() => {
    const names = new Set<string>();
    for (const m of allMatches) {
      if (m.gameName) names.add(m.gameName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allMatches]);

  const summary = useMemo(() => {
    const gStats = user.globalStats;
    const gPlayed = gStats?.gamesPlayed || 0;
    if (gPlayed > 0) {
      const wins = gStats.gamesWon || 0;
      const losses = gStats.gamesLost || 0;
      const draws = gStats.gamesDrawn || 0;
      const winRate = Math.round((wins / gPlayed) * 100);
      return { total: gPlayed, wins, losses, draws, winRate };
    }

    let wins = 0;
    let losses = 0;
    let draws = 0;
    for (const m of allMatches) {
      if (m.result === 'win') wins += 1;
      else if (m.result === 'loss') losses += 1;
      else draws += 1;
    }
    const total = allMatches.length;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
    return { total, wins, losses, draws, winRate };
  }, [user.globalStats, allMatches]);

  const displayedMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allMatches.filter((m) => {
      if (resultFilter !== 'all' && m.result !== resultFilter) return false;
      if (gameFilter !== 'all' && m.gameName !== gameFilter) return false;
      if (q) {
        const haystack = `${m.gameName} ${m.result} ${m.difficulty || ''} ${(m.moveHistorySummary || []).join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'date-asc':
          return a.date - b.date;
        case 'turns-desc':
          return b.turns - a.turns || b.date - a.date;
        case 'turns-asc':
          return a.turns - b.turns || b.date - a.date;
        case 'duration-desc':
          return b.durationSeconds - a.durationSeconds || b.date - a.date;
        case 'duration-asc':
          return a.durationSeconds - b.durationSeconds || b.date - a.date;
        case 'date-desc':
        default:
          return b.date - a.date;
      }
    });
  }, [allMatches, resultFilter, gameFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(displayedMatches.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedMatches = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedMatches.slice(start, start + pageSize);
  }, [displayedMatches, safePage, pageSize]);

  const toggleExpand = (id: string) => {
    setExpandedMatchIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetFilters = () => {
    setResultFilter('all');
    setGameFilter('all');
    setSearchQuery('');
    setSortBy('date-desc');
    setCurrentPage(1);
  };

  return (
    <div className="w-full flex flex-col gap-6 pb-12 animate-fade-in">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] flex items-center gap-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lobby</span>
        </button>

        <div className="text-right">
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--theme-text-primary)] tracking-tight">
            Previous Matches
          </h1>
          <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
            Review past games, outcomes, move counts, and recorded move logs
          </p>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--theme-border-hairline)]"
      >
        <div className="flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Total Matches
          </span>
          <span className="text-2xl font-bold text-[var(--theme-text-primary)] font-mono tabular-nums mt-0.5">
            {summary.total}
          </span>
          {summary.total > allMatches.length && (
            <span className="text-[10px] text-[var(--theme-text-secondary)] font-mono mt-0.5">
              {allMatches.length} in archive
            </span>
          )}
        </div>

        <div className="sm:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Wins
          </span>
          <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
            {summary.wins}
          </span>
        </div>

        <div className="pt-3 sm:pt-0 sm:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Losses / Draws
          </span>
          <span className="text-2xl font-bold text-[var(--theme-text-primary)] font-mono tabular-nums mt-0.5">
            {summary.losses} / {summary.draws}
          </span>
        </div>

        <div className="pt-3 sm:pt-0 sm:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Win Rate
          </span>
          <span className="text-2xl font-bold text-[var(--theme-accent-primary)] font-mono tabular-nums mt-0.5">
            {summary.winRate}%
          </span>
        </div>
      </div>

      {loadError && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadMatches()}
            className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter & Match List Container */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl overflow-hidden"
      >
        {/* Filter, Search & Sort Bar */}
        <div className="p-4 sm:px-6 border-b border-[var(--theme-border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Result Filter Tabs */}
            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="flex items-center gap-1 p-1 rounded-xl border"
            >
              {(
                [
                  { id: 'all', label: `All (${allMatches.length})` },
                  { id: 'win', label: 'Wins' },
                  { id: 'loss', label: 'Losses' },
                  { id: 'draw', label: 'Draws' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setResultFilter(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    resultFilter === tab.id
                      ? currentTheme.category === 'light'
                        ? 'bg-[var(--theme-accent-primary)] text-white'
                        : 'bg-[var(--theme-accent-primary)] text-slate-950'
                      : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Game Filter */}
            {gameOptions.length > 1 && (
              <select
                aria-label="Filter by game"
                value={gameFilter}
                onChange={(e) => {
                  setGameFilter(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                  colorScheme: currentTheme.category,
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none focus:border-[var(--theme-accent-primary)] cursor-pointer"
              >
                <option
                  value="all"
                  style={{
                    backgroundColor: 'var(--theme-surface-card)',
                    color: 'var(--theme-text-primary)',
                  }}
                >
                  All Games
                </option>
                {gameOptions.map((name) => (
                  <option
                    key={name}
                    value={name}
                    style={{
                      backgroundColor: 'var(--theme-surface-card)',
                      color: 'var(--theme-text-primary)',
                    }}
                  >
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative flex-1 sm:flex-initial sm:w-52">
              <Search className="w-3.5 h-3.5 text-[var(--theme-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search matches..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                  colorScheme: currentTheme.category,
                }}
                className="w-full border rounded-xl pl-8 pr-3 py-1.5 text-xs placeholder:text-[var(--theme-text-secondary)] focus:outline-none focus:border-[var(--theme-accent-primary)]"
              />
            </div>

            {/* Sort */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="matches-sort-select"
                className="text-xs font-medium text-[var(--theme-text-secondary)] flex items-center gap-1 whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>Sort</span>
              </label>
              <select
                id="matches-sort-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setCurrentPage(1);
                }}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                  colorScheme: currentTheme.category,
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none focus:border-[var(--theme-accent-primary)] cursor-pointer"
              >
                {[
                  { value: 'date-desc', label: 'Newest First' },
                  { value: 'date-asc', label: 'Oldest First' },
                  { value: 'turns-desc', label: 'Most Moves' },
                  { value: 'turns-asc', label: 'Fewest Moves' },
                  { value: 'duration-desc', label: 'Longest Duration' },
                  { value: 'duration-asc', label: 'Shortest Duration' },
                ].map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    style={{
                      backgroundColor: 'var(--theme-surface-card)',
                      color: 'var(--theme-text-primary)',
                    }}
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Loading indicator when fetching extended cloud history */}
        {isLoading && (
          <div className="px-6 py-2.5 border-b border-[var(--theme-border-hairline)] text-xs text-[var(--theme-text-secondary)]">
            Syncing full match history...
          </div>
        )}

        {/* Matches Rows */}
        {displayedMatches.length > 0 ? (
          <>
          <ul className="divide-y divide-[var(--theme-border-hairline)]">
            {paginatedMatches.map((match) => {
              const isExpanded = Boolean(expandedMatchIds[match.id]);
              const moveCount = match.moveHistorySummary?.length || 0;
              const resultColor =
                match.result === 'win'
                  ? 'text-emerald-400'
                  : match.result === 'loss'
                  ? 'text-rose-400'
                  : 'text-[var(--theme-text-secondary)]';
              const resultLabel =
                match.result === 'win' ? 'Win' : match.result === 'loss' ? 'Loss' : 'Draw';

              return (
                <li key={match.id} className="px-4 sm:px-6 py-4 hover:bg-white/[0.02] transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--theme-text-primary)]">
                          {match.gameName}
                        </span>
                        <span className={`text-xs font-bold uppercase tracking-wide ${resultColor}`}>
                          {resultLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--theme-text-secondary)] font-mono tabular-nums mt-1">
                        <span>{formatMatchDateTime(match.date)}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{match.turns} moves</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{formatDuration(match.durationSeconds)}</span>
                        {match.difficulty && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-sans">AI: {match.difficulty}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {moveCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(match.id)}
                          style={{
                            backgroundColor: 'var(--theme-bg-canvas)',
                            borderColor: 'var(--theme-border-hairline)',
                          }}
                          className="px-3 py-1.5 rounded-lg border hover:border-[var(--theme-accent-primary)] text-xs font-medium text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>Move Log ({moveCount})</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectGame(match.gameId)}
                        className={`px-3.5 py-1.5 rounded-lg bg-[var(--theme-accent-primary)] font-bold text-xs flex items-center gap-1.5 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          currentTheme.category === 'light' ? 'text-white' : 'text-slate-950'
                        }`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play Again</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded && match.moveHistorySummary && match.moveHistorySummary.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-[var(--theme-border-hairline)]">
                      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[var(--theme-text-secondary)] max-h-56 overflow-y-auto pr-1">
                        {match.moveHistorySummary.map((move, idx) => (
                          <li key={idx} className="truncate">
                            <span className="opacity-60 mr-1.5">{idx + 1}.</span>
                            <span>{move}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <PaginationControls
            currentPage={safePage}
            pageSize={pageSize}
            totalItems={displayedMatches.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="matches"
            selectId="matches-page-size-select"
          />
          </>
        ) : (
          <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
            <History className="w-9 h-9 text-[var(--theme-accent-primary)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--theme-text-primary)]">
                {allMatches.length === 0
                  ? 'No previous matches recorded yet'
                  : 'No matches fit these filters'}
              </h2>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-1 max-w-md mx-auto leading-relaxed">
                {allMatches.length === 0
                  ? 'Complete a board game match in the lobby to record your outcome, duration, and move log here.'
                  : 'Clear or adjust your search, game, or outcome filters to view all previous matches.'}
              </p>
            </div>
            {allMatches.length === 0 ? (
              <button
                type="button"
                onClick={onBack}
                className={`mt-1 px-4 py-2 rounded-xl bg-[var(--theme-accent-primary)] font-bold text-xs hover:brightness-110 transition-all cursor-pointer ${
                  currentTheme.category === 'light' ? 'text-white' : 'text-slate-950'
                }`}
              >
                Go to Game Lobby
              </button>
            ) : (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-1 px-4 py-2 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] font-semibold text-xs hover:border-[var(--theme-accent-primary)] transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MatchHistoryPage;
