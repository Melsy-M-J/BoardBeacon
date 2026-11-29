import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { GameComponentProps } from '../../types';
import { useMoveRecorder } from '../../hooks/useMoveRecorder';
import BaseGameContainer from '../../components/base/BaseGameContainer';
import { GameAudioContext } from '../../contexts/AudioContext';
import { AuthContext } from '../../contexts/AuthContext';
import { Dices, Star, Shield, Crown, Sparkles } from 'lucide-react';

// Classic 15x15 Ludo track geometry:
//   -1        = Home Yard (needs a roll of 6 to deploy onto pos 0)
//   0 .. 50   = 51-step journey along the 52-cell shared clockwise perimeter track
//   51 .. 55  = 5-cell private colored Home Stretch (safe from capture)
//   56        = Center HOME (exact roll required to finish!)
const FINISH_POS = 56;
const PERIMETER_LEN = 52;
// Standard 15x15 safe squares: 4 player start squares (1, 14, 27, 40) + 4 star squares (9, 22, 35, 48)
const SAFE_TRACK_INDICES = new Set([1, 9, 14, 22, 27, 35, 40, 48]);

interface LudoState {
  playerTokens: number[]; // 4 tokens, -1 (yard) | 0..55 | 56 (home)
  aiTokens: number[];     // 4 tokens, -1 (yard) | 0..55 | 56 (home)
  lastRoll: number;
  consecutiveSixes: number;
}

const initialLudo: LudoState = {
  playerTokens: [-1, -1, -1, -1],
  aiTokens: [-1, -1, -1, -1],
  lastRoll: 0,
  consecutiveSixes: 0,
};

// Precompute 52-cell clockwise perimeter coordinates (r, c) on the 15x15 grid
const PERIMETER_COORDS: Array<[number, number]> = [
  // Left arm top row (c: 0..5, r: 6)
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm left col (r: 5..0, c: 6)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top edge (c: 7..8, r: 0)
  [0, 7], [0, 8],
  // Top arm right col (r: 1..5, c: 8)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm top row (c: 9..14, r: 6)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right edge (r: 7..8, c: 14)
  [7, 14], [8, 14],
  // Right arm bottom row (c: 13..9, r: 8)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm right col (r: 9..14, c: 8)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom edge (c: 7..6, r: 14)
  [14, 7], [14, 6],
  // Bottom arm left col (r: 13..9, c: 6)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm bottom row (c: 5..0, r: 8)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left edge (r: 7, c: 0)
  [7, 0],
];

const COORD_TO_TRACK_INDEX = new Map<string, number>(
  PERIMETER_COORDS.map(([r, c], idx) => [`${r}-${c}`, idx])
);

function getCellTrackIndex(r: number, c: number): number | null {
  const idx = COORD_TO_TRACK_INDEX.get(`${r}-${c}`);
  return idx !== undefined ? idx : null;
}

// Convert player/ai token position (0..50) to shared perimeter cell index (0..51)
function toSharedTrackIndex(pos: number, isPlayer: boolean): number | null {
  if (pos < 0 || pos > 50) return null;
  const offset = isPlayer ? 1 : 27; // Player starts at [6,1]=1, AI starts at [8,13]=27
  return (pos + offset) % PERIMETER_LEN;
}

function getTargetPos(currentPos: number, roll: number): number | null {
  if (currentPos === -1) {
    return roll === 6 ? 0 : null;
  }
  if (currentPos >= FINISH_POS) return null;
  const next = currentPos + roll;
  if (next > FINISH_POS) return null; // Exact roll required to enter HOME
  return next;
}

function getMovableTokenIndices(tokens: number[], roll: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (getTargetPos(tokens[i], roll) !== null) {
      indices.push(i);
    }
  }
  return indices;
}

function formatPosLabel(pos: number): string {
  if (pos === -1) return 'Yard';
  if (pos === FINISH_POS) return 'HOME';
  if (pos >= 51) return `Home Lane ${pos - 50}`;
  return `Step ${pos + 1}`;
}

