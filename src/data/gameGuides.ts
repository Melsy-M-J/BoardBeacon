import { GameId } from '../types';

export interface GameGuide {
  gameId: GameId;
  title: string;
  subtitle: string;
  winGoal: string;
  rules: string[];
  proTip: string;
  visualCaption: string;
}

export const GAME_GUIDES: Record<GameId, GameGuide> = {
  chess: {
    gameId: 'chess',
    title: 'Chess',
    subtitle: 'Classic 8×8 Tactical Warfare',
    winGoal: 'Trap the opponent’s King in Checkmate so it has no legal escape.',
    rules: [
      'Click any White piece to highlight all legal destination squares on the board.',
      'Pawns advance forward (capture diagonally), Knights leap in an L-shape, Bishops slide diagonally, Rooks slide orthogonally, and the Queen combines Rook + Bishop.',
      'Whenever your King is attacked (Check), your next move must immediately resolve the threat.',
      'Pawns reaching the 8th rank automatically promote to a Queen.',
    ],
    proTip: 'Develop your Knights and Bishops toward the central squares (e4, d4, e5, d5) early and protect your King behind castled pawns.',
    visualCaption: 'Delivering Checkmate (#): the enemy King is under attack with every escape square sealed.',
  },
  checkers: {
    gameId: 'checkers',
    title: 'Checkers',
    subtitle: 'Diagonal Jump & Crowning Strategy',
    winGoal: 'Capture every opponent piece or leave the AI with zero legal moves.',
    rules: [
      'Move your pieces diagonally forward onto dark squares.',
      'Jump diagonally over an adjacent enemy piece into an empty square behind it to capture it.',
      'If another capture is available from the landing square, keep jumping to chain a multi-capture!',
      'Reach the opponent’s back row to crown your checker as a King, unlocking both forward and backward diagonal movement.',
    ],
    proTip: 'Keep your back-row pieces anchored as long as possible to stop opponent pieces from crowning into Kings.',
    visualCaption: 'Chain diagonal jumps over enemy pieces and reach the far edge to crown a King (👑).',
  },
  'connect-four': {
    gameId: 'connect-four',
    title: 'Connect Four',
    subtitle: 'Vertical Drop 4-in-a-Row',
    winGoal: 'Align 4 of your discs in a continuous line before the AI.',
    rules: [
      'Click any column (1–7) to drop your colored disc into the lowest open slot.',
      'Gravity stacks discs from the bottom upward—plan ahead as columns fill.',
      'Lines can connect horizontally, vertically, or diagonally across the 7×6 grid.',
      'If all 42 slots fill without a line of 4, the match ends in a draw.',
    ],
    proTip: 'Control the center column (Column 4)—every horizontal and most diagonal 4-in-a-row combinations pass through the middle!',
    visualCaption: 'Drop discs into columns until four matching discs connect horizontally, vertically, or diagonally.',
  },
  'tic-tac-toe': {
    gameId: 'tic-tac-toe',
    title: 'Tic-Tac-Toe',
    subtitle: '3×3 Grid Pattern Battle',
    winGoal: 'Form a straight line of 3 X marks horizontally, vertically, or diagonally.',
    rules: [
      'You play as X and make the opening move on any empty cell of the 3×3 grid.',
      'You and the AI alternate turns placing X and O marks.',
      'Watch closely for two-in-a-row threats by the AI and block them immediately.',
      'If all 9 squares fill without a 3-in-a-row line, the round ends in a draw.',
    ],
    proTip: 'Create a "Fork"—place X where two different lines each have two X marks and an open square so the AI can only block one.',
    visualCaption: 'Connect 3 matching X marks along any row, column, or diagonal to win immediately.',
  },
  'memory-game': {
    gameId: 'memory-game',
    title: 'Memory Game',
    subtitle: 'Visual Recall Pair Matching',
    winGoal: 'Reveal and match all hidden pairs on the board in as few turns as possible.',
    rules: [
      'Click any face-down card to flip it over and inspect its symbol.',
      'Select a second card on the same turn to test for a match.',
      'Matching pairs stay face-up; mismatched pairs flip back after a brief glance.',
      'The match finishes once every pair on the grid has been uncovered.',
    ],
    proTip: 'Scan cards systematically row by row at the start so you lock down the location of unmatched symbols for later pairs.',
    visualCaption: 'Flip two cards per turn—identical symbols stay locked face-up until the full grid is cleared.',
  },
  'snake-and-ladder': {
    gameId: 'snake-and-ladder',
    title: 'Snakes & Ladders',
    subtitle: '100-Tile Dice Climb Race',
    winGoal: 'Be the first player to reach Tile 100 at the top of the board.',
    rules: [
      'Roll the dice on your turn to advance your token along the numbered 1–100 path.',
      'Landing at the base of a Ladder boosts you directly up to a higher tile.',
      'Landing on a Snake’s head slides your token backward down to its tail.',
      'Race against the AI—the first token to reach Tile 100 claims victory!',
    ],
    proTip: 'Watch the climb and hazard squares ahead—ladders in the 70s and 80s can launch you straight into the final sprint.',
    visualCaption: 'Roll to advance: climb green Ladders (↑) up the board, avoid red Snakes (↓), and reach 100.',
  },
  sudoku: {
    gameId: 'sudoku',
    title: 'Sudoku',
    subtitle: '9×9 Logic Number Matrix',
    winGoal: 'Fill every empty cell with digits 1–9 without repeating in any row, column, or 3×3 box.',
    rules: [
      'Click an empty cell and select a digit (1–9) from the number pad or keyboard.',
      'Each horizontal Row must contain every digit 1 through 9 exactly once.',
      'Each vertical Column must contain every digit 1 through 9 exactly once.',
      'Each 3×3 Sub-box outlined on the board must also contain 1 through 9 once.',
    ],
    proTip: 'Start with rows, columns, or 3×3 boxes that already have 6 or more digits filled—process of elimination reveals guaranteed placements.',
    visualCaption: 'Each placed digit must be unique across its entire Row, Column, and 3×3 Box.',
  },
  ludo: {
    gameId: 'ludo',
    title: 'Ludo',
    subtitle: 'Classic 4-Token Track Race',
    winGoal: 'Guide all 4 of your colored tokens around the track and into the center Home.',
    rules: [
      'Roll a 6 to deploy a token from your Yard onto your start square (three consecutive 6s forfeits your turn).',
      'Click any highlighted legal token to deploy or advance it clockwise around the shared perimeter.',
      'Landing on an opponent token outside a Star (★) Safe Square captures it back to its Yard and grants a bonus roll.',
      'Rolling a 6, capturing an opponent, or landing a token into Center HOME grants a bonus roll—exact roll is required to finish!',
    ],
    proTip: 'Keep one token on Star (★) Safe Squares when rival pieces trail nearby, and spread out your runners to maximize legal moves each roll.',
    visualCaption: 'Roll 6 to enter, capture rivals outside ★ Safe Squares, and land all 4 tokens inside HOME with an exact roll.',
  },
  mahjong: {
    gameId: 'mahjong',
    title: 'Mahjong Solitaire',
    subtitle: 'Layered Tile Pair Elimination',
    winGoal: 'Clear the entire layered layout by matching pairs of identical free tiles.',
    rules: [
      'Only "Free" tiles can be selected—a tile is free when no tile sits on top of it and either its left or right side is open.',
      'Click a free tile to highlight it, then click an identical matching free tile to clear both.',
      'Removing outer tiles unlocks buried tiles and opens up new matches underneath.',
      'Clear every tile from the board to win!',
    ],
    proTip: 'Prioritize clearing tiles from tall stacks and long horizontal rows first so you don’t trap matching pairs at the bottom.',
    visualCaption: 'Match identical Free tiles (open top + at least one side open); center-blocked tiles unlock once neighbors clear.',
  },
  catan: {
    gameId: 'catan',
    title: 'Catan',
    subtitle: 'Hex Island Resource & Settlement Strategy',
    winGoal: 'Be the first settler to reach 10 Victory Points through settlements, cities, longest road, largest army, and VP cards.',
    rules: [
      'Setup Phase: Place 2 starting Settlements and 2 connected Roads in snake-draft order. Your 2nd Settlement collects starting resources from bordering hexes.',
      'Each Turn: Roll 2d6 to harvest Wood, Brick, Sheep, Wheat, and Ore from matching numbered tiles bordering your Settlements (+1) and Cities (+2).',
      'Rolling a 7 activates the Robber: any player holding 8+ cards discards half, then you relocate the Robber to block a tile and steal 1 random card.',
      'Build Roads (Wood+Brick), Settlements (Wood+Brick+Sheep+Wheat), Cities (2 Wheat+3 Ore), or Development Cards (Sheep+Wheat+Ore), and trade via 4:1 bank or coastal Ports.',
    ],
    proTip: 'Prioritize 6 and 8 tiles during setup and balance Brick + Wood for early expansion with Wheat + Ore for late-game City upgrades.',
    visualCaption: 'Settle high-probability hex intersections (6 & 8), connect coastal Ports, and race to 10 Victory Points.',
  },
  chomp: {
    gameId: 'chomp',
    title: 'Chomp',
    subtitle: 'Poisoned Chocolate Strategy Game',
    winGoal: 'Force your opponent to eat the poisoned green square in the top-left corner (R1C1).',
    rules: [
      'Players take turns picking any remaining chocolate square on the bar.',
      'Picking a square chomps (removes) that square along with every remaining square below it and to its right.',
      'The top-left square (R1C1) is poisoned—whoever is forced to eat it loses immediately!',
      'Choose 4×5, 4×7, or 5×8 bars and play against our optimal-strategy AI or a friend in 2P Local mode.',
    ],
    proTip: 'Try to leave balanced L-shapes (equal top row and left column lengths) so you can mirror your opponent’s bites and trap them on R1C1.',
    visualCaption: 'Click any square to bite its bottom-right rectangle; leave only the poisoned green corner for your opponent!',
  },
};
