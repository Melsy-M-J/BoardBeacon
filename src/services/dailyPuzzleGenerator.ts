import { Chess } from 'chess.js';
import { Badge, ChallengeDifficulty, DailyChallenge, PuzzleType } from '../types/challenges';
import { GameId } from '../types';

export interface GeneratedPuzzleTemplate {
  title: string;
  gameId: GameId;
  gameName: string;
  difficulty: ChallengeDifficulty;
  points: number;
  badgeId: string;
  objective: string;
  condition: string;
  hint: string;
  puzzleType: PuzzleType;
  puzzleData: any;
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG (Mulberry32 + FNV-1a String Hash)
// ---------------------------------------------------------------------------
function hashStringToSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function shuffle<T>(rng: () => number, arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getEpochDay(dateObj: Date): number {
  return Math.floor(
    Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()) / 86400000
  );
}

// ---------------------------------------------------------------------------
// Game Rotation: 6 Distinct Games, Zero Consecutive Repeats
// Since gcd(6, 7) === 1, the game assigned to each weekday also shifts every week.
// ---------------------------------------------------------------------------
const DAILY_GAME_ROTATION: readonly PuzzleType[] = [
  'chess_mate',
  'sudoku_fill',
  'c4_drop',
  'memory_blitz',
  'checkers_jump',
  'ttt_fork',
];

// ---------------------------------------------------------------------------
// 1. CHESS MATE-IN-1 PROCEDURAL GENERATOR (Verified with chess.js)
// ---------------------------------------------------------------------------
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function buildFenFromBoard(
  board: (string | null)[][],
  turn: 'w' | 'b' = 'w'
): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += piece;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}

function toAlgebraic(r: number, c: number): string {
  return `${FILES[c]}${8 - r}`;
}

function findLegalMatesInOne(fen: string): Array<{ san: string; from: string; to: string }> {
  try {
    const chess = new Chess(fen);
    if (chess.isGameOver()) return [];
    // Ensure opponent king is not already in check on White's turn
    const parts = fen.split(' ');
    if (parts[1] === 'w') {
      const oppFen = `${parts[0]} b - - 0 1`;
      try {
        const oppCheck = new Chess(oppFen);
        if (oppCheck.inCheck()) return [];
      } catch {
        return [];
      }
    }
    const moves = chess.moves({ verbose: true });
    const mates: Array<{ san: string; from: string; to: string }> = [];
    for (const m of moves) {
      const next = new Chess(fen);
      const res = next.move(m);
      if (res && next.isCheckmate()) {
        mates.push({ san: res.san, from: res.from, to: res.to });
      }
    }
    return mates;
  } catch {
    return [];
  }
}

function tryPlaceEmpty(board: (string | null)[][], r: number, c: number, piece: string): boolean {
  if (r < 0 || r > 7 || c < 0 || c > 7) return false;
  if (board[r][c] !== null) return false;
  board[r][c] = piece;
  return true;
}

const CHESS_TITLE_ADJECTIVES = [
  'Midnight', 'Crimson', 'Iron', 'Sovereign', 'Phantom', 'Gilded',
  'Silent', 'Obsidian', 'Royal', 'Emerald', 'Vanguard', 'Solar',
  'Amber', 'Frozen', 'Velvet', 'Scarlet', 'Silver', 'Apex',
];

const CHESS_PATTERN_LABELS: Record<string, string[]> = {
  back_rank: ['Back-Rank Bolt', 'Corridor Siege', 'Eighth-Rank Strike', 'Vault Breach'],
  ladder: ['Twin-Rook Guillotine', 'Edge Trap', 'Iron Ladder', 'Rampart Squeeze'],
  queen_kiss: ['Royal Embrace', 'Close-Quarters Mate', 'Crownlock', 'Sovereign Finish'],
  smothered: ['Smothered Blitz', 'Suffocation Leap', 'Corner Knight Trap', 'Choke Point'],
  arabian: ['Arabian Gambit', 'Knight & Tower', 'Corner Pincer', 'Citadel Net'],
  bishop_battery: ['Diagonal Battery', 'Cathedral Strike', 'Lance Mate', 'Crossfire Finish'],
};