export const LudoGame: React.FC<GameComponentProps> = ({
  onBackToLobby,
  gameName,
  difficulty = 'Medium',
}) => {
  const { playMoveSound, playWinSound, playLoseSound, soundEnabled, toggleSound } =
    useContext(GameAudioContext);
  const { recordMatchResult } = useContext(AuthContext);

  const [gameState, setGameState] = useState<LudoState>(initialLudo);
  const [turn, setTurn] = useState<'player' | 'ai'>('player');
  const [phase, setPhase] = useState<'need_roll' | 'rolling' | 'auto_moving' | 'select_token'>('need_roll');
  const [pendingRoll, setPendingRoll] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Roll the dice! Need a 6 to leave your Yard.'
  );
  const rollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoMoveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPendingTimers = useCallback(() => {
    if (rollTimerRef.current) {
      clearTimeout(rollTimerRef.current);
      rollTimerRef.current = null;
    }
    if (autoMoveTimerRef.current) {
      clearTimeout(autoMoveTimerRef.current);
      autoMoveTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingTimers, [clearPendingTimers]);

  const recorder = useMoveRecorder<LudoState>({
    gameId: 'ludo',
    gameName,
    initialBoard: initialLudo,
    onGameEnd: (result, moves) => {
      if (result.winner === 'player1') {
        playWinSound();
      } else {
        playLoseSound();
      }
      recordMatchResult({
        gameId: 'ludo',
        gameName,
        result: result.winner === 'player1' ? 'win' : 'loss',
        turns: moves.length,
        durationSeconds: result.durationSeconds,
        difficulty,
        moveHistorySummary: moves.map((m) => `${m.playerName}: ${m.notation}`),
      });
    },
  });

  const rollDice = () => Math.floor(Math.random() * 6) + 1;

  const executeTokenMove = useCallback(
    (side: 'player' | 'ai', tokenIdx: number, roll: number, stateSnapshot: LudoState) => {
      const isPlayer = side === 'player';
      const ownTokens = isPlayer ? [...stateSnapshot.playerTokens] : [...stateSnapshot.aiTokens];
      const oppTokens = isPlayer ? [...stateSnapshot.aiTokens] : [...stateSnapshot.playerTokens];

      const prevPos = ownTokens[tokenIdx];
      const newPos = getTargetPos(prevPos, roll);
      if (newPos === null) return;

      ownTokens[tokenIdx] = newPos;

      // Check capture on shared perimeter track (pos 0..50, non-safe cells)
      let capturedOpponent = false;
      const landedTrack = toSharedTrackIndex(newPos, isPlayer);
      if (landedTrack !== null && !SAFE_TRACK_INDICES.has(landedTrack)) {
        for (let j = 0; j < oppTokens.length; j++) {
          const oppTrack = toSharedTrackIndex(oppTokens[j], !isPlayer);
          if (oppTrack === landedTrack) {
            oppTokens[j] = -1; // Send captured opponent token back to its Yard
            capturedOpponent = true;
          }
        }
      }

      const reachedHome = newPos === FINISH_POS;
      const deployedFromYard = prevPos === -1;
      const bonusRoll = roll === 6 || capturedOpponent || reachedHome;
      const nextSixes = roll === 6 ? stateSnapshot.consecutiveSixes + 1 : 0;

      const newState: LudoState = {
        playerTokens: isPlayer ? ownTokens : oppTokens,
        aiTokens: isPlayer ? oppTokens : ownTokens,
        lastRoll: roll,
        consecutiveSixes: bonusRoll && roll === 6 ? nextSixes : 0,
      };

      setGameState(newState);
      setPendingRoll(0);

      if (capturedOpponent) {
        playMoveSound('capture');
      } else if (reachedHome) {
        playMoveSound('jump');
      } else {
        playMoveSound('place');
      }

      const actorLabel = isPlayer ? 'You (Blue)' : 'AI (Red)';
      const actionTag = capturedOpponent
        ? `Capture! Bonus Roll`
        : reachedHome
        ? `Reached HOME! Bonus Roll`
        : deployedFromYard
        ? `Deployed Token #${tokenIdx + 1}`
        : `Advance Token #${tokenIdx + 1}`;

      const notation = deployedFromYard
        ? `Roll ${roll}: Enter #${tokenIdx + 1}`
        : `Roll ${roll}: #${tokenIdx + 1} → ${formatPosLabel(newPos)}${capturedOpponent ? ' ⚔Capture!' : ''}${reachedHome ? ' 🏠HOME!' : ''}`;

      const desc = `${actorLabel} rolled ${roll}: ${
        deployedFromYard
          ? `deployed Token #${tokenIdx + 1} onto the start square`
          : `moved Token #${tokenIdx + 1} to ${formatPosLabel(newPos)}`
      }${capturedOpponent ? ' and captured an enemy token (bonus roll!)' : ''}${
        reachedHome ? ' and reached HOME (bonus roll!)' : ''
      }${roll === 6 && !capturedOpponent && !reachedHome ? ' (rolled 6: bonus roll!)' : ''}.`;

      recorder.recordMove({
        player: isPlayer ? 'player1' : 'ai',
        playerName: isPlayer ? 'You (Blue)' : 'AI Opponent (Red)',
        playerType: isPlayer ? 'human' : 'ai',
        notation,
        action: actionTag,
        description: desc,
        boardSnapshot: newState,
        highlightCells:
          landedTrack !== null
            ? [{ index: landedTrack, type: capturedOpponent ? 'captured' : 'to' }]
            : [],
      });

      // Check win condition (all 4 tokens at HOME = 56)
      if (ownTokens.every((p) => p >= FINISH_POS)) {
        recorder.finishGame({
          winner: isPlayer ? 'player1' : 'ai',
          winnerName: isPlayer ? 'You' : 'AI Opponent',
          reason: isPlayer
            ? 'All 4 of your tokens reached HOME!'
            : 'All 4 AI tokens reached HOME!',
        });
        return;
      }

      if (bonusRoll) {
        setTurn(side);
        setPhase('need_roll');
        const reason = capturedOpponent
          ? 'Captured enemy token!'
          : reachedHome
          ? 'Token reached HOME!'
          : 'Rolled a 6!';
        setStatusMessage(
          isPlayer
            ? `${reason} You earned a bonus roll!`
            : `AI earned a bonus roll (${reason})`
        );
      } else {
        const nextSide = isPlayer ? 'ai' : 'player';
        setTurn(nextSide);
        setPhase('need_roll');
        setStatusMessage(
          nextSide === 'player'
            ? 'Your turn — roll the dice!'
            : 'AI Opponent is rolling...'
        );
      }
    },
    [playMoveSound, recorder]
  );

  // Player clicks Roll Dice
  const handlePlayerRoll = () => {
    if (
      recorder.isReviewMode ||
      recorder.isGameOver ||
      turn !== 'player' ||
      phase !== 'need_roll'
    ) {
      return;
    }

    setPhase('rolling');
    playMoveSound('jump');

    rollTimerRef.current = setTimeout(() => {
      rollTimerRef.current = null;
      const roll = rollDice();

      // Standard Ludo rule: 3 consecutive 6s forfeits turn
      if (roll === 6 && gameState.consecutiveSixes >= 2) {
        const forfeitedState: LudoState = {
          ...gameState,
          lastRoll: 6,
          consecutiveSixes: 0,
        };
        setGameState(forfeitedState);
        setPendingRoll(0);
        setTurn('ai');
        setPhase('need_roll');
        setStatusMessage('Three 6s in a row! Turn forfeited to AI.');
        recorder.recordMove({
          player: 'player1',
          playerName: 'You (Blue)',
          playerType: 'human',
          notation: 'Roll 6 (×3) → Forfeit',
          action: 'Triple 6 Forfeit',
          description: 'Rolled three consecutive 6s — turn forfeited per Ludo rules.',
          boardSnapshot: forfeitedState,
        });
        return;
      }

      const movable = getMovableTokenIndices(gameState.playerTokens, roll);

      if (movable.length === 0) {
        const passState: LudoState = {
          ...gameState,
          lastRoll: roll,
          consecutiveSixes: 0,
        };
        setGameState(passState);
        setPendingRoll(0);
        setTurn('ai');
        setPhase('need_roll');
        const allInYard = gameState.playerTokens.every((t) => t === -1);
        setStatusMessage(
          allInYard
            ? `Rolled ${roll} — need a 6 to deploy from your Yard. Turn passes to AI.`
            : `Rolled ${roll} — no token can legally finish with exact roll. Turn passes to AI.`
        );
        recorder.recordMove({
          player: 'player1',
          playerName: 'You (Blue)',
          playerType: 'human',
          notation: `Roll ${roll} → Pass`,
          action: 'No Legal Move',
          description: allInYard
            ? `Rolled ${roll}; need a 6 to enter a token onto the track.`
            : `Rolled ${roll}; no legal moves available (exact roll needed for HOME).`,
          boardSnapshot: passState,
        });
        return;
      }

      // If only one piece can legally move, move it automatically
      if (movable.length === 1) {
        const onlyIdx = movable[0];
        const snapshot = gameState;
        setGameState((prev) => ({ ...prev, lastRoll: roll }));
        setPendingRoll(roll);
        setPhase('auto_moving');
        setStatusMessage(
          `Rolled ${roll}! Only Token #${onlyIdx + 1} can move — moving automatically...`
        );
        autoMoveTimerRef.current = setTimeout(() => {
          autoMoveTimerRef.current = null;
          executeTokenMove('player', onlyIdx, roll, snapshot);
        }, 320);
        return;
      }

      setGameState((prev) => ({ ...prev, lastRoll: roll }));
      setPendingRoll(roll);
      setPhase('select_token');
      setStatusMessage(
        roll === 6
          ? `Rolled 6! Click a highlighted token to deploy or advance 6 spaces.`
          : `Rolled ${roll}! Click a highlighted token to move.`
      );
    }, 350);
  };

  // Player selects a token after rolling
  const handleSelectPlayerToken = (tokenIdx: number) => {
    if (
      recorder.isReviewMode ||
      recorder.isGameOver ||
      turn !== 'player' ||
      phase !== 'select_token'
    ) {
      return;
    }
    const target = getTargetPos(gameState.playerTokens[tokenIdx], pendingRoll);
    if (target === null) return;
    executeTokenMove('player', tokenIdx, pendingRoll, gameState);
  };

  // AI Turn automation
  useEffect(() => {
    if (turn === 'ai' && phase === 'need_roll' && !recorder.isGameOver && !recorder.isReviewMode) {
      const timer = setTimeout(() => {
        const roll = rollDice();

        // Check 3 consecutive sixes
        if (roll === 6 && gameState.consecutiveSixes >= 2) {
          const forfeitedState: LudoState = {
            ...gameState,
            lastRoll: 6,
            consecutiveSixes: 0,
          };
          setGameState(forfeitedState);
          setTurn('player');
          setPhase('need_roll');
          setStatusMessage('AI rolled three 6s in a row! Turn forfeited — your turn.');
          recorder.recordMove({
            player: 'ai',
            playerName: 'AI Opponent (Red)',
            playerType: 'ai',
            notation: 'AI Roll 6 (×3) → Forfeit',
            action: 'Triple 6 Forfeit',
            description: 'AI rolled three consecutive 6s and forfeited its turn.',
            boardSnapshot: forfeitedState,
          });
          return;
        }

        const movable = getMovableTokenIndices(gameState.aiTokens, roll);
        if (movable.length === 0) {
          const passState: LudoState = {
            ...gameState,
            lastRoll: roll,
            consecutiveSixes: 0,
          };
          setGameState(passState);
          setTurn('player');
          setPhase('need_roll');
          setStatusMessage(`AI rolled ${roll} (no legal move). Your turn!`);
          recorder.recordMove({
            player: 'ai',
            playerName: 'AI Opponent (Red)',
            playerType: 'ai',
            notation: `AI Roll ${roll} → Pass`,
            action: 'No Legal Move',
            description: `AI rolled ${roll} with no legal moves available.`,
            boardSnapshot: passState,
          });
          return;
        }

        // Choose AI token based on difficulty
        let chosenIdx = movable[0];
        if (difficulty === 'Easy') {
          chosenIdx = movable[Math.floor(Math.random() * movable.length)];
        } else {
          let bestScore = -Infinity;
          for (const idx of movable) {
            const cur = gameState.aiTokens[idx];
            const next = getTargetPos(cur, roll)!;
            let score = next;

            if (next === FINISH_POS) score += 200; // exact HOME
            const nextTrack = toSharedTrackIndex(next, false);
            if (nextTrack !== null) {
              if (!SAFE_TRACK_INDICES.has(nextTrack)) {
                const hitsPlayer = gameState.playerTokens.some(
                  (pt) => toSharedTrackIndex(pt, true) === nextTrack
                );
                if (hitsPlayer) score += 160; // capture opponent
              } else {
                score += 40; // safe star square
              }
            }
            if (cur === -1 && roll === 6) score += 90; // deploy from yard
            if (next >= 51 && cur < 51) score += 65; // enter safe home lane

            if (difficulty === 'Medium') {
              score += Math.random() * 25;
            }
            if (score > bestScore) {
              bestScore = score;
              chosenIdx = idx;
            }
          }
        }

        executeTokenMove('ai', chosenIdx, roll, gameState);
      }, 650);

      return () => clearTimeout(timer);
    }
  }, [turn, phase, gameState, recorder, difficulty, executeTokenMove]);

  const handleRestart = () => {
    clearPendingTimers();
    setGameState(initialLudo);
    setTurn('player');
    setPhase('need_roll');
    setPendingRoll(0);
    setStatusMessage('Roll the dice! Need a 6 to leave your Yard.');
    recorder.resetGame(initialLudo);
  };

  const displayState: LudoState = recorder.isReviewMode
    ? recorder.activeSnapshot || initialLudo
    : gameState;

  const movablePlayerIndices =
    turn === 'player' && phase === 'select_token' && !recorder.isReviewMode
      ? getMovableTokenIndices(gameState.playerTokens, pendingRoll)
      : [];

  return (
    <BaseGameContainer
      gameName={gameName}
      gameCategory="Race Strategy"
      onBackToLobby={onBackToLobby}
      recorder={recorder}
      onRestartGame={handleRestart}
      soundEnabled={soundEnabled}
      onToggleSound={toggleSound}
      statusMessage={statusMessage}
      isAiTurn={turn === 'ai' && !recorder.isGameOver && !recorder.isReviewMode}
      difficulty={difficulty}
    >
      <div className="flex flex-col items-center gap-4 w-full max-w-xl">
        {/* Dice & Turn Controller */}
        {!recorder.isReviewMode && !recorder.isGameOver && (
          <div className="w-full max-w-[min(92vw,520px)] flex flex-col gap-2.5 bg-slate-900/90 p-3.5 rounded-2xl border border-slate-700 shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={handlePlayerRoll}
                disabled={turn !== 'player' || phase !== 'need_roll'}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-md shadow-cyan-500/20 disabled:opacity-40 cursor-pointer transition-all active:scale-95"
              >
                <Dices className={`w-5 h-5 ${phase === 'rolling' ? 'animate-spin' : ''}`} />
                <span>
                  {phase === 'rolling'
                    ? 'Rolling...'
                    : phase === 'auto_moving'
                    ? `Moving (${pendingRoll})...`
                    : phase === 'select_token'
                    ? `Choose Token (${pendingRoll})`
                    : 'Roll Dice'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                {displayState.lastRoll > 0 && (
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center gap-1.5 text-xs font-mono">
                    <span className="text-slate-400">Dice:</span>
                    <strong className="text-cyan-400 text-base font-black">
                      {displayState.lastRoll}
                    </strong>
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Token Selector Strip when player has rolled a legal move */}
            {phase === 'select_token' && movablePlayerIndices.length > 0 && (
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-cyan-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Select token to move +{pendingRoll}:</span>
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {movablePlayerIndices.map((idx) => {
                    const pos = gameState.playerTokens[idx];
                    const nextPos = getTargetPos(pos, pendingRoll)!;
                    return (
                      <button
                        key={idx}
                        onClick={() => handleSelectPlayerToken(idx)}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 text-cyan-200 border border-cyan-400/60 font-bold text-xs cursor-pointer transition-colors"
                      >
                        #{idx + 1} ({pos === -1 ? 'Deploy' : `→ ${formatPosLabel(nextPos)}`})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Classic 15x15 Ludo Board - Strictly Square */}
        <div
          style={{
            backgroundColor: 'var(--theme-board-casing, #091322)',
            borderColor: 'var(--theme-board-border, #1e293b)',
          }}
          className="w-full max-w-[min(92vw,520px)] aspect-square p-2 sm:p-2.5 rounded-3xl border shadow-2xl overflow-hidden flex items-center justify-center transition-colors"
        >
          <div
            style={{ backgroundColor: 'var(--theme-grid-bg, #020617)' }}
            className="grid grid-cols-[repeat(15,minmax(0,1fr))] grid-rows-[repeat(15,minmax(0,1fr))] gap-[1.5px] sm:gap-0.5 p-1 sm:p-1.5 rounded-2xl w-full h-full aspect-square relative"
          >
            {Array.from({ length: 15 }).map((_, r) =>
              Array.from({ length: 15 }).map((_, c) => {
                const isPlayerYard = r <= 5 && c <= 5;       // Top-Left 6x6: You (Blue)
                const isTopRightYard = r <= 5 && c >= 9;     // Top-Right 6x6
                const isBottomLeftYard = r >= 9 && c <= 5;   // Bottom-Left 6x6
                const isAiYard = r >= 9 && c >= 9;           // Bottom-Right 6x6: AI (Red)

                const isCenterZone = r >= 6 && r <= 8 && c >= 6 && c <= 8;
                const isCenterCore = r === 7 && c === 7;

                // Private Colored Home Stretches (pos 51..55)
                const playerHomeStep =
                  r === 7 && c >= 1 && c <= 5 ? 50 + c : null; // (7,1)->51 .. (7,5)->55
                const aiHomeStep =
                  r === 7 && c >= 9 && c <= 13 ? 50 + (14 - c) : null; // (7,13)->51 .. (7,9)->55

                // Decorative unused top & bottom home columns
                const isTopHomeLane = c === 7 && r >= 1 && r <= 5;
                const isBottomHomeLane = c === 7 && r >= 9 && r <= 13;

                // Shared perimeter cell index 0..51
                const cellTrackIndex = getCellTrackIndex(r, c);
                const isSafeCell =
                  cellTrackIndex !== null && SAFE_TRACK_INDICES.has(cellTrackIndex);
                const isPlayerStart = cellTrackIndex === 1;  // (6, 1)
                const isAiStart = cellTrackIndex === 27;     // (8, 13)

                // Yard token slots inside the 6x6 corner yards
                const yardSlotMap: Record<string, number> = {
                  '1-1': 0, '1-4': 1, '4-1': 2, '4-4': 3,       // Blue yard 4 token spots
                  '10-10': 0, '10-13': 1, '13-10': 2, '13-13': 3, // Red yard 4 token spots
                };
                const slotKey = `${r}-${c}`;
                const playerYardTokenIdx =
                  isPlayerYard &&
                  yardSlotMap[slotKey] !== undefined &&
                  displayState.playerTokens[yardSlotMap[slotKey]] === -1
                    ? yardSlotMap[slotKey]
                    : null;
                const aiYardTokenIdx =
                  isAiYard &&
                  yardSlotMap[slotKey] !== undefined &&
                  displayState.aiTokens[yardSlotMap[slotKey]] === -1
                    ? yardSlotMap[slotKey]
                    : null;

                // Active tokens on shared perimeter track or private home stretches
                const playerTokenIndicesOnCell: number[] = [];
                const aiTokenIndicesOnCell: number[] = [];

                displayState.playerTokens.forEach((pos, idx) => {
                  if (cellTrackIndex !== null && pos >= 0 && pos <= 50) {
                    if (toSharedTrackIndex(pos, true) === cellTrackIndex) {
                      playerTokenIndicesOnCell.push(idx);
                    }
                  } else if (playerHomeStep !== null && pos === playerHomeStep) {
                    playerTokenIndicesOnCell.push(idx);
                  }
                });

                displayState.aiTokens.forEach((pos, idx) => {
                  if (cellTrackIndex !== null && pos >= 0 && pos <= 50) {
                    if (toSharedTrackIndex(pos, false) === cellTrackIndex) {
                      aiTokenIndicesOnCell.push(idx);
                    }
                  } else if (aiHomeStep !== null && pos === aiHomeStep) {
                    aiTokenIndicesOnCell.push(idx);
                  }
                });

                const playerHomeCount = isCenterCore
                  ? displayState.playerTokens.filter((p) => p >= FINISH_POS).length
                  : 0;
                const aiHomeCount = isCenterCore
                  ? displayState.aiTokens.filter((p) => p >= FINISH_POS).length
                  : 0;

                // Check if any movable player token is clickable on this cell
                const clickableTrackTokenIdx =
                  playerYardTokenIdx !== null && movablePlayerIndices.includes(playerYardTokenIdx)
                    ? playerYardTokenIdx
                    : playerTokenIndicesOnCell.find((idx) => movablePlayerIndices.includes(idx));
                const isCellClickable = clickableTrackTokenIdx !== undefined;

                // Inner 2x2 yard sanctuary highlight
                const isPlayerYardInner = r >= 1 && r <= 4 && c >= 1 && c <= 4;
                const isAiYardInner = r >= 10 && r <= 13 && c >= 10 && c <= 13;

                let cellBg = 'var(--theme-cell-dark, #0f172a)';
                if (isPlayerYard) {
                  cellBg = isPlayerYardInner
                    ? 'rgba(6, 182, 212, 0.12)'
                    : 'rgba(6, 182, 212, 0.28)';
                } else if (isAiYard) {
                  cellBg = isAiYardInner
                    ? 'rgba(244, 63, 94, 0.12)'
                    : 'rgba(244, 63, 94, 0.28)';
                } else if (isTopRightYard) {
                  cellBg = 'rgba(16, 185, 129, 0.14)';
                } else if (isBottomLeftYard) {
                  cellBg = 'rgba(234, 179, 8, 0.14)';
                } else if (isCenterCore) {
                  cellBg = 'var(--theme-accent-primary, #06b6d4)';
                } else if (isCenterZone) {
                  cellBg = 'rgba(30, 41, 59, 0.75)';
                } else if (playerHomeStep !== null || isPlayerStart) {
                  cellBg = 'rgba(6, 182, 212, 0.28)';
                } else if (aiHomeStep !== null || isAiStart) {
                  cellBg = 'rgba(244, 63, 94, 0.28)';
                } else if (isTopHomeLane) {
                  cellBg = 'rgba(16, 185, 129, 0.15)';
                } else if (isBottomHomeLane) {
                  cellBg = 'rgba(234, 179, 8, 0.15)';
                } else if (isSafeCell) {
                  cellBg = 'rgba(245, 158, 11, 0.16)';
                }

                return (
                  <div
                    key={slotKey}
                    onClick={() => {
                      if (isCellClickable && clickableTrackTokenIdx !== undefined) {
                        handleSelectPlayerToken(clickableTrackTokenIdx);
                      }
                    }}
                    style={{
                      backgroundColor: cellBg,
                      borderColor: isCellClickable
                        ? '#22d3ee'
                        : 'var(--theme-border-hairline, rgba(255,255,255,0.08))',
                    }}
                    className={`aspect-square w-full h-full relative rounded-[3px] sm:rounded flex items-center justify-center select-none overflow-hidden border transition-all ${
                      isCellClickable ? 'ring-2 ring-cyan-400 cursor-pointer animate-pulse z-10' : ''
                    }`}
                  >
                    {/* Yard Labels */}
                    {isPlayerYard && r === 2 && c === 2 && (
                      <span className="text-[7px] sm:text-[8px] font-black font-mono text-cyan-300">
                        YOU
                      </span>
                    )}
                    {isAiYard && r === 12 && c === 12 && (
                      <span className="text-[7px] sm:text-[8px] font-black font-mono text-rose-300">
                        AI
                      </span>
                    )}

                    {/* Center HOME Core */}
                    {isCenterCore && (
                      <div className="flex flex-col items-center justify-center text-slate-950 leading-none">
                        <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        {(playerHomeCount > 0 || aiHomeCount > 0) && (
                          <span className="text-[7px] font-mono font-black">
                            {playerHomeCount}/{aiHomeCount}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Center surrounding directional color cues */}
                    {r === 7 && c === 6 && !isCenterCore && (
                      <span className="text-[8px] text-cyan-300/70 font-bold">▶</span>
                    )}
                    {r === 7 && c === 8 && !isCenterCore && (
                      <span className="text-[8px] text-rose-300/70 font-bold">◀</span>
                    )}

                    {/* Safe Star Square Marker */}
                    {isSafeCell &&
                      playerTokenIndicesOnCell.length === 0 &&
                      aiTokenIndicesOnCell.length === 0 && (
                        <Star
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 opacity-65 ${
                            isPlayerStart
                              ? 'text-cyan-300'
                              : isAiStart
                              ? 'text-rose-300'
                              : 'text-amber-300'
                          }`}
                        />
                      )}

                    {/* Yard Token Circles */}
                    {playerYardTokenIdx !== null && (
                      <div
                        className={`w-[78%] h-[78%] rounded-full bg-cyan-500 border-[1.5px] border-cyan-100 flex items-center justify-center text-[7px] sm:text-[8px] font-black text-slate-950 shadow-sm ${
                          movablePlayerIndices.includes(playerYardTokenIdx)
                            ? 'ring-2 ring-white scale-110'
                            : ''
                        }`}
                        title={`Your Token #${playerYardTokenIdx + 1} (In Yard — roll 6 to deploy)`}
                      >
                        {playerYardTokenIdx + 1}
                      </div>
                    )}

                    {aiYardTokenIdx !== null && (
                      <div
                        className="w-[78%] h-[78%] rounded-full bg-rose-500 border-[1.5px] border-rose-200 flex items-center justify-center text-[7px] sm:text-[8px] font-black text-white shadow-sm"
                        title={`AI Token #${aiYardTokenIdx + 1} (In Yard)`}
                      >
                        {aiYardTokenIdx + 1}
                      </div>
                    )}

                    {/* Active Track & Home Lane Tokens */}
                    {(playerTokenIndicesOnCell.length > 0 || aiTokenIndicesOnCell.length > 0) && (
                      <div className="absolute inset-0 flex items-center justify-center gap-px pointer-events-none">
                        {playerTokenIndicesOnCell.length > 0 && (
                          <div
                            className="w-[78%] h-[78%] max-w-[20px] max-h-[20px] rounded-full bg-cyan-500 border-[1.5px] border-cyan-100 shadow-md flex items-center justify-center text-[7px] sm:text-[8px] font-black text-slate-950 leading-none"
                            title={`Your Token(s): ${playerTokenIndicesOnCell
                              .map((i) => `#${i + 1}`)
                              .join(', ')}`}
                          >
                            {playerTokenIndicesOnCell.length > 1
                              ? `×${playerTokenIndicesOnCell.length}`
                              : playerTokenIndicesOnCell[0] + 1}
                          </div>
                        )}
                        {aiTokenIndicesOnCell.length > 0 && (
                          <div
                            className="w-[78%] h-[78%] max-w-[20px] max-h-[20px] rounded-full bg-rose-500 border-[1.5px] border-rose-200 shadow-md flex items-center justify-center text-[7px] sm:text-[8px] font-black text-white leading-none"
                            title={`AI Token(s): ${aiTokenIndicesOnCell
                              .map((i) => `#${i + 1}`)
                              .join(', ')}`}
                          >
                            {aiTokenIndicesOnCell.length > 1
                              ? `×${aiTokenIndicesOnCell.length}`
                              : aiTokenIndicesOnCell[0] + 1}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Tokens Status Bar */}
        <div className="w-full max-w-[min(92vw,520px)] grid grid-cols-2 gap-3">
          <div className="p-2.5 rounded-2xl bg-cyan-950/40 border border-cyan-800/40 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-cyan-300">You (Blue)</span>
            <div className="flex gap-1">
              {displayState.playerTokens.map((p, idx) => {
                const isMovable = movablePlayerIndices.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!isMovable}
                    onClick={() => handleSelectPlayerToken(idx)}
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] transition-all ${
                      p >= FINISH_POS
                        ? 'bg-emerald-500 text-slate-950'
                        : p === -1
                        ? 'bg-slate-800 text-slate-400 border border-slate-700'
                        : 'bg-cyan-500 text-slate-950'
                    } ${
                      isMovable
                        ? 'ring-2 ring-white animate-pulse cursor-pointer hover:scale-110'
                        : 'cursor-default'
                    }`}
                    title={`Token #${idx + 1}: ${formatPosLabel(p)}`}
                  >
                    {p >= FINISH_POS ? '✓' : p === -1 ? 'Y' : p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-rose-950/40 border border-rose-800/40 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-rose-300">AI (Red)</span>
            <div className="flex gap-1">
              {displayState.aiTokens.map((p, idx) => (
                <span
                  key={idx}
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] ${
                    p >= FINISH_POS
                      ? 'bg-emerald-500 text-slate-950'
                      : p === -1
                      ? 'bg-slate-800 text-slate-400 border border-slate-700'
                      : 'bg-rose-600 text-white'
                  }`}
                  title={`AI Token #${idx + 1}: ${formatPosLabel(p)}`}
                >
                  {p >= FINISH_POS ? '✓' : p === -1 ? 'Y' : p}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Rule Legend */}
        <div className="w-full max-w-[min(92vw,520px)] flex items-center justify-center gap-4 text-[11px] text-slate-400 flex-wrap">
          <span className="flex items-center gap-1">
            <Shield className="w-3 h-3 text-amber-300" /> ★ = Safe Square
          </span>
          <span>6 = Deploy / Bonus Roll</span>
          <span>⚔ Capture = Bonus Roll</span>
          <span>Exact roll to reach HOME (56 steps)</span>
        </div>
      </div>
    </BaseGameContainer>
  );
};

export default LudoGame;
