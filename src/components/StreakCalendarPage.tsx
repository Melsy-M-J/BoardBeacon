import React, { useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { DailyChallenge } from '../types/challenges';
import {
  ARCHIVE_UNLOCK_COST,
  CHALLENGE_COMPLETION_COINS,
  getChallengeForDate,
  getTodayDateString,
} from '../services/challengeService';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Lock,
  Play,
  Trophy,
} from 'lucide-react';

interface StreakCalendarPageProps {
  onBack: () => void;
  onSelectChallenge?: (challenge: DailyChallenge) => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toDateStr(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysToDateStr(dateStr: string, delta: number): string {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + delta);
  return toDateStr(dt);
}

function computeLongestConsecutiveRun(dateStrings: Set<string>): number {
  if (dateStrings.size === 0) return 0;
  const sorted = Array.from(dateStrings).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    if (addDaysToDateStr(sorted[i - 1], 1) === sorted[i]) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

export const StreakCalendarPage: React.FC<StreakCalendarPageProps> = ({
  onBack,
  onSelectChallenge,
}) => {
  const { user, unlockArchiveChallenge } = useContext(AuthContext);
  const { currentTheme } = useContext(ThemeContext);

  const todayStr = getTodayDateString();
  const todayDateObj = useMemo(() => parseDateStr(todayStr), [todayStr]);

  const [viewYear, setViewYear] = useState<number>(todayDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(todayDateObj.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  useEffect(() => {
    setUnlockError(null);
  }, [selectedDateStr]);

  const dailyStreak = user.dailyStreak ?? 0;

  // Build sets for Streak Days vs Archive Completed Days
  const { streakDatesSet, archiveDatesSet, bestDailyStreak, totalSolvedDays } = useMemo(() => {
    const streakSet = new Set<string>(user.streakActivityDates || []);

    // Backfill consecutive days ending at lastChallengeDate for active streak if needed
    if (dailyStreak > 0 && user.lastChallengeDate) {
      for (let i = 0; i < dailyStreak; i += 1) {
        streakSet.add(addDaysToDateStr(user.lastChallengeDate, -i));
      }
    }

    const archiveSet = new Set<string>();
    for (const id of user.completedChallengeIds || []) {
      if (id.startsWith('dc_')) {
        const datePart = id.slice(3);
        if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && !streakSet.has(datePart)) {
          archiveSet.add(datePart);
        }
      }
    }

    const allSolved = new Set<string>([...streakSet, ...archiveSet]);
    const longestRun = computeLongestConsecutiveRun(streakSet);
    const best = Math.max(user.bestDailyStreak || 0, dailyStreak, longestRun);

    return {
      streakDatesSet: streakSet,
      archiveDatesSet: archiveSet,
      bestDailyStreak: best,
      totalSolvedDays: allSolved.size,
    };
  }, [
    user.streakActivityDates,
    user.lastChallengeDate,
    user.completedChallengeIds,
    user.bestDailyStreak,
    dailyStreak,
  ]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Monday-first offset: Mon=0..Sun=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dt = new Date(viewYear, viewMonth, day);
      cells.push({ dateStr: toDateStr(dt), dayNum: day });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedChallenge = useMemo(
    () => getChallengeForDate(parseDateStr(selectedDateStr)),
    [selectedDateStr]
  );

  const selectedIsStreakDay = streakDatesSet.has(selectedDateStr);
  const selectedIsArchiveSolved = archiveDatesSet.has(selectedDateStr);
  const selectedIsCompleted =
    selectedIsStreakDay ||
    selectedIsArchiveSolved ||
    (user.completedChallengeIds || []).includes(selectedChallenge.id);
  const selectedIsUnlocked = (user.unlockedChallengeIds || []).includes(selectedChallenge.id);
  const selectedIsToday = selectedDateStr === todayStr;
  const selectedIsFuture = selectedDateStr > todayStr;
  const selectedIsPast = selectedDateStr < todayStr;
  const isTodayCompleted = streakDatesSet.has(todayStr) || archiveDatesSet.has(todayStr);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(todayDateObj.getFullYear());
    setViewMonth(todayDateObj.getMonth());
    setSelectedDateStr(todayStr);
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
          <span>Back to Daily Hub</span>
        </button>

        <div className="text-right">
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--theme-text-primary)] tracking-tight">
            Daily Streak Calendar
          </h1>
          <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
            Track active streak days, longest streak runs, and completed daily puzzles
          </p>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-5 divide-y lg:divide-y-0 lg:divide-x divide-[var(--theme-border-hairline)]"
      >
        <div className="flex items-center gap-3.5 pt-1 lg:pt-0">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
              dailyStreak > 0
                ? 'bg-orange-500/15 border-orange-500/35 text-orange-400'
                : 'bg-slate-800/70 border-slate-700 text-slate-400'
            }`}
          >
            <Flame className={`w-5 h-5 ${dailyStreak > 0 ? 'fill-current' : ''}`} />
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--theme-text-secondary)] block">
              Current Streak
            </span>
            <span className="text-2xl font-bold text-orange-400 font-mono tabular-nums">
              {dailyStreak} {dailyStreak === 1 ? 'Day' : 'Days'}
            </span>
            <span className="text-[11px] text-[var(--theme-text-secondary)] block mt-0.5">
              {isTodayCompleted ? 'Today secured' : 'Solve today to extend'}
            </span>
          </div>
        </div>

        <div className="pt-3 lg:pt-0 lg:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Longest Challenge Streak
          </span>
          <span className="text-2xl font-bold text-amber-400 font-mono tabular-nums mt-0.5">
            {bestDailyStreak} {bestDailyStreak === 1 ? 'Day' : 'Days'}
          </span>
          <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">
            All-time consecutive puzzle record
          </span>
        </div>

        <div className="pt-3 lg:pt-0 lg:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Challenge Days Solved
          </span>
          <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
            {totalSolvedDays}
          </span>
          <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">
            {streakDatesSet.size} live streak · {archiveDatesSet.size} archive
          </span>
        </div>

        <div className="pt-3 lg:pt-0 lg:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
            Daily Login Streak
          </span>
          <span className="text-2xl font-bold text-[var(--theme-accent-primary)] font-mono tabular-nums mt-0.5">
            {user.loginStreak || 0} {(user.loginStreak || 0) === 1 ? 'Day' : 'Days'}
          </span>
          <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">
            Best login: {user.bestLoginStreak || 0}d · {user.totalLoginDays || 0} visits
          </span>
        </div>
      </div>

      {/* Main Calendar & Selected Day Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Calendar Card (2 columns) */}
        <div
          style={{
            backgroundColor: 'var(--theme-surface-card, #0f172a)',
            borderColor: 'var(--theme-border-hairline, #1e293b)',
          }}
          className="lg:col-span-2 border rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
        >
          {/* Month Controls */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <CalendarIcon className="w-5 h-5 text-orange-400" />
              <h2 className="text-base sm:text-lg font-bold text-[var(--theme-text-primary)]">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                }}
                className="p-2 rounded-xl border hover:border-[var(--theme-accent-primary)] transition-colors cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                }}
                className="px-3 py-1.5 rounded-xl border hover:border-[var(--theme-accent-primary)] text-xs font-semibold transition-colors cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                }}
                className="p-2 rounded-xl border hover:border-[var(--theme-accent-primary)] transition-colors cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2 text-center">
            {WEEKDAY_LABELS.map((wd) => (
              <div
                key={wd}
                className="text-[11px] font-bold uppercase tracking-wider text-[var(--theme-text-secondary)] py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="aspect-square rounded-xl" />;
              }

              const { dateStr, dayNum } = cell;
              const isStreak = streakDatesSet.has(dateStr);
              const isArchive = archiveDatesSet.has(dateStr);
              const isToday = dateStr === todayStr;
              const isFuture = dateStr > todayStr;
              const isSelected = dateStr === selectedDateStr;

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDateStr(dateStr)}
                  style={{
                    backgroundColor: isStreak
                      ? 'rgba(249, 115, 22, 0.16)'
                      : isArchive
                      ? 'rgba(16, 185, 129, 0.14)'
                      : 'var(--theme-bg-canvas)',
                    borderColor: isSelected
                      ? 'var(--theme-accent-primary)'
                      : isStreak
                      ? 'rgba(249, 115, 22, 0.55)'
                      : isArchive
                      ? 'rgba(16, 185, 129, 0.45)'
                      : isToday
                      ? 'var(--theme-accent-primary)'
                      : 'var(--theme-border-hairline)',
                  }}
                  className={`aspect-square rounded-xl border p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer ${
                    isSelected ? 'ring-2 ring-[var(--theme-accent-primary)] scale-[1.03]' : 'hover:brightness-110'
                  } ${isFuture ? 'opacity-50' : ''}`}
                >
                  <div className="w-full flex items-center justify-between px-0.5">
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isToday
                          ? 'text-[var(--theme-accent-primary)]'
                          : isStreak
                          ? 'text-orange-300'
                          : isArchive
                          ? 'text-emerald-300'
                          : 'text-[var(--theme-text-primary)]'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {isToday && (
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--theme-accent-primary)' }}
                        title="Today"
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-center flex-1">
                    {isStreak ? (
                      <Flame className="w-4 h-4 text-orange-400 fill-current" />
                    ) : isArchive ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : isToday ? (
                      <span className="text-[9px] font-bold uppercase text-[var(--theme-accent-primary)]">
                        Today
                      </span>
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-600/40" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Calendar Legend */}
          <div className="pt-3 border-t border-[var(--theme-border-hairline)] flex flex-wrap items-center gap-4 text-[11px] text-[var(--theme-text-secondary)]">
            <span className="flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400 fill-current" />
              <span>Streak Day (solved on date)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Archive Puzzle Solved</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: 'var(--theme-accent-primary)' }}
              />
              <span>Today</span>
            </span>
          </div>
        </div>

        {/* Selected Day Details Panel */}
        <div
          style={{
            backgroundColor: 'var(--theme-surface-card, #0f172a)',
            borderColor: 'var(--theme-border-hairline, #1e293b)',
          }}
          className="border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold uppercase text-[var(--theme-text-secondary)]">
                {selectedChallenge.dayOfWeek} · {selectedDateStr}
              </span>
              {selectedIsStreakDay ? (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/40 flex items-center gap-1">
                  <Flame className="w-3 h-3 fill-current" /> Streak Day
                </span>
              ) : selectedIsCompleted ? (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Solved
                </span>
              ) : selectedIsToday ? (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  Live Today
                </span>
              ) : selectedIsFuture ? (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                  Upcoming
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                  Missed Streak
                </span>
              )}
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-[var(--theme-text-primary)]">
                {selectedIsFuture ? 'Upcoming Daily Puzzle' : selectedChallenge.title}
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-1 leading-relaxed">
                {selectedIsFuture
                  ? 'Come back on this date to solve the puzzle live and keep your daily streak growing.'
                  : selectedChallenge.objective}
              </p>
            </div>

            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="border rounded-xl p-3.5 flex flex-col gap-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[var(--theme-text-secondary)]">Game</span>
                <span className="font-semibold text-[var(--theme-text-primary)]">
                  {selectedIsFuture ? 'Scheduled' : selectedChallenge.gameName}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--theme-text-secondary)]">Difficulty</span>
                <span className="font-semibold text-amber-400">
                  {selectedIsFuture ? '—' : selectedChallenge.difficulty}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--theme-text-secondary)]">Challenge Reward</span>
                <span className="font-mono font-bold text-amber-400">
                  +{selectedChallenge.points} XP · +{CHALLENGE_COMPLETION_COINS} Coins
                </span>
              </div>
            </div>

            {/* How Streaks Work Note */}
            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="border rounded-xl p-3.5 text-[11px] text-[var(--theme-text-secondary)] leading-relaxed flex flex-col gap-1.5"
            >
              <div className="font-bold text-[var(--theme-text-primary)] flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-orange-400" />
                <span>How Daily Streaks Count</span>
              </div>
              <p>
                Solve today’s live puzzle before midnight to add a flame day and extend your streak.
                Reaching 3-day and 7-day streaks unlocks bonus badges (+20 Coins each).
              </p>
            </div>
          </div>

          {/* Contextual Action Button */}
          {!selectedIsFuture && onSelectChallenge && (
            selectedIsToday || selectedIsCompleted || selectedIsUnlocked ? (
              <button
                type="button"
                onClick={() => onSelectChallenge(selectedChallenge)}
                className={`w-full py-2.5 px-4 rounded-xl bg-[var(--theme-accent-primary)] font-bold text-xs flex items-center justify-center gap-2 hover:brightness-110 transition-all cursor-pointer ${
                  currentTheme.category === 'light' ? 'text-white' : 'text-slate-950'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {selectedIsCompleted
                    ? 'Review Puzzle'
                    : selectedIsToday
                    ? "Play Today's Challenge"
                    : 'Play Unlocked Puzzle'}
                </span>
              </button>
            ) : selectedIsPast ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const res = unlockArchiveChallenge(
                      selectedChallenge.id,
                      ARCHIVE_UNLOCK_COST,
                      {
                        title: selectedChallenge.title,
                        date: selectedChallenge.date,
                      }
                    );
                    if (!res.success) {
                      setUnlockError(
                        res.error ||
                          `You need ${ARCHIVE_UNLOCK_COST} Coins to unlock and play this puzzle.`
                      );
                      return;
                    }
                    setUnlockError(null);
                    onSelectChallenge(selectedChallenge);
                  }}
                  style={{
                    backgroundColor: 'var(--theme-bg-canvas)',
                    borderColor: 'var(--theme-border-hairline)',
                    color: 'var(--theme-text-primary)',
                  }}
                  className="w-full py-2.5 px-4 rounded-xl border hover:border-yellow-400/60 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-yellow-400" />
                  <span>Unlock & Play Puzzle ({ARCHIVE_UNLOCK_COST} Coins)</span>
                </button>
                {unlockError && (
                  <p className="text-[11px] text-rose-400 text-center leading-snug">
                    {unlockError}
                  </p>
                )}
              </>
            ) : null
          )}
        </div>
      </div>
    </div>
  );
};

export default StreakCalendarPage;