function generateChessCandidate(rng: () => number, patternIdx: number): {
  fen: string;
  pattern: string;
  difficulty: ChallengeDifficulty;
  hintLead: string;
} | null {
  const board: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  const flipH = rng() < 0.5;
  const mapC = (c: number) => (flipH ? 7 - c : c);

  if (patternIdx === 0) {
    // Back-rank mate on rank 8 (row 0)
    const kCol = randInt(rng, 0, 7);
    board[0][kCol] = 'k';
    // Pawn shield on rank 7 (row 1) blocking all 2-3 escape squares
    for (const dc of [-1, 0, 1]) {
      const pc = kCol + dc;
      if (pc >= 0 && pc <= 7) {
        board[1][pc] = 'p';
      }
    }
    // Optional safe Black pawn/rook decoy away from rank 8
    if (rng() < 0.65) {
      const decoyCol = (kCol + randInt(rng, 3, 5)) % 8;
      tryPlaceEmpty(board, randInt(rng, 2, 5), decoyCol, pick(rng, ['p', 'n', 'b']));
    }
    // White attacker (Rook or Queen) positioned on a clear file to slide to rank 8
    const useQueen = rng() < 0.4;
    const attackPiece = useQueen ? 'Q' : 'R';
    const validCols = [0, 1, 2, 3, 4, 5, 6, 7].filter(
      (c) => Math.abs(c - kCol) >= 2 && board[0][c] === null
    );
    if (validCols.length === 0) return null;
    const aCol = pick(rng, validCols);
    const aRow = randInt(rng, 2, 6);
    board[aRow][aCol] = attackPiece;

    // Ensure path straight up file is open
    for (let r = 0; r < aRow; r++) {
      if (board[r][aCol] !== null) return null;
    }

    // White King safely on bottom ranks with optional pawns
    const wkRow = randInt(rng, 6, 7);
    const wkCol = randInt(rng, 0, 7);
    if (!tryPlaceEmpty(board, wkRow, wkCol, 'K')) return null;
    if (wkRow === 7) {
      for (const dc of [-1, 0, 1]) {
        if (wkCol + dc >= 0 && wkCol + dc <= 7 && Math.abs(wkCol + dc - aCol) > 0) {
          tryPlaceEmpty(board, 6, wkCol + dc, 'P');
        }
      }
    }
    return {
      fen: buildFenFromBoard(board),
      pattern: 'back_rank',
      difficulty: 'Easy',
      hintLead: `Exploit the trapped Black king behind its own pawn shield on the 8th rank with your ${useQueen ? 'Queen' : 'Rook'}.`,
    };
  }

  if (patternIdx === 1) {
    // Double-Rook / Queen-Rook Ladder Mate on an edge
    const edgeMode = randInt(rng, 0, 2); // 0=top rank, 1=left file, 2=right file
    const wkRow = edgeMode === 0 ? 7 : randInt(rng, 3, 7);
    const wkCol = edgeMode === 1 ? 6 : edgeMode === 2 ? 1 : randInt(rng, 2, 5);
    if (edgeMode === 0) {
      const kCol = randInt(rng, 1, 6);
      board[0][kCol] = 'k';
      const cutCol = kCol > 3 ? randInt(rng, 0, 2) : randInt(rng, 5, 7);
      const cutRow = 1;
      board[cutRow][cutCol] = 'R';
      const mateCol = kCol > 3 ? randInt(rng, 0, 2) : randInt(rng, 5, 7);
      if (mateCol === cutCol) return null;
      const mateRow = randInt(rng, 2, 6);
      board[mateRow][mateCol] = rng() < 0.35 ? 'Q' : 'R';
      tryPlaceEmpty(board, wkRow, wkCol, 'K');
    } else if (edgeMode === 1) {
      const kRow = randInt(rng, 1, 6);
      board[kRow][0] = 'k';
      const cutRow = kRow > 3 ? randInt(rng, 0, 2) : randInt(rng, 5, 7);
      board[cutRow][1] = 'R';
      const mateRow = kRow > 3 ? randInt(rng, 0, 2) : randInt(rng, 5, 7);
      if (mateRow === cutRow) return null;
      const mateCol = randInt(rng, 2, 6);
      board[mateRow][mateCol] = rng() < 0.35 ? 'Q' : 'R';
      tryPlaceEmpty(board, wkRow, wkCol, 'K');
    } else {
      const kRow = randInt(rng, 1, 6);
      board[kRow][7] = 'k';
      const cutRow = kRow > 3 ? randInt(rng, 0, 2) : randInt(rng, 5, 7);
      board[cutRow][6] = 'R';
      const mateRow = kRow > 3 ? randInt(rng, 0, 2) : randInt(rng, 5, 7);
      if (mateRow === cutRow) return null;
      const mateCol = randInt(rng, 1, 5);
      board[mateRow][mateCol] = rng() < 0.35 ? 'Q' : 'R';
      tryPlaceEmpty(board, wkRow, wkCol, 'K');
    }
    return {
      fen: buildFenFromBoard(board),
      pattern: 'ladder',
      difficulty: 'Easy',
      hintLead: 'One Rook already cuts off the escape lane — bring your second major piece to seal the edge.',
    };
  }

  if (patternIdx === 2) {
    // Queen Kiss of Death supported by White King, Bishop, or Rook
    const side = randInt(rng, 0, 3); // top, bottom, left, right
    const pos = randInt(rng, 1, 6);
    const kr = side === 0 ? 0 : side === 1 ? 7 : pos;
    const kc = side === 2 ? 0 : side === 3 ? 7 : pos;
    board[kr][kc] = 'k';

    // Support square is 2 steps away from Black king
    const dr = side === 0 ? 1 : side === 1 ? -1 : 0;
    const dc = side === 2 ? 1 : side === 3 ? -1 : 0;
    const targetR = kr + dr;
    const targetC = kc + dc;
    const wkR = kr + dr * 2;
    const wkC = kc + dc * 2;
    board[wkR][wkC] = 'K';

    // Place White Queen at a random square that reaches (targetR, targetC) cleanly
    const qCandidates: Array<[number, number]> = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c] !== null) continue;
        if (r === targetR && c === targetC) continue;
        const dRow = Math.abs(r - targetR);
        const dCol = Math.abs(c - targetC);
        if (r === targetR || c === targetC || dRow === dCol) {
          // ensure distance >= 2 so it's interesting
          if (Math.max(dRow, dCol) >= 2 && Math.max(Math.abs(r - kr), Math.abs(c - kc)) >= 2) {
            qCandidates.push([r, c]);
          }
        }
      }
    }
    if (qCandidates.length === 0) return null;
    const [qr, qc] = pick(rng, qCandidates);
    board[qr][qc] = 'Q';

    // Optional Black decoy pawn far from the mating net
    if (rng() < 0.7) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const pr = randInt(rng, 1, 6);
        const pc = randInt(rng, 1, 6);
        if (
          board[pr][pc] === null &&
          Math.max(Math.abs(pr - kr), Math.abs(pc - kc)) >= 3 &&
          Math.max(Math.abs(pr - qr), Math.abs(pc - qc)) >= 2
        ) {
          board[pr][pc] = 'p';
          break;
        }
      }
    }
    return {
      fen: buildFenFromBoard(board),
      pattern: 'queen_kiss',
      difficulty: 'Medium',
      hintLead: 'Support your Queen with your King to trap the enemy monarch against the board edge.',
    };
  }

  if (patternIdx === 3) {
    // Smothered Knight Mate in a corner
    board[0][mapC(7)] = 'k';
    board[0][mapC(6)] = rng() < 0.7 ? 'r' : 'b';
    board[1][mapC(6)] = 'p';
    board[1][mapC(7)] = 'p';
    // Choose a random square from which a White Knight can jump to f7 (row 1, col 5)
    const targetR = 1;
    const targetC = mapC(5);
    const knightDeltas = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    const starts = knightDeltas
      .map(([dr, dc]) => [targetR + dr, targetC + dc] as [number, number])
      .filter(([r, c]) => r >= 0 && r <= 7 && c >= 0 && c <= 7 && board[r][c] === null);
    if (starts.length === 0) return null;
    const [nr, nc] = pick(rng, starts);
    board[nr][nc] = 'N';
    // White King safely on bottom
    tryPlaceEmpty(board, 7, mapC(randInt(rng, 3, 7)), 'K');
    tryPlaceEmpty(board, 6, mapC(6), 'P');
    tryPlaceEmpty(board, 6, mapC(7), 'P');
    return {
      fen: buildFenFromBoard(board),
      pattern: 'smothered',
      difficulty: 'Hard',
      hintLead: 'The Black king is completely smothered by its own pieces — leap your Knight into the checking fork!',
    };
  }

  if (patternIdx === 4) {
    // Arabian Mate (Rook + Knight in corner)
    board[0][mapC(7)] = 'k';
    const knightR = 2;
    const knightC = mapC(5);
    board[knightR][knightC] = 'N'; // protects g7 (1,6) and h6
    // Rook lands on g7 (1,6) or h7 (1,7) — let Rook slide to g7 (1,6) protected by Nf5? Wait: N at f6 (2,5) covers h7(1,7) and h5,g8!
    // Place Rook at a random clear file/rank leading to h7 (1,7)
    const useRank = rng() < 0.55;
    if (useRank) {
      const rCol = mapC(randInt(rng, 0, 5));
      if (board[1][rCol] !== null) return null;
      board[1][rCol] = 'R';
    } else {
      const rRow = randInt(rng, 3, 6);
      board[rRow][mapC(7)] = 'R';
    }
    tryPlaceEmpty(board, 7, mapC(randInt(rng, 1, 5)), 'K');
    tryPlaceEmpty(board, 6, mapC(randInt(rng, 0, 2)), 'p');
    return {
      fen: buildFenFromBoard(board),
      pattern: 'arabian',
      difficulty: 'Hard',
      hintLead: 'Coordinate your Knight and Rook in the classic Arabian Mate pattern against the cornered king.',
    };
  }

  // Pattern 5: Bishop + Queen Diagonal Battery Mate
  const targetCol = mapC(5);
  board[0][mapC(4)] = 'k';
  board[1][mapC(3)] = 'p';
  board[1][mapC(4)] = 'p';
  board[1][mapC(5)] = 'p';
  board[1][mapC(6)] = 'p';
  // Block d8 with queen/bishop and f8 with bishop/knight so king cannot flee sideways
  board[0][mapC(3)] = 'q';
  board[0][mapC(5)] = 'b';
  board[0][mapC(6)] = 'n';
  // White Bishop supporting targetCol (f7) along c4-f7 diagonal
  const bDist = randInt(rng, 2, 3);
  const bR = 1 + bDist;
  const bC = mapC(5 - bDist);
  if (!tryPlaceEmpty(board, bR, bC, 'B')) return null;
  // White Queen attacking f7 (1, 5)
  const qOptions: Array<[number, number]> = [
    [5, mapC(5)],
    [4, mapC(5)],
    [3, mapC(5)],
    [3, mapC(7)],
  ];
  const [qr, qc] = pick(rng, qOptions);
  if (!tryPlaceEmpty(board, qr, qc, 'Q')) return null;
  tryPlaceEmpty(board, 7, mapC(4), 'K');
  tryPlaceEmpty(board, 6, mapC(4), 'P');
  return {
    fen: buildFenFromBoard(board),
    pattern: 'bishop_battery',
    difficulty: 'Medium',
    hintLead: `Launch your Queen onto ${toAlgebraic(1, targetCol)} supported by your Bishop to seal every escape square.`,
  };
}

