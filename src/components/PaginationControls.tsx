import React, { useContext } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ThemeContext } from '../contexts/ThemeContext';

export const PAGE_SIZE_OPTIONS = [5, 10, 25, 100] as const;

interface PaginationControlsProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel?: string;
  selectId?: string;
}

function buildPageList(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) {
    pages.push('ellipsis');
  }

  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }

  if (right < totalPages - 1) {
    pages.push('ellipsis');
  }

  pages.push(totalPages);
  return pages;
}

export const PaginationControls: React.FC<PaginationControlsProps> = ({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'items',
  selectId = 'page-size-select',
}) => {
  const { currentTheme } = useContext(ThemeContext);

  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, safePage * pageSize);
  const pageList = buildPageList(safePage, totalPages);

  return (
    <div
      style={{
        borderColor: 'var(--theme-border-hairline)',
      }}
      className="px-4 sm:px-6 py-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
    >
      {/* Left: Range & Per-Page Selector */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[var(--theme-text-secondary)] font-mono tabular-nums">
          Showing {startIndex}–{endIndex} of {totalItems} {itemLabel}
        </span>

        <div className="flex items-center gap-2">
          <label
            htmlFor={selectId}
            className="text-[var(--theme-text-secondary)] whitespace-nowrap"
          >
            Per page
          </label>
          <select
            id={selectId}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            style={{
              backgroundColor: 'var(--theme-bg-canvas)',
              borderColor: 'var(--theme-border-hairline)',
              color: 'var(--theme-text-primary)',
              colorScheme: currentTheme.category,
            }}
            className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold font-mono tabular-nums focus:outline-none focus:border-[var(--theme-accent-primary)] cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option
                key={size}
                value={size}
                style={{
                  backgroundColor: 'var(--theme-surface-card)',
                  color: 'var(--theme-text-primary)',
                }}
              >
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Right: Page Buttons */}
      <nav aria-label="Pagination" className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          style={{
            backgroundColor: 'var(--theme-bg-canvas)',
            borderColor: 'var(--theme-border-hairline)',
            color: 'var(--theme-text-primary)',
          }}
          className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors hover:border-[var(--theme-accent-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </button>

        {pageList.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-[var(--theme-text-secondary)] font-mono select-none"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === safePage ? 'page' : undefined}
              style={
                entry === safePage
                  ? {
                      backgroundColor: 'var(--theme-accent-primary)',
                      borderColor: 'var(--theme-accent-primary)',
                    }
                  : {
                      backgroundColor: 'var(--theme-bg-canvas)',
                      borderColor: 'var(--theme-border-hairline)',
                      color: 'var(--theme-text-primary)',
                    }
              }
              className={`min-w-[32px] px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                entry === safePage
                  ? currentTheme.category === 'light'
                    ? 'text-white'
                    : 'text-slate-950'
                  : 'hover:border-[var(--theme-accent-primary)]'
              }`}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          style={{
            backgroundColor: 'var(--theme-bg-canvas)',
            borderColor: 'var(--theme-border-hairline)',
            color: 'var(--theme-text-primary)',
          }}
          className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors hover:border-[var(--theme-accent-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </nav>
    </div>
  );
};

export default PaginationControls;
