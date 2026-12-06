import { DailyChallenge, Badge } from '../types/challenges';

export const CHALLENGE_COMPLETION_COINS = 10;
export const BADGE_EARNED_COINS = 20;
export const ARCHIVE_UNLOCK_COST = 100;

export const ALL_BADGES: Badge[] = [
  {
    id: 'daily_starter',
    name: 'Daily Spark',
    description: 'Completed your first Daily Challenge on BoardBeacon.',
    icon: '⚡',
    rarity: 'Common',
  },
  {
    id: 'archive_scholar',
    name: 'Archive Explorer',
    description: 'Solved a previous-day puzzle from the Weekly Challenges Archive.',
    icon: '📜',
    rarity: 'Common',
  },
  {
    id: 'fork_master',
    name: 'Master of the Fork',
    description: 'Executed an unstoppable dual-threat fork in Tic-Tac-Toe.',
    icon: '🍴',
    rarity: 'Common',
  },
  {
    id: 'chess_tactician',
    name: 'Grandmaster Vision',
    description: 'Solved a tactical Chess Checkmate daily puzzle.',
    icon: '♟️',
    rarity: 'Rare',
  },
  {
    id: 'connect_genius',
    name: 'Four-Sight',
    description: 'Engineered a winning Connect Four disc drop in a Daily Challenge.',
    icon: '🎯',
    rarity: 'Rare',
  },
  {
    id: 'checker_hawk',
    name: 'Crown Reaper',
    description: 'Pulled off a multi-jump sequence to win a Checkers challenge.',
    icon: '🦅',
    rarity: 'Rare',
  },
  {
    id: 'sudoku_savant',
    name: 'Matrix Savant',
    description: 'Solved a Sudoku precision grid Daily Challenge.',
    icon: '🔢',
    rarity: 'Rare',
  },
  {
    id: 'hard_puzzle_victor',
    name: 'Crucible Solver',
    description: 'Conquered a Hard-difficulty Daily Challenge puzzle.',
    icon: '🛡️',
    rarity: 'Rare',
  },
  {
    id: 'streak_3',
    name: 'Triple Threat',
    description: 'Maintained a 3-day Daily Challenge completion streak.',
    icon: '🔥',
    rarity: 'Rare',
  },
  {
    id: 'challenge_collector_5',
    name: 'Puzzle Enthusiast',
    description: 'Completed 5 Daily Challenges across your BoardBeacon career.',
    icon: '🧩',
    rarity: 'Rare',
  },
  {
    id: 'streak_7',
    name: 'Weekly Champion',
    description: 'Conquered 7 Daily Challenges in a row without breaking streak.',
    icon: '👑',
    rarity: 'Epic',
  },
  {
    id: 'challenge_collector_10',
    name: 'Enigma Veteran',
    description: 'Completed 10 Daily Challenges across your BoardBeacon career.',
    icon: '🗝️',
    rarity: 'Epic',
  },
  {
    id: 'streak_14',
    name: 'Fortnight Tactician',
    description: 'Sustained a 14-day Daily Challenge streak without missing a beat.',
    icon: '☄️',
    rarity: 'Epic',
  },
  {
    id: 'puzzle_perfectionist',
    name: 'Beacon Legend',
    description: 'Accumulated over 1,000 XP across BoardBeacon challenges and matches.',
    icon: '🏆',
    rarity: 'Legendary',
  },
  {
    id: 'points_2500',
    name: 'Astral Sovereign',
    description: 'Reached 2,500+ total XP across challenges and daily play.',
    icon: '🌌',
    rarity: 'Legendary',
  },
  {
    id: 'streak_30',
    name: 'Eternal Flame',
    description: 'Held an extraordinary 30-day Daily Challenge streak.',
    icon: '💎',
    rarity: 'Legendary',
  },
];