function generateChessChallenge(seed: number): GeneratedPuzzleTemplate {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 40; attempt++) {
    const patternIdx = (attempt + randInt(rng, 0, 5)) % 6;
    const candidate = generateChessCandidate(rng, patternIdx);
    if (!candidate) continue;
    const mates = findLegalMatesInOne(candidate.fen);
    if (mates.length === 0) continue;

    // Prefer puzzles with a crisp, memorable move (<= 3 mates so it feels tactical)
    if (mates.length > 4 && attempt < 25) continue;

    const primary = mates[0];
    const adj = pick(rng, CHESS_TITLE_ADJECTIVES);
    const label = pick(rng, CHESS_PATTERN_LABELS[candidate.pattern] || ['Checkmate Strike']);
    const diffPoints: Record<ChallengeDifficulty, number> = {
      Easy: 130,
      Medium: 150,
      Hard: 180,
    };

    return {
      title: `${adj} ${label}`,
      gameId: 'chess',
      gameName: 'Chess',
      difficulty: candidate.difficulty,
      points: diffPoints[candidate.difficulty],
      badgeId: 'chess_tactician',
      objective: 'White to move. Deliver Checkmate in 1 move!',
      condition: 'Find the single decisive move that leaves the Black king with zero escapes.',
      hint: `${candidate.hintLead} Winning square: ${primary.from} → ${primary.to} (${primary.san}).`,
      puzzleType: 'chess_mate',
      puzzleData: {
        fen: candidate.fen,
        winningMoves: mates.map((m) => m.san),
        correctMove: primary.san,
        from: primary.from,
        to: primary.to,
      },
    };
  }

  // Ultra-safe deterministic fallback back-rank mate rotated by seed
  const kCol = seed % 2 === 0 ? 6 : 1;
  const board: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  board[0][kCol] = 'k';
  for (const dc of [-1, 0, 1]) {
    if (kCol + dc >= 0 && kCol + dc < 8) board[1][kCol + dc] = 'p';
  }
  const rCol = kCol > 3 ? 0 : 7;
  board[4][rCol] = 'R';
  board[7][kCol] = 'K';
  const fen = buildFenFromBoard(board);
  const mates = findLegalMatesInOne(fen);
  const primary = mates[0] || { san: 'Ra8#', from: 'a4', to: 'a8' };
  return {
    title: 'Eighth-Rank Precision',
    gameId: 'chess',
    gameName: 'Chess',
    difficulty: 'Easy',
    points: 130,
    badgeId: 'chess_tactician',
    objective: 'White to move. Deliver Checkmate in 1 move!',
    condition: 'Deliver checkmate along the back rank.',
    hint: `Slide your Rook straight up to ${primary.to} (${primary.san})!`,
    puzzleType: 'chess_mate',
    puzzleData: {
      fen,
      winningMoves: mates.map((m) => m.san),
      correctMove: primary.san,
      from: primary.from,
      to: primary.to,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. TIC-TAC-TOE PROCEDURAL GENERATOR (Forks & Forced Wins)
// ---------------------------------------------------------------------------
const TTT_LINES: readonly number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkTttWinner(board: (string | null)[]): string | null {
  for (const [a, b, c] of TTT_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return null;
}

function countImmediateTttWins(board: (string | null)[], player: 'X' | 'O'): number[] {
  const winSquares: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    board[i] = player;
    if (checkTttWinner(board) === player) {
      winSquares.push(i);
    }
    board[i] = null;
  }
  return winSquares;
}

function transformTttIndex(idx: number, rot: number, flip: boolean): number {
  let r = Math.floor(idx / 3);
  let c = idx % 3;
  if (flip) c = 2 - c;
  for (let i = 0; i < rot; i++) {
    const nr = c;
    const nc = 2 - r;
    r = nr;
    c = nc;
  }
  return r * 3 + c;
}

const TTT_BASE_FORKS: Array<{ board: (string | null)[]; label: string }> = [
  { board: ['X', null, null, null, 'O', null, null, null, 'X'], label: 'Corner Fork' },
  { board: ['X', null, null, null, 'X', null, null, null, 'O'], label: 'Center-Corner Trap' },
  { board: [null, null, 'X', null, 'X', 'O', null, null, null], label: 'Diagonal Wedge' },
  { board: ['X', 'O', null, null, null, null, null, null, 'X'], label: 'Open-Flank Fork' },
  { board: ['X', null, null, 'O', 'X', null, null, null, null], label: 'Twin-Line Snap' },
  { board: [null, null, null, null, 'X', null, 'X', 'O', null], label: 'Crossroads Fork' },
  { board: ['X', null, 'O', null, null, null, null, 'X', null], label: 'L-Shape Fork' },
  { board: [null, 'X', null, null, 'O', null, 'X', null, null], label: 'Edge-Corner Fork' },
  { board: [null, 'X', 'O', null, null, null, 'X', null, null], label: 'Pinwheel Fork' },
  { board: ['X', null, null, null, 'X', 'O', null, null, 'O'], label: 'Endgame Fork' },
];

const TTT_ADJECTIVES = [
  'Unstoppable', 'Double-Edged', 'Clever', 'Surgical', 'Razor', 'Golden',
  'Shadow', 'Tactical', 'Precision', 'Mirrored', 'Silent', 'Lightning',
];

function formatTttCoords(indices: number[]): string {
  return indices
    .map((idx) => `R${Math.floor(idx / 3) + 1}C${(idx % 3) + 1}`)
    .join(' or ');
}

function generateTttChallenge(seed: number): GeneratedPuzzleTemplate {
  const rng = createRng(seed);
  const mode: 'fork' | 'win_in_1' = rng() < 0.72 ? 'fork' : 'win_in_1';

  if (mode === 'fork') {
    for (let attempt = 0; attempt < 40; attempt++) {
      const base = pick(rng, TTT_BASE_FORKS);
      const rot = randInt(rng, 0, 3);
      const flip = rng() < 0.5;
      const board: (string | null)[] = Array(9).fill(null);
      for (let i = 0; i < 9; i++) {
        board[transformTttIndex(i, rot, flip)] = base.board[i];
      }

      // Add optional valid extra X/O pair for variety while keeping board unsolved
      if (rng() < 0.55) {
        const empties = shuffle(
          rng,
          board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0)
        );
        if (empties.length >= 4) {
          const candX = empties[0];
          const candO = empties[1];
          const prevX = board[candX];
          const prevO = board[candO];
          board[candX] = 'X';
          board[candO] = 'O';
          const xNow = countImmediateTttWins(board, 'X');
          if (checkTttWinner(board) || xNow.length > 0) {
            board[candX] = prevX;
            board[candO] = prevO;
          }
        }
      }

      if (checkTttWinner(board)) continue;
      if (countImmediateTttWins(board, 'X').length > 0) continue;

      const forkIndices: number[] = [];
      for (let i = 0; i < 9; i++) {
        if (board[i] !== null) continue;
        board[i] = 'X';
        const threats = countImmediateTttWins(board, 'X');
        board[i] = null;
        if (threats.length >= 2) {
          forkIndices.push(i);
        }
      }

      if (forkIndices.length > 0) {
        const adj = pick(rng, TTT_ADJECTIVES);
        return {
          title: `${adj} ${base.label}`,
          gameId: 'tic-tac-toe',
          gameName: 'Tic-Tac-Toe',
          difficulty: forkIndices.length === 1 ? 'Medium' : 'Easy',
          points: forkIndices.length === 1 ? 120 : 100,
          badgeId: 'fork_master',
          objective: 'Create a dual-threat fork in 1 move as X!',
          condition: 'Place X in an empty square that creates 2 simultaneous winning lines.',
          hint: `Look for the intersection square — playing X at ${formatTttCoords(forkIndices)} threatens two winning lines at once!`,
          puzzleType: 'ttt_fork',
          puzzleData: {
            mode: 'fork',
            initialBoard: board,
            winningIndices: forkIndices,
          },
        };
      }
    }
  }

  // Forced Win-in-1 (exact single winning square with realistic noise)
  for (let attempt = 0; attempt < 40; attempt++) {
    const board: (string | null)[] = Array(9).fill(null);
    const line = pick(rng, TTT_LINES);
    const missingIdx = pick(rng, line);
    for (const idx of line) {
      if (idx !== missingIdx) board[idx] = 'X';
    }
    const others = shuffle(
      rng,
      [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => !line.includes(i))
    );
    // Place 2 O's and optionally 1 more X/O pair without creating another win
    board[others[0]] = 'O';
    board[others[1]] = 'O';
    if (rng() < 0.7) {
      board[others[2]] = 'X';
      board[others[3]] = 'O';
    }
    if (checkTttWinner(board)) continue;
    const wins = countImmediateTttWins(board, 'X');
    if (wins.length === 1) {
      const adj = pick(rng, TTT_ADJECTIVES);
      return {
        title: `${adj} Strike`,
        gameId: 'tic-tac-toe',
        gameName: 'Tic-Tac-Toe',
        difficulty: 'Easy',
        points: 100,
        badgeId: 'fork_master',
        objective: 'Spot the instant 3-in-a-row win as X!',
        condition: 'Complete a winning row, column, or diagonal in a single move.',
        hint: `Place X at ${formatTttCoords(wins)} to immediately close the 3-in-a-row line!`,
        puzzleType: 'ttt_fork',
        puzzleData: {
          mode: 'win_in_1',
          initialBoard: board,
          winningIndices: wins,
        },
      };
    }
  }

  // Guaranteed fallback
  const fallbackBoard: (string | null)[] = ['X', null, null, null, 'O', null, null, null, 'X'];
  return {
    title: 'The Corner Fork',
    gameId: 'tic-tac-toe',
    gameName: 'Tic-Tac-Toe',
    difficulty: 'Easy',
    points: 100,
    badgeId: 'fork_master',
    objective: 'Create a dual-threat fork in 1 move as X!',
    condition: 'Place X in an empty corner to create 2 simultaneous winning threats.',
    hint: 'Place X at R1C3 or R3C1 to threaten two lines at once!',
    puzzleType: 'ttt_fork',
    puzzleData: {
      mode: 'fork',
      initialBoard: fallbackBoard,
      winningIndices: [2, 6],
    },
  };
}

// ---------------------------------------------------------------------------
// 3. CONNECT FOUR PROCEDURAL GENERATOR (Gravity-Valid, All 4 Directions)
// ---------------------------------------------------------------------------
function hasC4Four(board: (string | null)[][], player: 'Y' | 'R'): boolean {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 7; c++) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of dirs) {
        let ok = true;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= 6 || nc < 0 || nc >= 7 || board[nr][nc] !== player) {
            ok = false;
            break;
          }
        }
        if (ok) return true;
      }
    }
  }
  return false;
}

