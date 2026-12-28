import React, { useContext, useMemo, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { XpTransaction } from '../types';
import { getChallengeForDate } from '../services/challengeService';
import { LOGIN_STREAK_BONUSES } from '../services/achievementService';
import { RANK_TIERS, STARTING_BONUS_XP, getRankProgress } from '../services/xpService';
import { PaginationControls } from './PaginationControls';
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  Calculator,
  CheckCircle2,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';

interface XpHistoryPageProps {
  onBack: () => void;
  onOpenChallenges: () => void;
}

type CategoryFilter = 'all' | XpTransaction['category'];
type SortOption = 'time-desc' | 'time-asc' | 'amount-desc' | 'amount-asc';

interface DisplayXpEntry extends XpTransaction {
  isLegacyEstimate?: boolean;
  dateLabelOverride?: string;
}

const CATEGORY_LABELS: Record<XpTransaction['category'], string> = {
  challenge: 'Daily Challenge',
  daily_login: 'Daily Login',
  welcome_bonus: 'Starter Bonus',
  match: 'Match Bonus',
  tournament: 'Daily Tournament',
};

function formatDateTime(timestamp: number): string {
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

function parseDateToNoonTimestamp(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0).getTime();
}

export const XpHistoryPage: React.FC<XpHistoryPageProps> = ({
  onBack,
  onOpenChallenges,
}) => {
  const { user } = useContext(AuthContext);
  const { currentTheme } = useContext(ThemeContext);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('time-desc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const rankInfo = useMemo(() => getRankProgress(user.points || 0), [user.points]);

  // Combine persisted live xpTransactions with clean reconstruction of any pre-ledger XP
  const allEntries = useMemo<DisplayXpEntry[]>(() => {
    const recorded: DisplayXpEntry[] = [...(user.xpTransactions || [])];
    const recordedSum = recorded.reduce((acc, item) => acc + item.amount, 0);
    const totalPoints = Math.max(0, Math.round(user.points || 0));

    if (recordedSum >= totalPoints) {
      return recorded;
    }

    let remaining = totalPoints - recordedSum;
    const inferred: DisplayXpEntry[] = [];

    // 1. Check completed daily challenges not yet in recorded transactions
    const completedIds = [...(user.completedChallengeIds || [])].reverse();
    for (const id of completedIds) {
      if (remaining <= 0) break;
      if (id.startsWith('dc_')) {
        const dateStr = id.slice(3);
        const [y, m, d] = dateStr.split('-').map(Number);
        if (!y || !m || !d) continue;
        const ch = getChallengeForDate(new Date(y, m - 1, d));
        const alreadyLogged = recorded.some(
          (tx) => tx.category === 'challenge' && tx.reason.includes(ch.title)
        );
        if (!alreadyLogged && ch.points <= remaining) {
          inferred.push({
            id: `legacy_ch_${id}`,
            amount: ch.points,
            reason: `Completed Daily Challenge (${dateStr}): ${ch.title}`,
            category: 'challenge',
            timestamp: parseDateToNoonTimestamp(dateStr),
            isLegacyEstimate: true,
            dateLabelOverride: `${dateStr} (Recorded prior to timestamp ledger)`,
          });
          remaining -= ch.points;
        }
      }
    }

    // 2. Check latest daily login bonus if not yet logged
    if (
      remaining > 0 &&
      user.lastLoginBonus?.date &&
      user.lastLoginBonus.pointsAwarded > 0
    ) {
      const bonus = user.lastLoginBonus;
      const alreadyLogged = recorded.some(
        (tx) =>
          tx.category === 'daily_login' &&
          tx.reason.includes(`Day ${bonus.streakDay}`) &&
          tx.amount === bonus.pointsAwarded
      );
      if (!alreadyLogged && bonus.pointsAwarded <= remaining) {
        inferred.push({
          id: `legacy_login_${bonus.date}`,
          amount: bonus.pointsAwarded,
          reason: `Daily Login Streak Bonus (Day ${bonus.streakDay})`,
          category: 'daily_login',
          timestamp: parseDateToNoonTimestamp(bonus.date),
          isLegacyEstimate: true,
          dateLabelOverride: `${bonus.date} (Prior login bonus)`,
        });
        remaining -= bonus.pointsAwarded;
      }
    }

    // 3. Check starting challenger bonus (if configured > 0)
    const hasWelcome = recorded.some((tx) => tx.category === 'welcome_bonus');
    if (!hasWelcome && STARTING_BONUS_XP > 0 && remaining >= STARTING_BONUS_XP) {
      inferred.push({
        id: 'legacy_welcome_bonus',
        amount: STARTING_BONUS_XP,
        reason: 'Starting Challenger Bonus (Profile Created)',
        category: 'welcome_bonus',
        timestamp: 1,
        isLegacyEstimate: true,
        dateLabelOverride: 'Account creation baseline',
      });
      remaining -= STARTING_BONUS_XP;
    }

    // 4. Any remaining pre-ledger login/milestone XP
    if (remaining > 0) {
      inferred.push({
        id: 'legacy_prior_login_xp',
        amount: remaining,
        reason: 'Prior Daily Login & Milestone XP',
        category: 'daily_login',
        timestamp: 2,
        isLegacyEstimate: true,
        dateLabelOverride: 'Earned prior to timestamp ledger',
      });
    }

    return [...recorded, ...inferred];
  }, [user.xpTransactions, user.points, user.completedChallengeIds, user.lastLoginBonus]);

  const displayedEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allEntries.filter((tx) => {
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (q) {
        const hay = `${tx.reason} ${CATEGORY_LABELS[tx.category]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'time-asc':
          return a.timestamp - b.timestamp;
        case 'amount-desc':
          return b.amount - a.amount || b.timestamp - a.timestamp;
        case 'amount-asc':
          return a.amount - b.amount || b.timestamp - a.timestamp;
        case 'time-desc':
        default:
          return b.timestamp - a.timestamp;
      }
    });
  }, [allEntries, categoryFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(displayedEntries.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedEntries.slice(start, start + pageSize);
  }, [displayedEntries, safePage, pageSize]);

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
            XP History & Rank Progression
          </h1>
          <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
            Track where every XP came from with timestamps, calculation rules, and rank titles
          </p>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--theme-border-hairline)]"
      >
        <div className="flex items-center gap-4 pt-1 sm:pt-0">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--theme-text-secondary)] block">
              Total Points
            </span>
            <span className="text-2xl font-bold text-amber-400 font-mono tabular-nums">
              {rankInfo.points.toLocaleString()} XP
            </span>
          </div>
        </div>

        <div className="pt-4 sm:pt-0 sm:pl-5 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--theme-text-secondary)]">
              Current Rank Title
            </span>
            <span className="text-[11px] font-mono text-[var(--theme-text-secondary)] tabular-nums">
              Tier {rankInfo.tierNumber} of {rankInfo.totalTiers}
            </span>
          </div>
          <span className={`text-lg font-extrabold mt-0.5 ${rankInfo.currentTier.accentText}`}>
            {rankInfo.currentTier.title}
          </span>
          <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5 font-mono tabular-nums">
            {rankInfo.nextTier
              ? `${rankInfo.xpToNext.toLocaleString()} XP to ${rankInfo.nextTier.title}`
              : 'Maximum Rank Achieved'}
          </span>
        </div>

        <div className="pt-4 sm:pt-0 sm:pl-5 flex flex-col justify-center gap-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-medium text-[var(--theme-text-secondary)]">Rank Progress</span>
            <span className="font-mono font-bold text-[var(--theme-text-primary)] tabular-nums">
              {rankInfo.nextTier
                ? `${rankInfo.points.toLocaleString()} / ${rankInfo.nextTierPoints.toLocaleString()} XP (${rankInfo.progressPercent}%)`
                : `${rankInfo.points.toLocaleString()} XP · Max (100%)`}
            </span>
          </div>
          <div
            style={{ backgroundColor: 'var(--theme-bg-canvas)' }}
            className="w-full h-2 rounded-full overflow-hidden"
          >
            <div
              className="bg-gradient-to-r from-[var(--theme-accent-primary)] to-amber-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${rankInfo.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* MAIN SECTION: XP History Ledger List */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl overflow-hidden"
      >
        {/* Header + Filter & Sort Toolbar */}
        <div className="p-4 sm:px-6 border-b border-[var(--theme-border-hairline)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm sm:text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>XP History Log</span>
              <span className="text-xs font-mono font-normal text-[var(--theme-text-secondary)]">
                ({displayedEntries.length})
              </span>
            </h2>
            <span className="text-[11px] text-[var(--theme-text-secondary)]">
              Ordered newest first by default
            </span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Category Filter Tabs */}
            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="flex items-center gap-1 p-1 rounded-xl border self-start flex-wrap"
            >
              {(
                [
                  { id: 'all', label: `All (${allEntries.length})` },
                  { id: 'challenge', label: 'Daily Challenges' },
                  { id: 'tournament', label: 'Tournaments' },
                  { id: 'daily_login', label: 'Daily Login' },
                  { id: 'welcome_bonus', label: 'Starter Bonus' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === tab.id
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

            {/* Search & Sort */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 sm:flex-initial sm:w-52">
                <Search className="w-3.5 h-3.5 text-[var(--theme-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search XP source..."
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

              <div className="flex items-center gap-2">
                <label
                  htmlFor="xp-sort-select"
                  className="text-xs font-medium text-[var(--theme-text-secondary)] flex items-center gap-1 whitespace-nowrap"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Sort</span>
                </label>
                <select
                  id="xp-sort-select"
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
                    { value: 'time-desc', label: 'Time: Newest First' },
                    { value: 'time-asc', label: 'Time: Oldest First' },
                    { value: 'amount-desc', label: 'XP: Highest First' },
                    { value: 'amount-asc', label: 'XP: Lowest First' },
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
        </div>

        {/* XP Rows */}
        {displayedEntries.length > 0 ? (
          <>
            <ul className="divide-y divide-[var(--theme-border-hairline)]">
              {paginatedEntries.map((tx) => (
                <li
                  key={tx.id}
                  className="px-4 sm:px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--theme-text-primary)] leading-snug">
                      {tx.reason}
                    </p>
                    <p className="text-xs text-[var(--theme-text-secondary)] font-mono tabular-nums mt-1">
                      <span>{tx.dateLabelOverride || formatDateTime(tx.timestamp)}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-sans">{CATEGORY_LABELS[tx.category]}</span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-400 block">
                      +{tx.amount} XP
                    </span>
                    <span className="text-[11px] text-[var(--theme-text-secondary)] block">
                      Earned
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <PaginationControls
              currentPage={safePage}
              pageSize={pageSize}
              totalItems={displayedEntries.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              itemLabel="XP entries"
              selectId="xp-page-size-select"
            />
          </>
        ) : (
          <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
            <Sparkles className="w-9 h-9 text-amber-400/70" />
            <div>
              <h3 className="text-sm font-bold text-[var(--theme-text-primary)]">
                No XP entries match this filter
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-1 max-w-md mx-auto">
                Clear your search or category filter, or complete today’s daily puzzle to earn more XP.
              </p>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                style={{
                  backgroundColor: 'var(--theme-bg-canvas)',
                  borderColor: 'var(--theme-border-hairline)',
                  color: 'var(--theme-text-primary)',
                }}
                className="px-4 py-2 rounded-xl border font-semibold text-xs hover:border-[var(--theme-accent-primary)] transition-colors cursor-pointer"
              >
                Show All XP
              </button>
              <button
                type="button"
                onClick={onOpenChallenges}
                className={`px-4 py-2 rounded-xl bg-[var(--theme-accent-primary)] font-bold text-xs hover:brightness-110 transition-all cursor-pointer ${
                  currentTheme.category === 'light' ? 'text-white' : 'text-slate-950'
                }`}
              >
                Play Daily Challenge
              </button>
            </div>
          </div>
        )}
      </div>

      {/* How XP Is Calculated & How Rank Titles Are Given */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* How XP Is Calculated */}
        <div
          style={{
            backgroundColor: 'var(--theme-surface-card, #0f172a)',
            borderColor: 'var(--theme-border-hairline, #1e293b)',
          }}
          className="border rounded-2xl p-5 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex items-center gap-2.5">
            <Calculator className="w-4 h-4 text-[var(--theme-accent-primary)]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--theme-text-primary)]">
              How XP Is Calculated
            </h2>
          </div>

          <div className="flex flex-col gap-3 text-xs">
            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="border rounded-xl p-3.5 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--theme-text-primary)]">
                  Daily Challenges & Past Puzzles
                </span>
                <span className="font-mono font-bold text-amber-400">+100 to +180 XP</span>
              </div>
              <p className="text-[var(--theme-text-secondary)] leading-relaxed">
                Awarded on first solve of each puzzle based on puzzle difficulty (Easy: +100–130 XP,
                Medium: +120–150 XP, Hard: +160–180 XP).
              </p>
            </div>

            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="border rounded-xl p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--theme-text-primary)]">
                  Daily Login Streak Bonus
                </span>
                <span className="font-mono font-bold text-emerald-400">+25 to +150 XP/day</span>
              </div>
              <p className="text-[var(--theme-text-secondary)] leading-relaxed">
                Signing in on consecutive days scales your daily bonus up to Day 7+ (missing a day
                resets to Day 1):
              </p>
              <div className="grid grid-cols-7 gap-1 pt-1 text-center font-mono">
                {LOGIN_STREAK_BONUSES.map((xp, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: 'var(--theme-surface-card)',
                      borderColor: 'var(--theme-border-hairline)',
                    }}
                    className="border rounded-lg py-1.5 px-1"
                  >
                    <span className="text-[9px] text-[var(--theme-text-secondary)] block">
                      {idx === 6 ? 'D7+' : `D${idx + 1}`}
                    </span>
                    <span className="text-[11px] font-bold text-amber-400">+{xp}</span>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="border rounded-xl p-3.5 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--theme-text-primary)]">
                  Fresh Account Baseline
                </span>
                <span className="font-mono font-bold text-cyan-400">0 XP</span>
              </div>
              <p className="text-[var(--theme-text-secondary)] leading-relaxed">
                New accounts start at 0 XP, 0 games played, 0 wins, and 0 streak. All stats and
                XP grow as you play matches, solve Daily Challenges, and return each day.
              </p>
            </div>
          </div>
        </div>

        {/* How Rank Titles Are Given */}
        <div
          style={{
            backgroundColor: 'var(--theme-surface-card, #0f172a)',
            borderColor: 'var(--theme-border-hairline, #1e293b)',
          }}
          className="border rounded-2xl p-5 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <Award className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--theme-text-primary)]">
                How Rank Titles Are Given
              </h2>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--theme-text-secondary)] tabular-nums">
              {RANK_TIERS.length} Tiers
            </span>
          </div>

          <p className="text-xs text-[var(--theme-text-secondary)] leading-relaxed">
            Your player rank title updates automatically as soon as your Total XP crosses each tier
            threshold below:
          </p>

          <div className="flex flex-col gap-2.5">
            {RANK_TIERS.map((tier, idx) => {
              const isCurrent = rankInfo.currentTier.id === tier.id;
              const isReached = rankInfo.points >= tier.minXp;
              const rangeLabel =
                tier.maxXp !== null
                  ? `${tier.minXp.toLocaleString()} – ${tier.maxXp.toLocaleString()} XP`
                  : `${tier.minXp.toLocaleString()}+ XP`;

              return (
                <div
                  key={tier.id}
                  style={{
                    backgroundColor: 'var(--theme-bg-canvas)',
                    borderColor: isCurrent
                      ? 'var(--theme-accent-primary)'
                      : 'var(--theme-border-hairline)',
                  }}
                  className={`border rounded-xl p-3.5 flex items-start justify-between gap-3 ${
                    isCurrent ? 'ring-1 ring-[var(--theme-accent-primary)]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-[var(--theme-text-secondary)] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className={`text-sm font-extrabold ${tier.accentText}`}>
                        {tier.title}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          Current Rank
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--theme-text-secondary)] mt-1 leading-relaxed">
                      {tier.summary}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-xs font-mono font-bold text-[var(--theme-text-primary)] block tabular-nums">
                      {rangeLabel}
                    </span>
                    <span className="text-[11px] font-mono mt-0.5 inline-flex items-center gap-1 tabular-nums">
                      {isReached ? (
                        <span className="text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Unlocked
                        </span>
                      ) : (
                        <span className="text-[var(--theme-text-secondary)]">
                          {(tier.minXp - rankInfo.points).toLocaleString()} XP left
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default XpHistoryPage;
