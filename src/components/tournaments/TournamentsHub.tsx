import React, { useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../../contexts/AuthContext';
import {
  BracketMatch,
  DailyTournamentConfig,
  GameId,
  TournamentEntryDoc,
  TournamentMode,
} from '../../types';
import {
  TOURNAMENT_BADGE_IDS,
  buildTournamentBracket,
  findActiveUserMatch,
  getDailyTournaments,
  getRoundLabel,
  getTimeUntilNextReset,
  parseBracketJson,
  saveTournamentEntry,
  subscribeToTournamentEntries,
} from '../../services/tournamentService';
import { ALL_BADGES, BADGE_EARNED_COINS } from '../../services/challengeService';
import TournamentBracket from './TournamentBracket';
import { ArrowLeft, Award, Bot, Coins, Crown, Play, Trophy, Users, X } from 'lucide-react';

interface TournamentsHubProps {
  onBackToLobby: () => void;
  onLaunchMatch: (gameId: GameId) => void;
  onOpenCoins: () => void;
}

export const TournamentsHub: React.FC<TournamentsHubProps> = ({
  onBackToLobby,
  onLaunchMatch,
  onOpenCoins,
}) => {
  const {
    user,
    firebaseUser,
    startTournamentMatch,
    lastTournamentOutcome,
    clearLastTournamentOutcome,
    awardTournamentEntryBadge,
  } = useContext(AuthContext);

  const tournaments = useMemo(() => getDailyTournaments(), []);
  const [selectedId, setSelectedId] = useState<string>(tournaments[0].id);
  const [selectedMode, setSelectedMode] = useState<TournamentMode>('ai');
  const [entriesByTour, setEntriesByTour] = useState<Record<string, TournamentEntryDoc[]>>({});
  const [loadingEntries, setLoadingEntries] = useState<boolean>(true);
  const [isJoining, setIsJoining] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [useBoost, setUseBoost] = useState<boolean>(false);
  const [resetLabel, setResetLabel] = useState<string>(() => getTimeUntilNextReset());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setResetLabel(getTimeUntilNextReset());
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Subscribe to all 3 daily tournaments so card status & live standings stay updated
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified) {
      setLoadingEntries(false);
      return;
    }

    const unsubs = tournaments.map((t) =>
      subscribeToTournamentEntries(t.id, (entries) => {
        setEntriesByTour((prev) => ({ ...prev, [t.id]: entries }));
        setLoadingEntries(false);
      })
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseUser?.uid, firebaseUser?.emailVerified, tournaments]);

  const activeTournament: DailyTournamentConfig = useMemo(
    () => tournaments.find((t) => t.id === selectedId) || tournaments[0],
    [tournaments, selectedId]
  );

  const tourEntries = entriesByTour[activeTournament.id] || [];
  const myEntry = tourEntries.find((e) => e.uid === user.id) || null;
  const communityParticipants = useMemo(
    () => tourEntries.filter((e) => e.mode === 'community'),
    [tourEntries]
  );

  const myBracket = useMemo(
    () => (myEntry ? parseBracketJson(myEntry.bracketJson) : null),
    [myEntry]
  );

  const nextMatch = useMemo(
    () => (myBracket && myEntry?.status === 'active' ? findActiveUserMatch(myBracket) : null),
    [myBracket, myEntry?.status]
  );

  const tournamentBadges = useMemo(
    () =>
      TOURNAMENT_BADGE_IDS.map((id) => ALL_BADGES.find((b) => b.id === id)).filter(Boolean),
    []
  );
  const unlockedBadgeIds = useMemo(
    () => new Set((user.unlockedBadges || []).map((b) => b.id)),
    [user.unlockedBadges]
  );

  useEffect(() => {
    if (myEntry) {
      setSelectedMode(myEntry.mode);
    }
  }, [myEntry?.tournamentId, myEntry?.mode]);

  const handleEnterTournament = async () => {
    if (!firebaseUser?.uid || isJoining) return;
    setErrorMsg(null);
    setIsJoining(true);
    try {
      const bracket = buildTournamentBracket({
        tournament: activeTournament,
        mode: selectedMode,
        user,
        communityEntrants: selectedMode === 'community' ? tourEntries : [],
      });

      const entryPayload: Omit<TournamentEntryDoc, 'uid' | 'createdAt' | 'updatedAt'> = {
        tournamentId: activeTournament.id,
        date: activeTournament.date,
        gameId: activeTournament.gameId,
        mode: selectedMode,
        username: user.username || 'Challenger',
        avatar: user.avatar || '🎲',
        bracketSize: activeTournament.bracketSize,
        roundReached: 1,
        wins: 0,
        losses: 0,
        draws: 0,
        score: 0,
        status: 'active',
        bracketJson: JSON.stringify(bracket),
      };

      await saveTournamentEntry(firebaseUser.uid, entryPayload);
      awardTournamentEntryBadge();
    } catch (err) {
      console.error('Failed to enter tournament:', err);
      setErrorMsg('Could not join the tournament right now. Please try again.');
    } finally {
      setIsJoining(false);
    }
  };

  const handlePlayBracketMatch = (match: BracketMatch) => {
    if (!myEntry || !myBracket || !match.playerA || !match.playerB) return;
    const opponent = match.playerA.isUser ? match.playerB : match.playerA;
    const roundLabel = getRoundLabel(match.round, myBracket.totalRounds);

    startTournamentMatch(
      {
        tournament: activeTournament,
        mode: myEntry.mode,
        matchId: match.id,
        round: match.round,
        roundLabel,
        opponent,
        difficulty: match.difficulty,
        boosted: useBoost && (user.tournamentBoosts || 0) > 0,
      },
      {
        tournamentId: myEntry.tournamentId,
        date: myEntry.date,
        gameId: myEntry.gameId,
        mode: myEntry.mode,
        username: user.username || myEntry.username,
        avatar: user.avatar || myEntry.avatar,
        bracketSize: myEntry.bracketSize,
        roundReached: myEntry.roundReached,
        wins: myEntry.wins,
        losses: myEntry.losses,
        draws: myEntry.draws,
        score: myEntry.score,
        status: myEntry.status,
        bracketJson: myEntry.bracketJson,
      }
    );
    onLaunchMatch(activeTournament.gameId);
  };

  const getStatusLabel = (entry?: TournamentEntryDoc | null) => {
    if (!entry) return 'Open';
    if (entry.status === 'champion') return 'Champion';
    if (entry.status === 'eliminated') return 'Eliminated';
    return 'In Progress';
  };

  const totalPossibleCoins =
    activeTournament.roundWinCoins * (activeTournament.bracketSize === 8 ? 3 : 2) +
    activeTournament.championBonusCoins +
    (selectedMode === 'community'
      ? activeTournament.communityBonusCoins * (activeTournament.bracketSize === 8 ? 3 : 2)
      : 0);

  return (
    <div className="w-full flex flex-col gap-6 pb-12 animate-fade-in">
      {/* Match Outcome Modal */}
      {lastTournamentOutcome && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl flex flex-col gap-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--theme-text-secondary)]">
                  {lastTournamentOutcome.tournamentTitle} · {lastTournamentOutcome.roundLabel}
                </p>
                <h2 className="text-xl font-bold text-[var(--theme-text-primary)] mt-1">
                  {lastTournamentOutcome.isChampion
                    ? 'Tournament Champion'
                    : lastTournamentOutcome.result === 'win'
                    ? 'Match Won — Advancing'
                    : lastTournamentOutcome.result === 'draw'
                    ? 'Match Drawn — Replay Round'
                    : 'Eliminated from Bracket'}
                </h2>
              </div>
              <button
                type="button"
                onClick={clearLastTournamentOutcome}
                className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--theme-text-secondary)] cursor-pointer"
                aria-label="Close summary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[var(--theme-text-secondary)] leading-relaxed">
              {lastTournamentOutcome.isChampion
                ? `You defeated ${lastTournamentOutcome.opponentName} in the Final to claim today's crown.`
                : lastTournamentOutcome.result === 'win'
                ? `You defeated ${lastTournamentOutcome.opponentName} and moved on to ${lastTournamentOutcome.nextRoundLabel || 'the next round'}.`
                : lastTournamentOutcome.result === 'draw'
                ? `Your match against ${lastTournamentOutcome.opponentName} ended in a draw. Replay this round to decide who advances.`
                : `${lastTournamentOutcome.opponentName} knocked you out of today's bracket. You can still compete in the other daily brackets.`}
            </p>

            <div className="grid grid-cols-2 gap-3 py-3 border-y border-[var(--theme-border-hairline)]">
              <div>
                <span className="text-xs text-[var(--theme-text-secondary)] block">Coins Earned</span>
                <span className="text-lg font-bold font-mono tabular-nums text-yellow-400">
                  +{lastTournamentOutcome.coinsAwarded}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--theme-text-secondary)] block">XP Earned</span>
                <span className="text-lg font-bold font-mono tabular-nums text-[var(--theme-accent-primary)]">
                  +{lastTournamentOutcome.xpAwarded}
                </span>
              </div>
            </div>

            {lastTournamentOutcome.newBadges.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[var(--theme-text-primary)]">
                  Exclusive Badges Unlocked
                </span>
                {lastTournamentOutcome.newBadges.map((badge) => (
                  <div
                    key={badge.id}
                    className="flex items-center gap-3 py-2 border-b border-[var(--theme-border-hairline)] last:border-b-0"
                  >
                    <span className="text-xl leading-none">{badge.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--theme-text-primary)]">
                        {badge.name}
                      </div>
                      <div className="text-xs text-[var(--theme-text-secondary)]">
                        {badge.rarity} · +{BADGE_EARNED_COINS} bonus coins
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={clearLastTournamentOutcome}
              style={{
                backgroundColor: 'var(--theme-accent-primary)',
                color: '#020617',
              }}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              View Updated Bracket
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation & Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onBackToLobby}
            className="self-start px-3.5 py-2 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Lobby</span>
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--theme-text-primary)] tracking-tight">
              Daily Tournaments
            </h1>
            <p className="text-sm text-[var(--theme-text-secondary)] mt-1">
              Single-elimination board game brackets · Resets in{' '}
              <span className="font-mono tabular-nums text-[var(--theme-text-primary)]">
                {resetLabel}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCoins}
          className="self-start sm:self-end px-4 py-2 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] hover:border-yellow-400/60 flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <Coins className="w-4 h-4 text-yellow-400" />
          <span className="font-mono tabular-nums text-yellow-400">{user.coins ?? 0}</span>
          <span className="text-[var(--theme-text-secondary)]">coins</span>
        </button>
      </div>

      {/* Daily Tournament Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tournaments.map((t) => {
          const isSelected = t.id === activeTournament.id;
          const tEntries = entriesByTour[t.id] || [];
          const userTEntry = tEntries.find((e) => e.uid === user.id) || null;
          const statusText = getStatusLabel(userTEntry);

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedId(t.id);
                setErrorMsg(null);
              }}
              style={{
                backgroundColor: 'var(--theme-surface-card)',
                borderColor: isSelected
                  ? 'var(--theme-accent-primary)'
                  : 'var(--theme-border-hairline)',
              }}
              className={`text-left rounded-2xl border p-5 transition-all cursor-pointer flex flex-col gap-2 ${
                isSelected ? 'ring-1 ring-[var(--theme-accent-primary)]/40' : 'hover:opacity-95'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--theme-text-secondary)]">
                <span>
                  {t.gameName} · {t.bracketSize} players
                </span>
                <span
                  className={
                    userTEntry?.status === 'champion'
                      ? 'text-amber-400 font-semibold'
                      : userTEntry?.status === 'active'
                      ? 'text-[var(--theme-accent-primary)] font-semibold'
                      : userTEntry?.status === 'eliminated'
                      ? 'text-rose-400'
                      : ''
                  }
                >
                  {statusText}
                </span>
              </div>

              <h2 className="text-base font-bold text-[var(--theme-text-primary)] leading-snug">
                {t.title}
              </h2>

              <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs text-[var(--theme-text-secondary)] border-t border-[var(--theme-border-hairline)]">
                <span>{t.difficultyLabel}</span>
                <span className="font-mono tabular-nums text-yellow-400">
                  +{t.championBonusCoins} champ
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Tournament Focal Panel */}
      <section
        style={{
          backgroundColor: 'var(--theme-surface-card)',
          borderColor: 'var(--theme-border-hairline)',
        }}
        className="rounded-2xl border p-5 sm:p-6 flex flex-col gap-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-[var(--theme-border-hairline)]">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--theme-text-secondary)]">
              <span>{activeTournament.gameName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeTournament.bracketSize}-player knockout</span>
              <span aria-hidden="true">·</span>
              <span>{activeTournament.difficultyLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {tourEntries.length} joined today
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--theme-text-primary)]">
              {activeTournament.title}
            </h2>
            <p className="text-sm text-[var(--theme-text-secondary)]">
              {activeTournament.subtitle}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            {/* Mode toggle (only selectable before entering) */}
            {!myEntry && (
              <div
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                }}
                className="flex items-center gap-1 p-1 rounded-xl border"
              >
                <button
                  type="button"
                  onClick={() => setSelectedMode('ai')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    selectedMode === 'ai'
                      ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                      : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>AI Bracket</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMode('community')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    selectedMode === 'community'
                      ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                      : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Community</span>
                </button>
              </div>
            )}

            {/* Main action CTA */}
            {!myEntry ? (
              <button
                type="button"
                onClick={() => void handleEnterTournament()}
                disabled={isJoining}
                style={{
                  backgroundColor: 'var(--theme-accent-primary)',
                  color: '#020617',
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-4 h-4" />
                <span>{isJoining ? 'Joining...' : 'Enter Bracket'}</span>
              </button>
            ) : nextMatch && myEntry.status === 'active' ? (
              <div className="flex flex-wrap items-center gap-2">
                {(user.tournamentBoosts || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseBoost((prev) => !prev)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      useBoost
                        ? 'border-yellow-400 bg-yellow-500/15 text-yellow-300'
                        : 'border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                    }`}
                    title="Adds +50% coins if you win this match (consumes 1 boost on win)"
                  >
                    {useBoost
                      ? `Boost On (+50%) · ${user.tournamentBoosts}`
                      : `Use Boost (${user.tournamentBoosts})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePlayBracketMatch(nextMatch)}
                  style={{
                    backgroundColor: 'var(--theme-accent-primary)',
                    color: '#020617',
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    Play {getRoundLabel(nextMatch.round, myBracket?.totalRounds || 2)}
                  </span>
                </button>
              </div>
            ) : (
              <div className="px-4 py-2 rounded-xl border border-[var(--theme-border-hairline)] text-xs font-semibold text-[var(--theme-text-primary)] flex items-center gap-2 whitespace-nowrap">
                {myEntry.status === 'champion' ? (
                  <>
                    <Crown className="w-4 h-4 text-amber-400" />
                    <span>Champion · {myEntry.score} pts</span>
                  </>
                ) : (
                  <span>Eliminated · Round {myEntry.roundReached}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Reward Summary Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-[var(--theme-text-secondary)] block">Per Round Win</span>
            <span className="text-sm font-bold font-mono tabular-nums text-[var(--theme-text-primary)]">
              +{activeTournament.roundWinCoins} coins · +{activeTournament.roundWinXp} XP
            </span>
          </div>
          <div>
            <span className="text-[var(--theme-text-secondary)] block">Champion Bonus</span>
            <span className="text-sm font-bold font-mono tabular-nums text-yellow-400">
              +{activeTournament.championBonusCoins} coins · +{activeTournament.championBonusXp} XP
            </span>
          </div>
          <div>
            <span className="text-[var(--theme-text-secondary)] block">Total Payout Potential</span>
            <span className="text-sm font-bold font-mono tabular-nums text-[var(--theme-text-primary)]">
              Up to {totalPossibleCoins} coins
            </span>
          </div>
          <div>
            <span className="text-[var(--theme-text-secondary)] block">Format</span>
            <span className="text-sm font-bold text-[var(--theme-text-primary)]">
              {selectedMode === 'community'
                ? `Community (+${activeTournament.communityBonusCoins}/win)`
                : 'Solo AI Bracket'}
            </span>
          </div>
        </div>

        {errorMsg && (
          <p className="text-xs text-rose-400 font-medium">{errorMsg}</p>
        )}

        {/* Bracket Area */}
        {myBracket ? (
          <div className="pt-2">
            <TournamentBracket
              bracket={myBracket}
              onPlayMatch={handlePlayBracketMatch}
              disabled={myEntry?.status !== 'active'}
            />
          </div>
        ) : (
          <div className="py-10 px-6 text-center border border-dashed border-[var(--theme-border-hairline)] rounded-xl flex flex-col items-center gap-2">
            <Trophy className="w-8 h-8 text-[var(--theme-text-secondary)] opacity-45" />
            <p className="text-sm font-semibold text-[var(--theme-text-primary)]">
              Your {activeTournament.bracketSize}-player bracket is ready to generate
            </p>
            <p className="text-xs text-[var(--theme-text-secondary)] max-w-md">
              {selectedMode === 'community'
                ? `Compete against real players registered today (${communityParticipants.length} in community pool). Empty bracket seats fill with scaled AI challengers so you can play immediately.`
                : `Play real ${activeTournament.gameName} matches against AI challengers scaled from ${activeTournament.difficultyLabel} to earn bonus coins and exclusive badges.`}
            </p>
          </div>
        )}
      </section>

      {/* Bottom Split: Live Standings & Exclusive Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Tournament Standings (Real Firestore Entrants Only) */}
        <section
          style={{
            backgroundColor: 'var(--theme-surface-card)',
            borderColor: 'var(--theme-border-hairline)',
          }}
          className="lg:col-span-7 rounded-2xl border p-5 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--theme-border-hairline)]">
            <h3 className="text-base font-bold text-[var(--theme-text-primary)]">
              Today&apos;s Live Standings
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--theme-text-secondary)]">
              {tourEntries.length} {tourEntries.length === 1 ? 'player' : 'players'}
            </span>
          </div>

          {loadingEntries ? (
            <p className="text-xs text-[var(--theme-text-secondary)] py-6 text-center">
              Loading live tournament standings...
            </p>
          ) : tourEntries.length === 0 ? (
            <p className="text-xs text-[var(--theme-text-secondary)] py-6 text-center">
              No players have entered this tournament yet today. Be the first to claim a seed.
            </p>
          ) : (
            <div className="divide-y divide-[var(--theme-border-hairline)]">
              {tourEntries.slice(0, 12).map((entry, idx) => (
                <div
                  key={entry.uid}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-[var(--theme-text-secondary)] w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-base leading-none shrink-0">{entry.avatar}</span>
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--theme-text-primary)] truncate">
                        {entry.username}
                        {entry.uid === user.id ? ' (You)' : ''}
                      </div>
                      <div className="text-[11px] text-[var(--theme-text-secondary)]">
                        {entry.mode === 'community' ? 'Community' : 'AI Bracket'} · {getStatusLabel(entry)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="font-bold text-[var(--theme-text-primary)]">
                      {entry.score} pts
                    </div>
                    <div className="text-[11px] text-[var(--theme-text-secondary)]">
                      {entry.wins}W–{entry.losses}L
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Exclusive Tournament Badges */}
        <section
          style={{
            backgroundColor: 'var(--theme-surface-card)',
            borderColor: 'var(--theme-border-hairline)',
          }}
          className="lg:col-span-5 rounded-2xl border p-5 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--theme-border-hairline)]">
            <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <span>Exclusive Badges</span>
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--theme-text-secondary)]">
              {tournamentBadges.filter((b) => b && unlockedBadgeIds.has(b.id)).length}/{tournamentBadges.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--theme-border-hairline)]">
            {tournamentBadges.map((badge) => {
              if (!badge) return null;
              const unlocked = unlockedBadgeIds.has(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`py-3 flex items-start gap-3 ${unlocked ? '' : 'opacity-60'}`}
                >
                  <span className="text-xl leading-none shrink-0 mt-0.5">{badge.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--theme-text-primary)] truncate">
                        {badge.name}
                      </span>
                      <span className="text-[11px] text-[var(--theme-text-secondary)] shrink-0">
                        {unlocked ? 'Unlocked' : badge.rarity}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                      {badge.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

export default TournamentsHub;