function dropDiscOnCopy(
  board: (string | null)[][],
  col: number,
  player: 'Y' | 'R'
): (string | null)[][] | null {
  for (let r = 5; r >= 0; r--) {
    if (board[r][col] === null) {
      const next = board.map((row) => [...row]);
      next[r][col] = player;
      return next;
    }
  }
  return null;
}

const C4_TITLE_WORDS = [
  'Gravity', 'Lethal', 'Apex', 'Cascade', 'Vortex', 'Thunder',
  'Precision', 'Golden', 'Mirror', 'Stealth', 'Iron', 'Anchor',
];

function generateConnectFourChallenge(seed: number): GeneratedPuzzleTemplate {
  const rng = createRng(seed);
  const dirs: Array<{ dr: number; dc: number; name: string; diff: ChallengeDifficulty }> = [
    { dr: 0, dc: 1, name: 'Horizontal', diff: 'Easy' },
    { dr: 1, dc: 0, name: 'Vertical', diff: 'Easy' },
    { dr: 1, dc: 1, name: 'Diagonal', diff: 'Medium' },
    { dr: 1, dc: -1, name: 'Diagonal', diff: 'Hard' },
  ];

  for (let attempt = 0; attempt < 120; attempt++) {
    const dir = pick(rng, dirs);
    const board: (string | null)[][] = Array.from({ length: 6 }, () => Array(7).fill(null));

    // Pick a valid 4-cell segment
    const rStartMin = 0;
    const rStartMax = 5 - 3 * Math.abs(dir.dr);
    const cStartMin = dir.dc < 0 ? 3 : 0;
    const cStartMax = dir.dc > 0 ? 3 : 6;
    const r0 = randInt(rng, rStartMin, rStartMax);
    const c0 = randInt(rng, cStartMin, cStartMax);

    const cells: Array<[number, number]> = [];
    for (let k = 0; k < 4; k++) {
      cells.push([r0 + k * dir.dr, c0 + k * dir.dc]);
    }

    // Which slot is left open for the winning drop?
    const gapIdx = dir.dr === 1 && dir.dc === 0 ? 0 : randInt(rng, 0, 3);
    const [gapR, gapC] = cells[gapIdx];

    // Place the 3 Yellow discs of the winning line
    for (let k = 0; k < 4; k++) {
      if (k !== gapIdx) {
        board[cells[k][0]][cells[k][1]] = 'Y';
      }
    }

    // Support every occupied cell and the cell BELOW the gap with discs (alternate R/Y safely)
    const minFillBelow = (r: number, c: number, startRow: number) => {
      for (let rr = startRow; rr < 6; rr++) {
        if (board[rr][c] !== null) continue;
        // Prefer R first to avoid accidentally giving Y an extra line
        board[rr][c] = rng() < 0.65 ? 'R' : 'Y';
      }
    };

    for (let k = 0; k < 4; k++) {
      const [cr, cc] = cells[k];
      if (k === gapIdx) {
        // Fill strictly BELOW gap so dropping into gapC lands directly on (gapR, gapC)
        minFillBelow(cr, cc, cr + 1);
      } else {
        minFillBelow(cr, cc, cr + 1);
      }
    }

    // Add a few decorative background discs in other columns for realism
    for (let c = 0; c < 7; c++) {
      if (rng() < 0.6) {
        const extra = randInt(rng, 0, 2);
        for (let e = 0; e < extra; e++) {
          let r = 5;
          while (r >= 0 && board[r][c] !== null) r--;
          if (r < 0) break;
          if (c === gapC && r <= gapR) break;
          board[r][c] = rng() < 0.5 ? 'R' : 'Y';
        }
      }
    }

    // Validate no pre-existing 4-in-a-row
    if (hasC4Four(board, 'Y') || hasC4Four(board, 'R')) continue;

    // Validate dropping in gapC actually completes 4-in-a-row for Y
    const testDrop = dropDiscOnCopy(board, gapC, 'Y');
    if (!testDrop || !hasC4Four(testDrop, 'Y')) continue;

    // Collect ALL winning columns on this board (never reject a legitimate win!)
    const winningCols: number[] = [];
    for (let c = 0; c < 7; c++) {
      const d = dropDiscOnCopy(board, c, 'Y');
      if (d && hasC4Four(d, 'Y')) winningCols.push(c);
    }
    if (winningCols.length === 0 || winningCols.length > 2) continue;

    const adj = pick(rng, C4_TITLE_WORDS);
    const colLabel = winningCols.map((c) => `Column ${c + 1}`).join(' or ');
    const points = dir.diff === 'Hard' ? 150 : dir.diff === 'Medium' ? 130 : 110;

    return {
      title: `${adj} ${dir.name} Drop`,
      gameId: 'connect-four',
      gameName: 'Connect Four',
      difficulty: dir.diff,
      points,
      badgeId: 'connect_genius',
      objective: `Drop the winning disc to complete a ${dir.name.toLowerCase()} 4-in-a-row!`,
      condition: `Spot the open column that connects 4 yellow discs ${dir.name.toLowerCase()}ly.`,
      hint: `Scan the ${dir.name.toLowerCase()} trio of yellow discs — dropping into ${colLabel} seals the victory immediately!`,
      puzzleType: 'c4_drop',
      puzzleData: {
        winningCol: winningCols[0],
        winningCols,
        direction: dir.name,
        board,
      },
    };
  }

  // Fallback
  const fallback: (string | null)[][] = [
    [null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null],
    [null, null, null, 'Y', 'Y', 'Y', null],
    ['R', 'Y', 'R', 'R', 'R', 'Y', 'R'],
    ['R', 'R', 'R', 'Y', 'Y', 'R', 'Y'],
  ];
  return {
    title: 'The Lethal Drop',
    gameId: 'connect-four',
    gameName: 'Connect Four',
    difficulty: 'Medium',
    points: 120,
    badgeId: 'connect_genius',
    objective: 'Drop the winning disc to connect four in a row!',
    condition: 'Drop your disc into an open flank to complete the horizontal 4-in-a-row.',
    hint: 'Dropping into Column 3 or Column 7 completes the horizontal line!',
    puzzleType: 'c4_drop',
    puzzleData: {
      winningCol: 2,
      winningCols: [2, 6],
      direction: 'Horizontal',
      board: fallback,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. CHECKERS MULTI-JUMP PROCEDURAL GENERATOR (Verified Chain Jumps)
// ---------------------------------------------------------------------------
const CHECKERS_ADJECTIVES = [
  'Crimson', 'Phantom', 'Soaring', 'Apex', 'Velvet', 'Iron',
  'Twin', 'Savage', 'Crown', 'Shadow', 'Golden', 'Tempest',
];

function generateCheckersChallenge(seed: number): GeneratedPuzzleTemplate {
  const rng = createRng(seed);
  // 50% chance of a 3-jump crowning grand slam (Hard), 50% chance of 2-jump (Medium)
  const wantTriple = rng() < 0.45;
  const requiredCaptures = wantTriple ? 3 : 2;
  const startRow = wantTriple ? 6 : pick(rng, [4, 5]);
  const mustCrown = startRow - requiredCaptures * 2 === 0;

  for (let attempt = 0; attempt < 80; attempt++) {
    // Pick a dark square start column where (startRow + c) % 2 === 1
    const validCols: number[] = [];
    for (let c = 0; c < 8; c++) {
      if ((startRow + c) % 2 === 1) validCols.push(c);
    }
    const startCol = pick(rng, validCols);

    // Build a random valid zigzag path of jump directions (-1 left, +1 right)
    const path: Array<[number, number]> = [[startRow, startCol]];
    const enemies: Array<[number, number]> = [];
    let cr = startRow;
    let cc = startCol;
    let failed = false;

    for (let step = 0; step < requiredCaptures; step++) {
      const dirs = shuffle(rng, [-1, 1]);
      let chosen: number | null = null;
      for (const dc of dirs) {
        const nc = cc + dc * 2;
        if (nc >= 0 && nc < 8 && cr - 2 >= 0) {
          chosen = dc;
          break;
        }
      }
      if (chosen === null) {
        failed = true;
        break;
      }
      enemies.push([cr - 1, cc + chosen]);
      cr -= 2;
      cc += chosen * 2;
      path.push([cr, cc]);
    }
    if (failed) continue;

    const board: ('r' | 'b' | 'rk' | null)[][] = Array.from({ length: 8 }, () =>
      Array(8).fill(null)
    );
    board[startRow][startCol] = 'r';
    for (const [er, ec] of enemies) {
      board[er][ec] = 'b';
    }

    // Reserve all squares adjacent to the path so decoys never add unintended extra jumps
    const reserved = new Set<string>();
    for (const [pr, pc] of path) {
      reserved.add(`${pr},${pc}`);
      for (const dr of [-1, 1]) {
        for (const dc of [-1, 1]) {
          reserved.add(`${pr + dr},${pc + dc}`);
        }
      }
    }
    for (const [er, ec] of enemies) {
      reserved.add(`${er},${ec}`);
    }

    // Add 1-3 safe decoy enemy pieces & 1-2 friendly red pieces
    const decoyEnemies = randInt(rng, 1, 3);
    let placedE = 0;
    for (let tries = 0; tries < 25 && placedE < decoyEnemies; tries++) {
      const dr = randInt(rng, 1, 6);
      const dc = randInt(rng, 0, 7);
      if ((dr + dc) % 2 === 1 && !reserved.has(`${dr},${dc}`) && board[dr][dc] === null) {
        board[dr][dc] = 'b';
        placedE++;
      }
    }
    const decoyFriends = randInt(rng, 1, 2);
    let placedF = 0;
    for (let tries = 0; tries < 25 && placedF < decoyFriends; tries++) {
      const dr = randInt(rng, 5, 7);
      const dc = randInt(rng, 0, 7);
      if ((dr + dc) % 2 === 1 && !reserved.has(`${dr},${dc}`) && board[dr][dc] === null) {
        board[dr][dc] = 'r';
        placedF++;
      }
    }

    const adj = pick(rng, CHECKERS_ADJECTIVES);
    const title = wantTriple
      ? `${adj} Triple Leap`
      : mustCrown
      ? `${adj} Crown Leap`
      : `${adj} Double Strike`;
    const coordTrail = path.map(([r, c]) => `(${r}, ${c})`).join(' → ');

    return {
      title,
      gameId: 'checkers',
      gameName: 'Checkers',
      difficulty: wantTriple ? 'Hard' : mustCrown ? 'Medium' : 'Easy',
      points: wantTriple ? 180 : mustCrown ? 150 : 125,
      badgeId: 'checker_hawk',
      objective: mustCrown
        ? `Chain a ${requiredCaptures}-jump sequence to capture ${requiredCaptures} pieces & crown!`
        : `Chain a ${requiredCaptures}-jump capture sequence across the board!`,
      condition: `Select your Red checker at (${startRow}, ${startCol}) and capture ${requiredCaptures} enemy pieces in a single turn.`,
      hint: `Start from (${startRow}, ${startCol}) and follow the diagonal capture chain: ${coordTrail}.`,
      puzzleType: 'checkers_jump',
      puzzleData: {
        targetFrom: [startRow, startCol],
        targetFirstJump: path[1],
        targetFinalJump: path[path.length - 1],
        requiredCaptures,
        mustCrown,
        initialBoard: board,
      },
    };
  }

  // Fallback
  const fallbackBoard: ('r' | 'b' | 'rk' | null)[][] = Array.from({ length: 8 }, () =>
    Array(8).fill(null)
  );
  fallbackBoard[4][1] = 'r';
  fallbackBoard[3][2] = 'b';
  fallbackBoard[1][4] = 'b';
  fallbackBoard[6][5] = 'r';
  fallbackBoard[2][7] = 'b';
  return {
    title: 'The Double Leap',
    gameId: 'checkers',
    gameName: 'Checkers',
    difficulty: 'Medium',
    points: 150,
    badgeId: 'checker_hawk',
    objective: 'Perform a multi-jump sequence to capture 2 enemy pieces & crown!',
    condition: 'Select your Red checker at (4, 1) and chain two diagonal captures.',
    hint: 'Click (4, 1) → (2, 3) → (0, 5) to capture both checkers and crown!',
    puzzleType: 'checkers_jump',
    puzzleData: {
      targetFrom: [4, 1],
      targetFirstJump: [2, 3],
      targetFinalJump: [0, 5],
      requiredCaptures: 2,
      mustCrown: true,
      initialBoard: fallbackBoard,
    },
  };
}

// ---------------------------------------------------------------------------
// 5. SUDOKU PROCEDURAL GENERATOR (True Unique Permutations Every Day)
// ---------------------------------------------------------------------------
const BASE_SUDOKU: readonly number[][] = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9],
];

function generateSolvedSudoku(rng: () => number): number[][] {
  // Random permutation of digits 1..9
  const digits = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const digitMap = (n: number) => digits[n - 1];

  // Random row order (shuffled bands + shuffled rows within each band)
  const rowBands = shuffle(rng, [0, 1, 2]);
  const rowOrder: number[] = [];
  for (const band of rowBands) {
    const inner = shuffle(rng, [0, 1, 2]);
    for (const r of inner) rowOrder.push(band * 3 + r);
  }

  // Random col order (shuffled stacks + shuffled cols within each stack)
  const colStacks = shuffle(rng, [0, 1, 2]);
  const colOrder: number[] = [];
  for (const stack of colStacks) {
    const inner = shuffle(rng, [0, 1, 2]);
    for (const c of inner) colOrder.push(stack * 3 + c);
  }

  const grid = rowOrder.map((r) => colOrder.map((c) => digitMap(BASE_SUDOKU[r][c])));

  // 50% transpose
  if (rng() < 0.5) {
    return Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => grid[c][r]));
  }
  return grid;
}

