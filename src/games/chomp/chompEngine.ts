import { AIDifficulty } from '../../types';

export interface ChompSizePreset {
  id: 'quick' | 'classic' | 'grand';
  label: string;
  rows: number;
  cols: number;
}

export const CHOMP_PRESETS: readonly ChompSizePreset[] = [
  { id: 'quick', label: '4×5', rows: 4, cols: 5 },
  { id: 'classic', label: '4×7', rows: 4, cols: 7 },
  { id: 'grand', label: '5×8', rows: 5, cols: 8 },
];

export interface ChompBoardState {
  rows: number;
  cols: number;
  /** Number of remaining squares in each row (monotonic non-increasing: rowLengths[0] >= rowLengths[1] >= ...) */
  rowLengths: number[];
  /** Last bite coordinate for highlight/feedback */
  lastMove?: { r: number; c: number; removedCount: number; actor: 'player1' | 'ai' | 'player2' };
}

export function createInitialChompBoard(rows = 4, cols = 7): ChompBoardState {
  return {
    rows,
    cols,
    rowLengths: Array.from({ length: rows }, () => cols),
  };
}

export function isCellRemaining(state: ChompBoardState, r: number, c: number): boolean {
  if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return false;
  return c < (state.rowLengths[r] ?? 0);
}

export function countRemainingCells(state: ChompBoardState): number {
  return state.rowLengths.reduce((sum, len) => sum + len, 0);
}

export function countBiteRemoval(state: ChompBoardState, r: number, c: number): number {
  if (!isCellRemaining(state, r, c)) return 0;
  let removed = 0;
  for (let row = r; row < state.rows; row++) {
    const len = state.rowLengths[row];
    if (len > c) {
      removed += len - c;
    }
  }
  return removed;
}

export function applyChompMove(
  state: ChompBoardState,
  r: number,
  c: number,
  actor: 'player1' | 'ai' | 'player2'
): ChompBoardState {
  const removedCount = countBiteRemoval(state, r, c);
  const nextRowLengths = state.rowLengths.map((len, row) => (row >= r ? Math.min(len, c) : len));
  return {
    rows: state.rows,
    cols: state.cols,
    rowLengths: nextRowLengths,
    lastMove: { r, c, removedCount, actor },
  };
}

export function getLegalMoves(state: ChompBoardState): Array<{ r: number; c: number }> {
  const moves: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < state.rows; r++) {
    const len = state.rowLengths[r];
    for (let c = 0; c < len; c++) {
      moves.push({ r, c });
    }
  }
  return moves;
}

export function isOnlyPoisonLeft(state: ChompBoardState): boolean {
  return state.rowLengths[0] === 1 && state.rowLengths.slice(1).every((l) => l === 0);
}

// ---------------------------------------------------------------------------
// Exact Game-Theoretic Memoized Solver (Young-Diagram P/N-Position Analysis)
// For 4x5 (126 states), 4x7 (330 states), and 5x8 (1,287 states), exact solving
// finishes in < 2ms.
// A position is a P-position (previous-player win / losing to move) iff every
// legal move leads to an N-position.
// Terminal position (only poison square [1,0,...,0] left) is a P-position:
// the player forced to move must eat the poison and loses.
// ---------------------------------------------------------------------------
const pPositionMemo = new Map<string, boolean>();

function stateKey(rowLengths: number[]): string {
  // Trim trailing zeros so equivalent positions share cache entries
  let end = rowLengths.length;
  while (end > 0 && rowLengths[end - 1] === 0) end--;
  return rowLengths.slice(0, end).join(',');
}

function isLosingPosition(rowLengths: number[]): boolean {
  const key = stateKey(rowLengths);
  if (key === '' || key === '1') return true;

  const cached = pPositionMemo.get(key);
  if (cached !== undefined) return cached;

  // Check if any non-poison move leads to a losing position for the opponent
  for (let r = 0; r < rowLengths.length; r++) {
    const len = rowLengths[r];
    if (len === 0) break;
    const minCol = r === 0 ? 1 : 0;
    for (let c = minCol; c < len; c++) {
      const next = rowLengths.map((l, idx) => (idx >= r ? Math.min(l, c) : l));
      if (isLosingPosition(next)) {
        pPositionMemo.set(key, false);
        return false;
      }
    }
  }

  pPositionMemo.set(key, true);
  return true;
}

export function findOptimalWinningMoves(state: ChompBoardState): Array<{ r: number; c: number }> {
  const winning: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < state.rows; r++) {
    const len = state.rowLengths[r];
    if (len === 0) break;
    const minCol = r === 0 ? 1 : 0;
    for (let c = minCol; c < len; c++) {
      const next = state.rowLengths.map((l, idx) => (idx >= r ? Math.min(l, c) : l));
      if (isLosingPosition(next)) {
        winning.push({ r, c });
      }
    }
  }
  return winning;
}

export function chooseChompAiMove(
  state: ChompBoardState,
  difficulty: AIDifficulty
): { r: number; c: number } {
  const allLegal = getLegalMoves(state);
  if (allLegal.length === 1) {
    // Forced to eat the poison square (0, 0)
    return allLegal[0];
  }

  const safeMoves = allLegal.filter((m) => !(m.r === 0 && m.c === 0));

  if (difficulty === 'Easy') {
    return safeMoves[Math.floor(Math.random() * safeMoves.length)];
  }

  const winningMoves = findOptimalWinningMoves(state);

  if (difficulty === 'Impossible') {
    if (winningMoves.length > 0) {
      return winningMoves[Math.floor(Math.random() * winningMoves.length)];
    }
    // Losing position: stall by taking the smallest single-corner bite to give opponent more chances to slip
    const sortedStall = [...safeMoves].sort(
      (a, b) => countBiteRemoval(state, a.r, a.c) - countBiteRemoval(state, b.r, b.c)
    );
    return sortedStall[0];
  }

  if (difficulty === 'Hard') {
    if (winningMoves.length > 0 && Math.random() < 0.85) {
      return winningMoves[Math.floor(Math.random() * winningMoves.length)];
    }
    const sortedStall = [...safeMoves].sort(
      (a, b) => countBiteRemoval(state, a.r, a.c) - countBiteRemoval(state, b.r, b.c)
    );
    return sortedStall[Math.floor(Math.random() * Math.min(3, sortedStall.length))];
  }

  // Medium: always spot the immediate kill shot leaving only the poison square,
  // and spot optimal moves ~45% of the time; otherwise play sensibly.
  const immediateWin = safeMoves.find((m) => {
    const next = applyChompMove(state, m.r, m.c, 'ai');
    return isOnlyPoisonLeft(next);
  });
  if (immediateWin) return immediateWin;

  if (winningMoves.length > 0 && Math.random() < 0.45) {
    return winningMoves[Math.floor(Math.random() * winningMoves.length)];
  }

  return safeMoves[Math.floor(Math.random() * safeMoves.length)];
}

export function formatChompNotation(r: number, c: number, removedCount: number, isPoison: boolean): string {
  if (isPoison) return `R1C1 ☠`;
  return `R${r + 1}C${c + 1} (-${removedCount})`;
}