// Pre-defined calendar challenges library
const CHALLENGE_POOL: Omit<DailyChallenge, 'id' | 'date' | 'dayOfWeek'>[] = [
  {
    title: "Scholar's Infiltration",
    gameId: 'chess',
    gameName: 'Chess',
    difficulty: 'Medium',
    points: 150,
    badgeReward: ALL_BADGES.find((b) => b.id === 'chess_tactician'),
    objective: 'White to move. Deliver Checkmate in 1 move!',
    condition: 'Strike f7 with your Queen to eliminate all king escape squares.',
    hint: 'Your Queen on f3 supported by Bishop on c4 can strike f7 (Qxf7#). Taking with the Queen seals the e7 square and delivers checkmate, whereas the Bishop check allows the king to escape to e7!',
    puzzleType: 'chess_mate',
    puzzleData: {
      fen: 'r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 4',
      winningMoves: ['Qxf7#'],
      correctMove: 'Qxf7#',
      from: 'f3',
      to: 'f7',
    },
  },
  {
    title: 'The Unstoppable Corner Fork',
    gameId: 'tic-tac-toe',
    gameName: 'Tic-Tac-Toe',
    difficulty: 'Easy',
    points: 100,
    badgeReward: ALL_BADGES.find((b) => b.id === 'fork_master'),
    objective: 'Create a dual-threat fork in 1 move as X!',
    condition: 'Place X in an unoccupied corner to create 2 simultaneous winning threats.',
    hint: 'Place X in the top-right corner (R1C3) or bottom-left corner (R3C1) to threaten both the adjacent row and column at once!',
    puzzleType: 'ttt_fork',
    puzzleData: {
      initialBoard: [
        'X', null, null,
        null, 'O', null,
        null, null, 'X',
      ],
      winningIndices: [2, 6], // R1C3 or R3C1
    },
  },
  {
    title: 'The Lethal Drop',
    gameId: 'connect-four',
    gameName: 'Connect Four',
    difficulty: 'Medium',
    points: 120,
    badgeReward: ALL_BADGES.find((b) => b.id === 'connect_genius'),
    objective: 'Drop the winning Yellow disc to connect four in a row!',
    condition: 'Drop your disc into an open flank to complete the horizontal 4-in-a-row.',
    hint: 'Look closely at the 3 Yellow discs in row 3 across Columns 4, 5, and 6. You can complete the 4-in-a-row by dropping into either open flank: Column 3 (button ↓ 3) or Column 7 (button ↓ 7)!',
    puzzleType: 'c4_drop',
    puzzleData: {
      winningCol: 2, // 0-indexed column 2 (Col 3)
      winningCols: [2, 6], // Column 3 or Column 7 both complete the horizontal line!
      board: [
        [null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null],
        [null, null, null, 'Y', 'Y', 'Y', null], // Col 2 or Col 6 completes 4-in-a-row!
        ['R', 'Y', 'R', 'R', 'R', 'Y', 'R'],
        ['R', 'R', 'R', 'Y', 'Y', 'R', 'Y'],
      ],
    },
  },
  {
    title: 'The Back-Rank Bolt',
    gameId: 'chess',
    gameName: 'Chess',
    difficulty: 'Easy',
    points: 130,
    badgeReward: ALL_BADGES.find((b) => b.id === 'chess_tactician'),
    objective: 'White to move. Strike with Back-Rank Checkmate in 1 move!',
    condition: 'Exploit Black\'s pawns blocking their king on the 8th rank.',
    hint: 'Move your active Rook on e2 all the way to the 8th rank (Re8#) to trap the king behind its pawn shield.',
    puzzleType: 'chess_mate',
    puzzleData: {
      fen: '6k1/5ppp/8/8/8/8/4R1PP/6K1 w - - 0 1',
      winningMoves: ['Re8#'],
      correctMove: 'Re8#',
      from: 'e2',
      to: 'e8',
    },
  },
  {
    title: 'The Double Leap',
    gameId: 'checkers',
    gameName: 'Checkers',
    difficulty: 'Hard',
    points: 160,
    badgeReward: ALL_BADGES.find((b) => b.id === 'checker_hawk'),
    objective: 'Perform a multi-jump sequence to capture 2 AI pieces & crown!',
    condition: 'Select your advanced Red piece at (4, 1) and leap over both enemy checkers to the back row.',
    hint: 'Click your Red checker at (4, 1), jump diagonally over the AI checker to (2, 3), then chain the second jump over (1, 4) to land on the crowning square (0, 5)!',
    puzzleType: 'checkers_jump',
    puzzleData: {
      targetFrom: [4, 1],
      targetFirstJump: [2, 3],
      targetFinalJump: [0, 5],
      initialBoard: [
        [null, null, null, null, null, null, null, null],
        [null, null, 'b', null, 'b', null, null, null],
        [null, null, null, null, null, null, null, 'b'],
        [null, null, 'b', null, null, null, null, null],
        [null, 'r', null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, 'r', null, 'r', null, null],
        [null, null, null, null, null, null, null, null],
      ],
    },
  },
  {
    title: 'Smothered King Blitz',
    gameId: 'chess',
    gameName: 'Chess',
    difficulty: 'Hard',
    points: 180,
    badgeReward: ALL_BADGES.find((b) => b.id === 'chess_tactician'),
    objective: 'White to move. Deliver the legendary Smothered Checkmate in 1 move!',
    condition: 'Use your Knight to checkmate a king suffocated by its own friendly pieces.',
    hint: 'Your Knight on h6 can leap to f7, delivering an inescapable smothered checkmate against the King on h8!',
    puzzleType: 'chess_mate',
    puzzleData: {
      fen: '6rk/6pp/7N/8/8/8/6PP/7K w - - 0 1',
      winningMoves: ['Nf7#'],
      correctMove: 'Nf7#',
      from: 'h6',
      to: 'f7',
    },
  },
  {
    title: 'Keystone Number Matrix',
    gameId: 'sudoku',
    gameName: 'Sudoku',
    difficulty: 'Medium',
    points: 140,
    badgeReward: ALL_BADGES.find((b) => b.id === 'sudoku_savant'),
    objective: 'Complete the key central 3x3 block without duplicate numbers!',
    condition: 'Place numbers 3, 7, and 9 in their precise vacant cells.',
    hint: 'Check horizontal rows to see which rows already contain a 7 — Row 5 already has 7 at the far left, so 7 must go in Row 4 (top-left of the central box)!',
    puzzleType: 'sudoku_fill',
    puzzleData: {
      initialGrid: [
        [5, 3, 4, 6, 7, 8, 9, 1, 2],
        [6, 7, 2, 1, 9, 5, 3, 4, 8],
        [1, 9, 8, 3, 4, 2, 5, 6, 7],
        [8, 5, 9, null, 6, 1, 4, 2, 3],
        [4, 2, 6, 8, 5, null, 7, 9, 1],
        [7, 1, 3, null, 2, 4, 8, 5, 6],
        [9, 6, 1, 5, 3, 7, 2, 8, 4],
        [2, 8, 7, 4, 1, 9, 6, 3, 5],
        [3, 4, 5, 2, 8, 6, 1, 7, 9],
      ],
      solutionGrid: [
        [5, 3, 4, 6, 7, 8, 9, 1, 2],
        [6, 7, 2, 1, 9, 5, 3, 4, 8],
        [1, 9, 8, 3, 4, 2, 5, 6, 7],
        [8, 5, 9, 7, 6, 1, 4, 2, 3],
        [4, 2, 6, 8, 5, 3, 7, 9, 1],
        [7, 1, 3, 9, 2, 4, 8, 5, 6],
        [9, 6, 1, 5, 3, 7, 2, 8, 4],
        [2, 8, 7, 4, 1, 9, 6, 3, 5],
        [3, 4, 5, 2, 8, 6, 1, 7, 9],
      ],
      targetCells: [
        [3, 3],
        [4, 5],
        [5, 3],
      ],
    },
  },
];