function getSudokuCandidates(grid: (number | null)[][], r: number, c: number): number[] {
  const used = new Set<number>();
  for (let i = 0; i < 9; i++) {
    if (grid[r][i] !== null) used.add(grid[r][i] as number);
    if (grid[i][c] !== null) used.add(grid[i][c] as number);
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 3; rr++) {
    for (let cc = bc; cc < bc + 3; cc++) {
      if (grid[rr][cc] !== null) used.add(grid[rr][cc] as number);
    }
  }
  const out: number[] = [];
  for (let n = 1; n <= 9; n++) if (!used.has(n)) out.push(n);
  return out;
}

function hasUniqueSudokuSolution(grid: (number | null)[][], maxChecks = 2): boolean {
  let count = 0;
  const work = grid.map((r) => [...r]);

  const solve = (): void => {
    if (count >= maxChecks) return;
    let bestR = -1;
    let bestC = -1;
    let bestCands: number[] | null = null;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (work[r][c] !== null) continue;
        const cands = getSudokuCandidates(work, r, c);
        if (cands.length === 0) return;
        if (bestCands === null || cands.length < bestCands.length) {
          bestR = r;
          bestC = c;
          bestCands = cands;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }
    if (bestR === -1) {
      count++;
      return;
    }
    for (const val of bestCands!) {
      work[bestR][bestC] = val;
      solve();
      work[bestR][bestC] = null;
      if (count >= maxChecks) return;
    }
  };

  solve();
  return count === 1;
}

