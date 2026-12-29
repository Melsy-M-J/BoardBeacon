import React, { useState, useEffect, useContext } from 'react';
import {
  getTodayChallenge,
  getWeekChallenges,
  getTimeUntilNextChallenge,
  ALL_BADGES,
  ARCHIVE_UNLOCK_COST,
  BADGE_EARNED_COINS,
  CHALLENGE_COMPLETION_COINS,
} from '../../services/challengeService';
import { DailyChallenge } from '../../types/challenges';
import { getRankProgress } from '../../services/xpService';
import { AuthContext } from '../../contexts/AuthContext';
import Badge from '../Badge';
import {
  Calendar,
  Flame,
  Trophy,
  Clock,
  Sparkles,
  CheckCircle2,
  Play,
  Coins,
  Lock,
  Unlock,
  X,
} from 'lucide-react';

interface ChallengesHubProps {
  onSelectChallenge: (challenge: DailyChallenge) => void;
  onBackToLobby: () => void;
  onOpenCoins?: () => void;
  onOpenStreak?: () => void;
  onOpenXp?: () => void;
}

export const ChallengesHub: React.FC<ChallengesHubProps> = ({
  onSelectChallenge,
  onOpenCoins,
  onOpenStreak,
  onOpenXp,
}) => {
  const { user, unlockArchiveChallenge } = useContext(AuthContext);

  const todayChallenge = getTodayChallenge();
  const weekChallenges = getWeekChallenges();

  const [countdown, setCountdown] = useState(getTimeUntilNextChallenge());
  const [pendingUnlockChallenge, setPendingUnlockChallenge] = useState<DailyChallenge | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(getTimeUntilNextChallenge());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const isTodayCompleted = user.completedChallengeIds.includes(todayChallenge.id);
  const dailyStreak = user.dailyStreak ?? 0;
  const streakWeekProgress = Math.min(7, dailyStreak);
  const streakProgressPercent = Math.round((streakWeekProgress / 7) * 100);
  const coins = user.coins ?? 0;

  // Calculate player rank title based on total points
  const {
    points,
    currentTier,
    nextTier,
    tierNumber,
    totalTiers,
    nextTierPoints,
    progressPercent,
  } = getRankProgress(user.points || 0);
  const rankTitle = currentTier.title;

  const handleConfirmUnlock = () => {
    if (!pendingUnlockChallenge) return;
    const res = unlockArchiveChallenge(pendingUnlockChallenge.id, ARCHIVE_UNLOCK_COST, {
      title: pendingUnlockChallenge.title,
      date: pendingUnlockChallenge.date,
    });
    if (!res.success) {
      setUnlockError(
        res.error || `You need ${ARCHIVE_UNLOCK_COST} Coins to unlock this previous-day puzzle.`
      );
      return;
    }
    const unlocked = pendingUnlockChallenge;
    setPendingUnlockChallenge(null);
    setUnlockError(null);
    onSelectChallenge(unlocked);
  };

  return (
    <div className="w-full flex flex-col gap-8 pb-12 animate-fade-in">
      {/* Top Header & Streak Stats Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Streak Card */}
        <button
          type="button"
          onClick={onOpenStreak}
          className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] hover:border-orange-400/60 rounded-3xl p-5 shadow-xl flex flex-col justify-between gap-2.5 text-left transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center border ${
                  dailyStreak > 0
                    ? 'bg-orange-500/20 text-orange-400 border-orange-500/40'
                    : 'bg-slate-800/80 text-slate-400 border-slate-700'
                }`}
              >
                <Flame className={`w-6 h-6 ${dailyStreak > 0 ? 'fill-current animate-pulse' : ''}`} />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] tracking-wider block">
                  Daily Streak{(user.streakFreezes || 0) > 0 ? ` · ${user.streakFreezes} Freeze` : ''}
                </span>
                <span className="text-xl font-black text-[var(--theme-text-primary)] font-mono">
                  {dailyStreak} {dailyStreak === 1 ? 'Day' : 'Days'}
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-semibold text-orange-400/80 group-hover:text-orange-300 block">
                Calendar →
              </span>
              <span className="text-[10px] font-mono font-bold text-orange-400/90">
                {streakWeekProgress}/7d
              </span>
            </div>
          </div>

          <div className="w-full">
            <div className="w-full bg-[var(--theme-bg-canvas)]/80 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-orange-500 to-amber-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${streakProgressPercent}%` }}
              />
            </div>
            <span className="text-[10px] text-[var(--theme-text-secondary)] mt-1 block">
              {dailyStreak >= 7
                ? '7-Day Streak Achieved!'
                : 'Complete today’s puzzle 7 days in a row'}
            </span>
          </div>
        </button>

        {/* Coins Balance Card */}
        <button
          type="button"
          onClick={onOpenCoins}
          className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] hover:border-yellow-400/60 rounded-3xl p-5 shadow-xl flex flex-col justify-between gap-2 text-left transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 flex items-center justify-center">
                <Coins className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] tracking-wider block">
                  Puzzle Coins
                </span>
                <span className="text-xl font-black text-yellow-400 font-mono">
                  {coins} Coins
                </span>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-yellow-400/80 group-hover:text-yellow-300">
              History →
            </span>
          </div>
          <span className="text-[10px] text-[var(--theme-text-secondary)] leading-snug">
            +{CHALLENGE_COMPLETION_COINS} challenge · +{BADGE_EARNED_COINS} badge · +100 referral · {ARCHIVE_UNLOCK_COST} unlocks past puzzles
          </span>
        </button>

        {/* Challenge Points & Rank Card */}
        <button
          type="button"
          onClick={onOpenXp}
          className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] hover:border-amber-400/60 rounded-3xl p-5 shadow-xl flex flex-col justify-between text-left transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] tracking-wider">
              Total Points & Rank
            </span>
            <span className="text-[11px] font-semibold text-amber-400/80 group-hover:text-amber-300">
              XP Log →
            </span>
          </div>

          <div className="flex items-center justify-between w-full mt-1 gap-2">
            <span className={`text-base font-extrabold truncate ${currentTier.accentText}`}>
              {rankTitle}
            </span>
            <span className="text-xs font-bold text-amber-400 font-mono shrink-0 tabular-nums">
              {points.toLocaleString()} XP
            </span>
          </div>

          <div className="w-full mt-2">
            <div className="w-full bg-[var(--theme-bg-canvas)]/80 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-[var(--theme-accent-primary)] to-amber-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-[var(--theme-text-secondary)] mt-1">
              <span className="font-mono tabular-nums">
                Tier {tierNumber}/{totalTiers} · XP & ranks
              </span>
              <span className="font-mono tabular-nums">
                {nextTier ? `Next: ${nextTierPoints.toLocaleString()} XP` : 'Max Rank'}
              </span>
            </div>
          </div>
        </button>

        {/* Countdown to Next Drop */}
        <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-3xl p-5 shadow-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--theme-accent-primary)]/20 text-[var(--theme-accent-primary)] border border-[var(--theme-accent-primary)]/40 flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] tracking-wider block">
                Next Daily Puzzle In
              </span>
              <span className="text-xl font-black text-[var(--theme-text-primary)] font-mono">
                {String(countdown.hours).padStart(2, '0')}:
                {String(countdown.minutes).padStart(2, '0')}:
                {String(countdown.seconds).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Featured Today's Challenge Hero Card */}
      <div className="relative overflow-hidden rounded-3xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] p-6 sm:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-[var(--theme-accent-primary)]/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full bg-[var(--theme-accent-primary)]/20 border border-[var(--theme-accent-primary)]/40 text-[var(--theme-accent-primary)] text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Today's Daily Challenge
              </span>
              <span className="text-xs text-[var(--theme-text-secondary)] font-mono">{todayChallenge.date}</span>
              {isTodayCompleted && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold uppercase flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Solved
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-[var(--theme-text-primary)] tracking-tight">
              {todayChallenge.title}
            </h2>

            <p className="text-sm text-[var(--theme-text-secondary)] mt-2 leading-relaxed">
              {todayChallenge.objective}
            </p>

            <div className="flex flex-wrap items-center gap-4 mt-4 text-xs">
              <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
                <span className="text-slate-400">Game:</span>
                <span className="font-semibold text-white">{todayChallenge.gameName}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
                <span className="text-slate-400">Difficulty:</span>
                <span className="font-semibold text-amber-400">{todayChallenge.difficulty}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
                <span className="text-slate-400">Reward:</span>
                <span className="font-bold text-amber-400 font-mono">+{todayChallenge.points} XP</span>
                <span className="text-slate-600">·</span>
                <span className="font-bold text-yellow-400 font-mono">+{CHALLENGE_COMPLETION_COINS} Coins</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center sm:items-end gap-3 w-full sm:w-auto">
            {todayChallenge.badgeReward && (
              <div className="flex items-center gap-2 bg-slate-950/80 p-2.5 rounded-2xl border border-slate-800">
                <span className="text-2xl">{todayChallenge.badgeReward.icon}</span>
                <div className="text-left">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Unlockable Badge
                  </span>
                  <span className="text-xs font-bold text-slate-200">
                    {todayChallenge.badgeReward.name}
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => onSelectChallenge(todayChallenge)}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-xl shadow-cyan-500/25 transition-transform active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isTodayCompleted ? 'Play Again / Review' : 'Play Challenge Now'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Weekly Challenges Calendar Strip */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--theme-accent-primary)]" />
            <span>Weekly Challenges Archive</span>
          </h3>
          <span className="text-xs text-[var(--theme-text-secondary)]">
            Today is free · Previous-day puzzles require {ARCHIVE_UNLOCK_COST} Coins to unlock
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
          {weekChallenges.map((ch) => {
            const isCompleted = user.completedChallengeIds.includes(ch.id);
            const isToday = ch.date === todayChallenge.date;
            const isPast = ch.date < todayChallenge.date;
            const isFuture = ch.date > todayChallenge.date;
            const isUnlocked =
              isToday ||
              isCompleted ||
              (user.unlockedChallengeIds || []).includes(ch.id);

            const handleCardClick = () => {
              if (isFuture) return;
              if (isPast && !isUnlocked) {
                setUnlockError(null);
                setPendingUnlockChallenge(ch);
                return;
              }
              onSelectChallenge(ch);
            };

            return (
              <div
                key={ch.id}
                onClick={handleCardClick}
                className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2 transition-all ${
                  isFuture
                    ? 'bg-[var(--theme-surface-card)]/40 border-[var(--theme-border-hairline)]/60 opacity-55 cursor-not-allowed'
                    : isToday
                    ? 'bg-[var(--theme-surface-card)] border-[var(--theme-accent-primary)] ring-2 ring-[var(--theme-accent-primary)]/30 cursor-pointer hover:-translate-y-1'
                    : isPast && !isUnlocked
                    ? 'bg-[var(--theme-surface-card)]/70 border-yellow-500/30 hover:border-yellow-400/60 cursor-pointer hover:-translate-y-1'
                    : 'bg-[var(--theme-surface-card)]/80 border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/40 cursor-pointer hover:-translate-y-1'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[var(--theme-text-secondary)]">
                      {ch.dayOfWeek.slice(0, 3)}
                    </span>
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : isFuture ? (
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    ) : isPast && !isUnlocked ? (
                      <span className="text-[10px] font-mono font-bold text-yellow-400 flex items-center gap-0.5">
                        <Lock className="w-3 h-3" />
                        {ARCHIVE_UNLOCK_COST}
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono font-bold text-amber-400">+{ch.points}</span>
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-[var(--theme-text-primary)] mt-1 truncate">
                    {isFuture ? 'Upcoming Puzzle' : ch.title}
                  </h4>
                  <span className="text-[10px] text-[var(--theme-text-secondary)] block truncate">
                    {isFuture ? ch.date : ch.gameName}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[var(--theme-border-hairline)] text-[10px]">
                  <span className="text-[var(--theme-text-secondary)]">{ch.difficulty}</span>
                  {isFuture ? (
                    <span className="text-slate-500 font-semibold">Locked</span>
                  ) : isPast && !isUnlocked ? (
                    <span className="text-yellow-400 font-semibold flex items-center gap-1">
                      <Coins className="w-3 h-3" /> Unlock
                    </span>
                  ) : (
                    <span className="text-[var(--theme-accent-primary)] font-semibold">
                      {isCompleted ? 'Review' : 'Play'} →
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Badges & Trophies Showcase */}
      <div className="flex flex-col gap-4 bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-3xl p-6 shadow-xl">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-bold text-[var(--theme-text-primary)]">Earned Badges & Honors</h3>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-[var(--theme-bg-canvas)]/80 text-[var(--theme-accent-primary)] border border-[var(--theme-border-hairline)] tabular-nums">
              {ALL_BADGES.filter((badge) => user.unlockedBadges.some((b) => b.id === badge.id)).length} / {ALL_BADGES.length} Unlocked
            </span>
          </div>
          <span className="text-xs text-[var(--theme-text-secondary)]">Complete puzzles and milestones to earn</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
          {ALL_BADGES.map((badge) => {
            const unlockedInstance = user.unlockedBadges.find((b) => b.id === badge.id);
            const isUnlocked = Boolean(unlockedInstance);

            return (
              <Badge
                key={badge.id}
                badge={unlockedInstance || badge}
                isUnlocked={isUnlocked}
                size="md"
              />
            );
          })}
        </div>
      </div>

      {/* Previous-Day Archive Puzzle Unlock Modal */}
      {pendingUnlockChallenge && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-3xl p-6 max-w-md w-full shadow-2xl flex flex-col gap-4 relative">
            <button
              type="button"
              onClick={() => {
                setPendingUnlockChallenge(null);
                setUnlockError(null);
              }}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close unlock dialog"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-yellow-500/20 border border-yellow-500/40 text-yellow-400 flex items-center justify-center flex-shrink-0">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-yellow-400 tracking-wider block">
                  Previous-Day Puzzle
                </span>
                <h3 className="text-lg font-extrabold text-[var(--theme-text-primary)]">
                  {pendingUnlockChallenge.title}
                </h3>
                <span className="text-xs text-[var(--theme-text-secondary)]">
                  {pendingUnlockChallenge.dayOfWeek} · {pendingUnlockChallenge.date} · {pendingUnlockChallenge.gameName}
                </span>
              </div>
            </div>

            <div className="bg-[var(--theme-bg-canvas)]/80 border border-[var(--theme-border-hairline)] rounded-2xl p-4 flex items-center justify-between text-xs">
              <div>
                <span className="text-[var(--theme-text-secondary)] block">Unlock Cost</span>
                <span className="text-base font-black text-yellow-400 font-mono flex items-center gap-1 mt-0.5">
                  <Coins className="w-4 h-4" />
                  {ARCHIVE_UNLOCK_COST} Coins
                </span>
              </div>
              <div className="text-right">
                <span className="text-[var(--theme-text-secondary)] block">Your Balance</span>
                <span
                  className={`text-base font-black font-mono mt-0.5 block ${
                    coins >= ARCHIVE_UNLOCK_COST ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {coins} Coins
                </span>
              </div>
            </div>

            {coins < ARCHIVE_UNLOCK_COST && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 leading-relaxed">
                You need <strong>{ARCHIVE_UNLOCK_COST - coins} more Coins</strong> to unlock this previous-day puzzle. Earn <strong>+{CHALLENGE_COMPLETION_COINS} Coins</strong> by completing today’s challenge and <strong>+{BADGE_EARNED_COINS} Coins</strong> for each badge you unlock!
              </div>
            )}

            {unlockError && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
                {unlockError}
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingUnlockChallenge(null);
                  setUnlockError(null);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={coins < ARCHIVE_UNLOCK_COST}
                onClick={handleConfirmUnlock}
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Unlock ({ARCHIVE_UNLOCK_COST} Coins)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChallengesHub;
