import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { fetchLeaderboard } from '../services/firestoreService';
import { getRankProgress } from '../services/xpService';
import { ArrowLeft, Trophy, Medal, Award, Flame } from 'lucide-react';
import { PaginationControls } from './PaginationControls';

interface LeaderboardProps {
  onBack: () => void;
}

interface RankedRow {
  id: string;
  rank: number;
  name: string;
  wins: number;
  winRate: number;
  streak: number;
  avatar: string;
  points: number;
  isCurrent?: boolean;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ onBack }) => {
  const { user } = useContext(AuthContext);
  const [cloudPlayers, setCloudPlayers] = useState<RankedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    let active = true;
    fetchLeaderboard()
      .then((entries) => {
        if (!active) return;
        const rows: RankedRow[] = entries.map((e) => ({
          id: e.uid,
          rank: 0,
          name: e.username,
          wins: e.gamesWon,
          winRate:
            e.gamesPlayed > 0 ? Math.round((e.gamesWon / e.gamesPlayed) * 100) : 0,
          streak: e.bestStreak,
          avatar: e.avatar || '🎲',
          points: e.points,
          isCurrent: e.uid === user.id,
        }));
        setCloudPlayers(rows);
      })
      .catch((err) => {
        console.error('Failed to fetch leaderboard:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  const currentUserRow: RankedRow = {
    id: user.id,
    rank: 0,
    name: user.username,
    wins: user.globalStats.gamesWon,
    winRate:
      user.globalStats.gamesPlayed > 0
        ? Math.round((user.globalStats.gamesWon / user.globalStats.gamesPlayed) * 100)
        : 0,
    streak: user.globalStats.bestStreak,
    avatar: user.avatar || '🎲',
    points: user.points || 0,
    isCurrent: true,
  };

  // Merge live user row with cloud players (and benchmark rivals if few players registered yet)
  const mergedMap = new Map<string, RankedRow>();
  cloudPlayers.forEach((p) => mergedMap.set(p.id, p));
  mergedMap.set(user.id, currentUserRow);

  const fallbackRivals: RankedRow[] = [
    { id: 'npc_kai', rank: 0, name: 'Grandmaster Kai', wins: 42, winRate: 88, streak: 12, avatar: '👑', points: 2400 },
    { id: 'npc_nova', rank: 0, name: 'TacticsNova', wins: 35, winRate: 79, streak: 8, avatar: '⚡', points: 1850 },
    { id: 'npc_bishop', rank: 0, name: 'BishopCheck', wins: 18, winRate: 64, streak: 4, avatar: '♟️', points: 920 },
  ];

  const combined = Array.from(mergedMap.values());
  if (combined.length < 4) {
    fallbackRivals.forEach((r) => {
      if (!mergedMap.has(r.id)) combined.push(r);
    });
  }

  const players = combined
    .sort((a, b) => b.wins - a.wins || b.points - a.points)
    .map((p, idx) => ({ ...p, rank: idx + 1 }));

  const totalPages = Math.max(1, Math.ceil(players.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPlayers = players.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="w-full flex flex-col gap-6 animate-fade-in pb-12">
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="px-3.5 py-2 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] hover:border-[var(--theme-accent-primary)]/60 flex items-center gap-2 text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lobby</span>
        </button>
        <h1 className="text-lg font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-400" />
          <span>Beacon Leaderboard</span>
        </h1>
      </div>

      <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-3xl p-6 shadow-xl flex flex-col gap-4 overflow-hidden">
        <div className="grid grid-cols-12 text-[11px] font-bold text-[var(--theme-text-secondary)] uppercase tracking-wider px-4 pb-2 border-b border-[var(--theme-border-hairline)]">
          <span className="col-span-1">Rank</span>
          <span className="col-span-5">Player</span>
          <span className="col-span-2 text-center">Wins</span>
          <span className="col-span-2 text-center">Win Rate</span>
          <span className="col-span-2 text-right">Streak</span>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Loading live leaderboard rankings...
          </div>
        ) : (
          <>
          <div className="flex flex-col gap-2">
            {paginatedPlayers.map((p) => (
              <div
                key={p.id}
                className={`grid grid-cols-12 items-center px-4 py-3 rounded-2xl border text-xs transition-colors ${
                  p.isCurrent
                    ? 'bg-[var(--theme-accent-primary)]/15 border-[var(--theme-accent-primary)]/40 text-[var(--theme-text-primary)] font-semibold'
                    : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] hover:bg-[var(--theme-bg-canvas)]'
                }`}
              >
                <div className="col-span-1 font-bold font-mono flex items-center gap-1.5">
                  {p.rank === 1 ? (
                    <Trophy className="w-4 h-4 text-amber-400" />
                  ) : p.rank === 2 ? (
                    <Medal className="w-4 h-4 text-slate-300" />
                  ) : p.rank === 3 ? (
                    <Award className="w-4 h-4 text-amber-600" />
                  ) : (
                    <span className="text-[var(--theme-text-secondary)] ml-1">#{p.rank}</span>
                  )}
                </div>

                <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                  <span className="text-lg shrink-0">{p.avatar}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate">{p.name}</span>
                      {p.isCurrent && (
                        <span className="text-[10px] bg-[var(--theme-accent-primary)]/20 text-[var(--theme-accent-primary)] px-1.5 py-0.2 rounded font-mono font-bold shrink-0">
                          YOU
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-semibold block truncate ${
                        getRankProgress(p.points).currentTier.accentText
                      }`}
                    >
                      {getRankProgress(p.points).currentTier.title}
                    </span>
                  </div>
                </div>

                <div className="col-span-2 text-center font-mono font-bold text-[var(--theme-text-primary)]">
                  {p.wins}
                </div>

                <div className="col-span-2 text-center font-mono text-[var(--theme-accent-primary)]">
                  {p.winRate}%
                </div>

                <div className="col-span-2 text-right font-mono text-amber-400 flex items-center justify-end gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{p.streak}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="-mx-6 -mb-6 mt-2">
            <PaginationControls
              currentPage={safePage}
              pageSize={pageSize}
              totalItems={players.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              itemLabel="players"
              selectId="leaderboard-page-size-select"
            />
          </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Leaderboard;