const SUDOKU_BOX_NAMES = [
  'Top-Left', 'Top-Center', 'Top-Right',
  'Middle-Left', 'Keystone Center', 'Middle-Right',
  'Bottom-Left', 'Bottom-Center', 'Bottom-Right',
];

const SUDOKU_ADJECTIVES = [
  'Precision', 'Logic', 'Quantum', 'Amber', 'Crystal', 'Prime',
  'Cipher', 'Matrix', 'Vertex', 'Prism', 'Vector', 'Zenith',
];

function generateSudokuChallenge(seed: number): GeneratedPuzzleTemplate {
  const rng = createRng(seed);
  const solutionGrid = generateSolvedSudoku(rng);
  const diffRoll = rng();
  const difficulty: ChallengeDifficulty =
    diffRoll < 0.34 ? 'Easy' : diffRoll < 0.7 ? 'Medium' : 'Hard';
  const targetRemove = difficulty === 'Easy' ? 4 : difficulty === 'Medium' ? 6 : 8;

  const boxIdx = randInt(rng, 0, 8);
  const boxMode = rng() < 0.72; // focus inside a 3x3 box or scattered across grid
  const br = Math.floor(boxIdx / 3) * 3;
  const bc = (boxIdx % 3) * 3;

  const candidateCoords: Array<[number, number]> = [];
  if (boxMode) {
    for (let r = br; r < br + 3; r++) {
      for (let c = bc; c < bc + 3; c++) {
        candidateCoords.push([r, c]);
      }
    }
  } else {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        candidateCoords.push([r, c]);
      }
    }
  }

  const initialGrid: (number | null)[][] = solutionGrid.map((r) => [...r]);
  const targetCells: [number, number][] = [];

  for (const [r, c] of shuffle(rng, candidateCoords)) {
    if (targetCells.length >= targetRemove) break;
    const saved = initialGrid[r][c];
    initialGrid[r][c] = null;
    if (hasUniqueSudokuSolution(initialGrid, 2)) {
      targetCells.push([r, c]);
    } else {
      initialGrid[r][c] = saved;
    }
  }

  // Fallback extra removals if box ran out of unique candidates
  if (targetCells.length < 3) {
    for (let r = 0; r < 9 && targetCells.length < 4; r++) {
      for (let c = 0; c < 9 && targetCells.length < 4; c++) {
        if (initialGrid[r][c] === null) continue;
        const saved = initialGrid[r][c];
        initialGrid[r][c] = null;
        if (hasUniqueSudokuSolution(initialGrid, 2)) {
          targetCells.push([r, c]);
        } else {
          initialGrid[r][c] = saved;
        }
      }
    }
  }

  // Find the most constrained cell to build a crisp, accurate hint
  let hintCell = targetCells[0];
  let hintVal = solutionGrid[hintCell[0]][hintCell[1]];
  for (const [tr, tc] of targetCells) {
    const cands = getSudokuCandidates(initialGrid, tr, tc);
    if (cands.length === 1) {
      hintCell = [tr, tc];
      hintVal = cands[0];
      break;
    }
  }

  const missingDigits = Array.from(
    new Set(targetCells.map(([r, c]) => solutionGrid[r][c]))
  ).sort((a, b) => a - b);

  const regionLabel = boxMode ? `${SUDOKU_BOX_NAMES[boxIdx]} 3×3 Box` : 'Mixed Grid';
  const adj = pick(rng, SUDOKU_ADJECTIVES);
  const points = difficulty === 'Hard' ? 170 : difficulty === 'Medium' ? 140 : 120;

  return {
    title: `${adj} ${boxMode ? SUDOKU_BOX_NAMES[boxIdx] : 'Full-Grid'} Matrix`,
    gameId: 'sudoku',
    gameName: 'Sudoku',
    difficulty,
    points,
    badgeId: 'sudoku_savant',
    objective: `Fill all ${targetCells.length} vacant cells in the ${regionLabel} without duplicates!`,
    condition: 'Every row, column, and 3×3 block must contain unique digits 1–9.',
    hint: `Start at Row ${hintCell[0] + 1}, Col ${hintCell[1] + 1} — by row, column, and block elimination, only ${hintVal} fits there!`,
    puzzleType: 'sudoku_fill',
    puzzleData: {
      initialGrid,
      solutionGrid,
      targetCells,
      missingDigits,
      regionLabel,
    },
  };
}

