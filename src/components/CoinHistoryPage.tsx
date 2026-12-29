import React, { useContext, useMemo, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { CoinTransaction } from '../types';
import {
  ARCHIVE_UNLOCK_COST,
  BADGE_EARNED_COINS,
  CHALLENGE_COMPLETION_COINS,
} from '../services/challengeService';
import { ArrowLeft, ArrowUpDown, Coins } from 'lucide-react';
import { PaginationControls } from './PaginationControls';

interface CoinHistoryPageProps {
  onBack: () => void;
  onOpenChallenges: () => void;
}

type TypeFilter = 'all' | 'credit' | 'debit';
type SortOption =
  | 'time-desc'
  | 'time-asc'
  | 'amount-desc'
  | 'amount-asc'
  | 'credit-first'
  | 'debit-first';

const CATEGORY_LABELS: Record<CoinTransaction['category'], string> = {
  challenge: 'Challenge Reward',
  badge: 'Badge Reward',
  archive_unlock: 'Archive Unlock',
  referral: 'Referral Bonus',
  tournament: 'Tournament Reward',
  shop_purchase: 'Shop Purchase',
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

export const CoinHistoryPage: React.FC<CoinHistoryPageProps> = ({
  onBack,
  onOpenChallenges,
}) => {
  const { user } = useContext(AuthContext);
  const { currentTheme } = useContext(ThemeContext);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('time-desc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const transactions = user.coinTransactions || [];
  const currentBalance = user.coins ?? 0;

  const { totalAdded, totalDeducted } = useMemo(() => {
    let added = 0;
    let deducted = 0;
    for (const tx of transactions) {
      if (tx.type === 'credit') {
        added += tx.amount;
      } else {
        deducted += tx.amount;
      }
    }
    return { totalAdded: added, totalDeducted: deducted };
  }, [transactions]);

  const displayedTransactions = useMemo(() => {
    const filtered = transactions.filter((tx) => {
      if (typeFilter === 'all') return true;
      return tx.type === typeFilter;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'time-asc':
          return a.timestamp - b.timestamp;
        case 'amount-desc':
          if (b.amount !== a.amount) return b.amount - a.amount;
          return b.timestamp - a.timestamp;
        case 'amount-asc':
          if (a.amount !== b.amount) return a.amount - b.amount;
          return b.timestamp - a.timestamp;
        case 'credit-first':
          if (a.type !== b.type) return a.type === 'credit' ? -1 : 1;
          return b.timestamp - a.timestamp;
        case 'debit-first':
          if (a.type !== b.type) return a.type === 'debit' ? -1 : 1;
          return b.timestamp - a.timestamp;
        case 'time-desc':
        default:
          return b.timestamp - a.timestamp;
      }
    });
  }, [transactions, typeFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(displayedTransactions.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedTransactions = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedTransactions.slice(start, start + pageSize);
  }, [displayedTransactions, safePage, pageSize]);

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
          <span>Back</span>
        </button>

        <div className="text-right">
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--theme-text-primary)] tracking-tight">
            Coin Activity & Ledger
          </h1>
          <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
            Track coins earned from challenges, badges, and referrals, or spent on past puzzles
          </p>
        </div>
      </div>

      {/* Summary Strip */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--theme-border-hairline)]"
      >
        <div className="flex items-center justify-between sm:justify-start sm:gap-4 pt-1 sm:pt-0">
          <div className="w-11 h-11 rounded-xl bg-yellow-500/15 border border-yellow-500/30 text-yellow-400 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--theme-text-secondary)] block">
              Current Balance
            </span>
            <span className="text-2xl font-bold text-yellow-400 font-mono tabular-nums">
              {currentBalance} Coins
            </span>
          </div>
        </div>

        <div className="pt-4 sm:pt-0 sm:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)] block">
            Total Added
          </span>
          <span className="text-xl font-bold text-emerald-400 font-mono tabular-nums">
            +{totalAdded} Coins
          </span>
          <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">
            +{CHALLENGE_COMPLETION_COINS} challenge · +{BADGE_EARNED_COINS} badge · +100 referral
          </span>
        </div>

        <div className="pt-4 sm:pt-0 sm:pl-5 flex flex-col justify-center">
          <span className="text-xs font-medium text-[var(--theme-text-secondary)] block">
            Total Deducted
          </span>
          <span className="text-xl font-bold text-rose-400 font-mono tabular-nums">
            -{totalDeducted} Coins
          </span>
          <span className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">
            -{ARCHIVE_UNLOCK_COST} per previous-day puzzle unlock
          </span>
        </div>
      </div>

      {/* Controls & Transaction List */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-2xl overflow-hidden"
      >
        {/* Filter & Sort Toolbar */}
        <div className="p-4 sm:px-6 border-b border-[var(--theme-border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Segmented Type Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--theme-bg-canvas)]/70 border border-[var(--theme-border-hairline)] self-start">
            {(
              [
                { id: 'all', label: `All (${transactions.length})` },
                { id: 'credit', label: 'Added (+)' },
                { id: 'debit', label: 'Deducted (-)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                    : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Sort Options */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <label
              htmlFor="coin-sort-select"
              className="text-xs font-medium text-[var(--theme-text-secondary)] flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Sort by</span>
            </label>
            <select
              id="coin-sort-select"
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
                { value: 'amount-desc', label: 'Amount: Highest First' },
                { value: 'amount-asc', label: 'Amount: Lowest First' },
                { value: 'credit-first', label: 'Type: Added First' },
                { value: 'debit-first', label: 'Type: Deducted First' },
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

        {/* Transaction Rows */}
        {displayedTransactions.length > 0 ? (
          <>
          <ul className="divide-y divide-[var(--theme-border-hairline)]">
            {paginatedTransactions.map((tx) => {
              const isCredit = tx.type === 'credit';
              return (
                <li
                  key={tx.id}
                  className="px-4 sm:px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--theme-text-primary)] leading-snug">
                      {tx.reason}
                    </p>
                    <p className="text-xs text-[var(--theme-text-secondary)] font-mono tabular-nums mt-1">
                      <span>{formatDateTime(tx.timestamp)}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-sans">{CATEGORY_LABELS[tx.category]}</span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-base sm:text-lg font-bold font-mono tabular-nums block ${
                        isCredit ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isCredit ? `+${tx.amount}` : `-${tx.amount}`}
                    </span>
                    <span className="text-[11px] text-[var(--theme-text-secondary)] block">
                      {isCredit ? 'Added' : 'Deducted'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
          <PaginationControls
            currentPage={safePage}
            pageSize={pageSize}
            totalItems={displayedTransactions.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="entries"
            selectId="coin-page-size-select"
          />
          </>
        ) : (
          <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
            <Coins className="w-9 h-9 text-yellow-400/70" />
            <div>
              <h2 className="text-sm font-bold text-[var(--theme-text-primary)]">
                {transactions.length === 0
                  ? 'No coin activity recorded yet'
                  : 'No transactions match this filter'}
              </h2>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-1 max-w-md mx-auto leading-relaxed">
                {transactions.length === 0
                  ? currentBalance > 0
                    ? `Your current balance of ${currentBalance} Coins was earned before transaction history logging was enabled. New additions and deductions will appear here.`
                    : `Complete daily challenges (+${CHALLENGE_COMPLETION_COINS} Coins) or unlock badges (+${BADGE_EARNED_COINS} Coins) to earn coins, and spend ${ARCHIVE_UNLOCK_COST} Coins to unlock previous-day puzzles.`
                  : 'Switch the filter back to All to inspect every credit and debit entry.'}
              </p>
            </div>
            {transactions.length === 0 ? (
              <button
                type="button"
                onClick={onOpenChallenges}
                className="mt-1 px-4 py-2 rounded-xl bg-[var(--theme-accent-primary)] text-slate-950 font-bold text-xs hover:brightness-110 transition-all cursor-pointer"
              >
                Go to Daily Challenges
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setCurrentPage(1);
                }}
                className="mt-1 px-4 py-2 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] font-semibold text-xs hover:border-[var(--theme-accent-primary)] transition-colors cursor-pointer"
              >
                Show All Transactions
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CoinHistoryPage;