// Helper to get formatted date string YYYY-MM-DD
export function getTodayDateString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get deterministic challenge for a given Date
export function getChallengeForDate(dateObj: Date): DailyChallenge {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  // Deterministic seed based on day number
  const dayOfYear = Math.floor(
    (dateObj.getTime() - new Date(year, 0, 0).getTime()) / (1000 * 60 * 60 * 24)
  );

  const index = Math.abs(dayOfYear) % CHALLENGE_POOL.length;
  const template = CHALLENGE_POOL[index];

  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayOfWeek = daysOfWeek[dateObj.getDay()];

  return {
    ...template,
    id: `dc_${dateStr}`,
    date: dateStr,
    dayOfWeek,
  };
}

// Get today's challenge
export function getTodayChallenge(): DailyChallenge {
  return getChallengeForDate(new Date());
}

// Get challenges for the current week (7 days)
export function getWeekChallenges(): DailyChallenge[] {
  const list: DailyChallenge[] = [];
  const today = new Date();

  // Get Monday of current week
  const currentDay = today.getDay(); // 0 is Sunday
  const diffToMonday = (currentDay + 6) % 7; // distance back to Monday
  const monday = new Date(today);
  monday.setDate(today.getDate() - diffToMonday);

  for (let i = 0; i < 7; i++) {
    const target = new Date(monday);
    target.setDate(monday.getDate() + i);
    list.push(getChallengeForDate(target));
  }

  return list;
}

// Format seconds into HH:MM:SS until tomorrow midnight
export function getTimeUntilNextChallenge(): { hours: number; minutes: number; seconds: number } {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const diffMs = tomorrow.getTime() - now.getTime();
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));

  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  return { hours, minutes, seconds };
}

export function evaluateChallengeMilestoneBadges(params: {
  completedCount: number;
  dailyStreak: number;
  bestDailyStreak?: number;
  points: number;
  existingBadgeIds: Set<string>;
}): Badge[] {
  const { completedCount, dailyStreak, bestDailyStreak = 0, points, existingBadgeIds } = params;
  const peakStreak = Math.max(dailyStreak, bestDailyStreak);
  const checks: Array<{ id: string; met: boolean }> = [
    { id: 'daily_starter', met: completedCount >= 1 },
    { id: 'challenge_collector_5', met: completedCount >= 5 },
    { id: 'challenge_collector_10', met: completedCount >= 10 },
    { id: 'streak_3', met: peakStreak >= 3 },
    { id: 'streak_7', met: peakStreak >= 7 },
    { id: 'streak_14', met: peakStreak >= 14 },
    { id: 'streak_30', met: peakStreak >= 30 },
    { id: 'puzzle_perfectionist', met: points >= 1000 },
    { id: 'points_2500', met: points >= 2500 },
  ];

  const unlocked: Badge[] = [];
  const now = Date.now();
  for (const check of checks) {
    if (check.met && !existingBadgeIds.has(check.id)) {
      const def = ALL_BADGES.find((b) => b.id === check.id);
      if (def) {
        unlocked.push({ ...def, unlockedAt: now });
        existingBadgeIds.add(check.id);
      }
    }
  }
  return unlocked;
}