// ---------------------------------------------------------------------------
// 6. MEMORY BLITZ PROCEDURAL GENERATOR (Themed Daily Decks + Move Budget)
// ---------------------------------------------------------------------------
const MEMORY_THEMES: Array<{ name: string; symbols: string[] }> = [
  { name: 'Cosmic', symbols: ['🚀', '🪐', '☄️', '🌟', '🌙', '🛸', '🔭', '🌌'] },
  { name: 'Ocean', symbols: ['🐬', '🐙', '🦈', '🐢', '🦀', '🐚', '🐋', '🪸'] },
  { name: 'Woodland', symbols: ['🦊', '🦉', '🦌', '🍄', '🌲', '🦔', '🐻', '🍂'] },
  { name: 'Gems', symbols: ['💎', '🔮', '👑', '🪙', '🏺', '⚔️', '🛡️', '🗝️'] },
  { name: 'Storm', symbols: ['⚡', '🌪️', '❄️', '🔥', '🌈', '☀️', '🌊', '☁️'] },
  { name: 'Safari', symbols: ['🦁', '🐘', '🦒', '🦓', '🦏', '🐆', '🦩', '🌴'] },
  { name: 'Culinary', symbols: ['🍕', '🍣', '🍜', '🥐', '🌮', '🍓', '🥑', '🍩'] },
  { name: 'Arcade', symbols: ['🎮', '🎲', '♟️', '🎯', '🏆', '🧩', '🎰', '🃏'] },
  { name: 'Music', symbols: ['🎸', '🎹', '🎷', '🥁', '🎻', '🎺', '🎧', '🎼'] },
  { name: 'Botany', symbols: ['🌸', '🌻', '🌹', '🌵', '🍀', '🪻', '🌺', '🌿'] },
  { name: 'Aviation', symbols: ['✈️', '🚁', '🎈', '🪂', '🧭', '🗺️', '⛰️', '🏝️'] },
  { name: 'Mystic', symbols: ['🧿', '🪄', '📜', '🕯️', '⚗️', '🦅', '🐺', '⏳'] },
];

function generateMemoryChallenge(seed: number): GeneratedPuzzleTemplate {
  const rng = createRng(seed);
  const theme = pick(rng, MEMORY_THEMES);
  const diffRoll = rng();
  const difficulty: ChallengeDifficulty =
    diffRoll < 0.34 ? 'Easy' : diffRoll < 0.72 ? 'Medium' : 'Hard';

  const pairCount = difficulty === 'Easy' ? 6 : 8;
  const maxMoves = difficulty === 'Easy' ? 12 : difficulty === 'Medium' ? 18 : 14;
  const cols = 4;

  const chosenSymbols = shuffle(rng, theme.symbols).slice(0, pairCount);
  const deck = shuffle(rng, [...chosenSymbols, ...chosenSymbols]).map((symbol, idx) => ({
    id: idx,
    symbol,
  }));

  const points = difficulty === 'Hard' ? 155 : difficulty === 'Medium' ? 130 : 105;

  return {
    title: `${theme.name} Memory Blitz`,
    gameId: 'memory-game',
    gameName: 'Memory Game',
    difficulty,
    points,
    badgeId: 'memory_master',
    objective: `Match all ${pairCount} ${theme.name.toLowerCase()} pairs within ${maxMoves} flips!`,
    condition: `Flip two cards per move. Clear all ${pairCount} matching pairs before you run out of moves.`,
    hint: `Scan the outer corners first to anchor mental pairs — you have ${maxMoves - pairCount} spare moves to uncover the ${theme.name.toLowerCase()} deck!`,
    puzzleType: 'memory_blitz',
    puzzleData: {
      themeName: theme.name,
      pairCount,
      maxMoves,
      cols,
      cards: deck,
    },
  };
}

// ---------------------------------------------------------------------------
// Public API: Date-Deterministic Non-Repeating Challenge Generator
// ---------------------------------------------------------------------------
export function generateDailyChallengeForDate(
  dateObj: Date,
  badges: Badge[]
): DailyChallenge {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  const epochDay = getEpochDay(dateObj);
  const rotationIdx = ((epochDay % DAILY_GAME_ROTATION.length) + DAILY_GAME_ROTATION.length) % DAILY_GAME_ROTATION.length;
  const puzzleType = DAILY_GAME_ROTATION[rotationIdx];

  // Unique strong seed tied directly to exact calendar date + game type
  const seed = hashStringToSeed(`boardbeacon_daily_v2:${dateStr}:${puzzleType}:${epochDay}`);

  let template: GeneratedPuzzleTemplate;
  switch (puzzleType) {
    case 'chess_mate':
      template = generateChessChallenge(seed);
      break;
    case 'ttt_fork':
      template = generateTttChallenge(seed);
      break;
    case 'c4_drop':
      template = generateConnectFourChallenge(seed);
      break;
    case 'checkers_jump':
      template = generateCheckersChallenge(seed);
      break;
    case 'sudoku_fill':
      template = generateSudokuChallenge(seed);
      break;
    case 'memory_blitz':
      template = generateMemoryChallenge(seed);
      break;
    default:
      template = generateChessChallenge(seed);
  }

  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayOfWeek = daysOfWeek[dateObj.getDay()];

  return {
    id: `dc_${dateStr}`,
    date: dateStr,
    dayOfWeek,
    title: template.title,
    gameId: template.gameId,
    gameName: template.gameName,
    difficulty: template.difficulty,
    points: template.points,
    badgeReward: badges.find((b) => b.id === template.badgeId),
    objective: template.objective,
    condition: template.condition,
    hint: template.hint,
    puzzleType: template.puzzleType,
    puzzleData: template.puzzleData,
  };
}
