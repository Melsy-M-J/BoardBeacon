import React, { useState, useEffect, useContext, useCallback } from 'react';
import { GameComponentProps } from '../../types';
import { useMoveRecorder } from '../../hooks/useMoveRecorder';
import BaseGameContainer from '../../components/base/BaseGameContainer';
import { GameAudioContext } from '../../contexts/AudioContext';
import { AuthContext } from '../../contexts/AuthContext';
import { Dices, Star, Shield, Crown, Sparkles } from 'lucide-react';

// Ludo track geometry on 9x9 grid:
// Each token progresses from:
//   -1        = Home Yard (needs a roll of 6 to enter onto pos 0)
//   0 .. 26   = 27-step journey along the 28-cell shared perimeter track
//   27 .. 29  = 3-cell private colored Home Stretch (safe from capture)
//   30        = Center HOME (exact roll required to finish!)
const FINISH_POS = 30;
const PERIMETER_LEN = 28;
const SAFE_TRACK_INDICES = new Set([1, 8, 15, 22]); // Start squares (1, 15) + opposing Stars (8, 22)

interface LudoState {
  playerTokens: number[]; // 4 tokens, -1 (yard) | 0..29 | 30 (home)
  aiTokens: number[];     // 4 tokens, -1 (yard) | 0..29 | 30 (home)
  lastRoll: number;
  consecutiveSixes: number;
}

const initialLudo: LudoState = {
  playerTokens: [-1, -1, -1, -1],
  aiTokens: [-1, -1, -1, -1],
  lastRoll: 0,
  consecutiveSixes: 0,
};

// Map (r, c) on the 9x9 grid to shared perimeter track index 0..27
function getCellTrackIndex(r: number, c: number): number | null {
  if (r === 3 && c === 0) return 0;
  if (r === 3 && c === 1) return 1;
  if (r === 3 && c === 2) return 2;
  if (r === 2 && c === 3) return 3;
  if (r === 1 && c === 3) return 4;
  if (r === 0 && c === 3) return 5;
  if (r === 0 && c === 4) return 6;
  if (r === 0 && c === 5) return 7;
  if (r === 1 && c === 5) return 8;
  if (r === 2 && c === 5) return 9;
  if (r === 3 && c === 6) return 10;
  if (r === 3 && c === 7) return 11;
  if (r === 3 && c === 8) return 12;
  if (r === 4 && c === 8) return 13;
  if (r === 5 && c === 8) return 14;
  if (r === 5 && c === 7) return 15;
  if (r === 5 && c === 6) return 16;
  if (r === 6 && c === 5) return 17;
  if (r === 7 && c === 5) return 18;
  if (r === 8 && c === 5) return 19;
  if (r === 8 && c === 4) return 20;
  if (r === 8 && c === 3) return 21;
  if (r === 7 && c === 3) return 22;
  if (r === 6 && c === 3) return 23;
  if (r === 5 && c === 2) return 24;
  if (r === 5 && c === 1) return 25;
  if (r === 5 && c === 0) return 26;
  if (r === 4 && c === 0) return 27;
  return null;
}

// Convert player/ai token position (0..26) to shared perimeter cell index (0..27)
function toSharedTrackIndex(pos: number, isPlayer: boolean): number | null {
  if (pos < 0 || pos > 26) return null;
  const offset = isPlayer ? 1 : 15;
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
  if (pos >= 27) return `Home Lane ${pos - 26}`;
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
  const [phase, setPhase] = useState<'need_roll' | 'rolling' | 'select_token'>('need_roll');
  const [pendingRoll, setPendingRoll] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('Roll the dice! Need a 6 to leave your Yard.');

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

      // Check capture on shared perimeter track (pos 0..26, non-safe cells)
      let capturedOpponent = false;
      const landedTrack = toSharedTrackIndex(newPos, isPlayer);
      if (landedTrack !== null && !SAFE_TRACK_INDICES.has(landedTrack)) {
        for (let j = 0; j < oppTokens.length; j++) {
          const oppTrack = toSharedTrackIndex(oppTokens[j], !isPlayer);
          if (oppTrack === landedTrack) {
            oppTokens[j] = -1; // Send captured opponent token back to its Yard!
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
        highlightCells: landedTrack !== null ? [{ index: landedTrack, type: capturedOpponent ? 'captured' : 'to' }] : [],
      });

      // Check win condition (all 4 tokens at HOME = 30)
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

    setTimeout(() => {
      const roll = rollDice();

      // Standard Ludo rule: 3 consecutive 6s forfeits turn!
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

      // Update roll display and let player select token (or auto-move if only 1 legal move? Let's highlight and allow click, or if multiple identical positions like all -1, pick cleanly — even better, if all movable tokens are in the exact same position, e.g., all 4 in Yard, or only 1 movable token exists, we can still highlight or let them click, OR auto-move when there's strictly 1 distinct choice? Actually letting the player click highlighted tokens directly on board OR dock makes rules super tangible, AND if all movable tokens are identical in Yard we can let clicking any yard token/button move it!).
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
            let score = next; // prefer advancing forward

            if (next === FINISH_POS) score += 200; // exact HOME
            const nextTrack = toSharedTrackIndex(next, false);
            if (nextTrack !== null) {
              if (!SAFE_TRACK_INDICES.has(nextTrack)) {
                const hitsPlayer = gameState.playerTokens.some(
                  (pt) => toSharedTrackIndex(pt, true) === nextTrack
                );
                if (hitsPlayer) score += 160; // capture!
              } else {
                score += 40; // land on safe square
              }
            }
            if (cur === -1 && roll === 6) score += 90; // deploy new token from yard
            if (next >= 27 && cur < 27) score += 65; // enter safe home lane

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
      <div className="flex flex-col items-center gap-4 w-full max-w-lg">
        {/* Dice & Turn Controller */}
        {!recorder.isReviewMode && !recorder.isGameOver && (
          <div className="w-full max-w-[min(88vw,440px)] flex flex-col gap-2.5 bg-slate-900/90 p-3.5 rounded-2xl border border-slate-700 shadow-lg">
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
                <div className="flex items-center gap-1.5">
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

        {/* Ludo Board - Symmetric 9x9 Grid */}
        <div
          style={{
            backgroundColor: 'var(--theme-board-casing, #091322)',
            borderColor: 'var(--theme-board-border, #1e293b)',
          }}
          className="w-full max-w-[min(88vw,440px)] aspect-square p-2 sm:p-3 rounded-3xl border shadow-2xl overflow-hidden flex items-center justify-center transition-colors"
        >
          <div
            style={{ backgroundColor: 'var(--theme-grid-bg, #020617)' }}
            className="grid grid-cols-9 grid-rows-9 gap-1 p-1.5 sm:p-2 rounded-2xl w-full h-full aspect-square relative"
          >
            {Array.from({ length: 9 }).map((_, r) =>
              Array.from({ length: 9 }).map((_, c) => {
                const isPlayerYard = r <= 2 && c <= 2; // Top-Left: You (Blue)
                const isAiYard = r >= 6 && c >= 6;     // Bottom-Right: AI (Red)
                const isTopRightCorner = r <= 2 && c >= 6;
                const isBottomLeftCorner = r >= 6 && c <= 2;
                const isCenterCore = r === 4 && c === 4;

                // Private Colored Home Stretches (pos 27, 28, 29)
                const playerHomeStep =
                  r === 4 && c >= 1 && c <= 3 ? 26 + c : null; // (4,1)->27, (4,2)->28, (4,3)->29
                const aiHomeStep =
                  r === 4 && c >= 5 && c <= 7 ? 26 + (8 - c) : null; // (4,7)->27, (4,6)->28, (4,5)->29

                // Shared perimeter cell index 0..27
                const cellTrackIndex = getCellTrackIndex(r, c);
                const isSafeCell =
                  cellTrackIndex !== null && SAFE_TRACK_INDICES.has(cellTrackIndex);
                const isPlayerStart = cellTrackIndex === 1;
                const isAiStart = cellTrackIndex === 15;

                // Yard token slots inside the 3x3 yards
                const yardSlotMap: Record<string, number> = {
                  '0-0': 0, '0-2': 1, '2-0': 2, '2-2': 3, // Blue yard 4 corners
                  '6-6': 0, '6-8': 1, '8-6': 2, '8-8': 3, // Red yard 4 corners
                };
                const slotKey = `${r}-${c}`;
                const playerYardTokenIdx =
                  isPlayerYard && yardSlotMap[slotKey] !== undefined && displayState.playerTokens[yardSlotMap[slotKey]] === -1
                    ? yardSlotMap[slotKey]
                    : null;
                const aiYardTokenIdx =
                  isAiYard && yardSlotMap[slotKey] !== undefined && displayState.aiTokens[yardSlotMap[slotKey]] === -1
                    ? yardSlotMap[slotKey]
                    : null;

                // Active tokens on perimeter track or home stretch
                const playerTokenIndicesOnCell: number[] = [];
                const aiTokenIndicesOnCell: number[] = [];

                displayState.playerTokens.forEach((pos, idx) => {
                  if (cellTrackIndex !== null && pos >= 0 && pos <= 26) {
                    if (toSharedTrackIndex(pos, true) === cellTrackIndex) {
                      playerTokenIndicesOnCell.push(idx);
                    }
                  } else if (playerHomeStep !== null && pos === playerHomeStep) {
                    playerTokenIndicesOnCell.push(idx);
                  }
                });

                displayState.aiTokens.forEach((pos, idx) => {
                  if (cellTrackIndex !== null && pos >= 0 && pos <= 26) {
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

                // Inactive cross fillers (vertical col 4 top/bottom + center diagonal pockets)
                const isTrackOrLane =
                  cellTrackIndex !== null ||
                  playerHomeStep !== null ||
                  aiHomeStep !== null ||
                  isCenterCore;

                let cellBg = 'var(--theme-cell-dark, #0f172a)';
                if (isPlayerYard) cellBg = 'rgba(6, 182, 212, 0.18)';
                else if (isAiYard) cellBg = 'rgba(244, 63, 94, 0.18)';
                else if (isTopRightCorner || isBottomLeftCorner) cellBg = 'rgba(15, 23, 42, 0.45)';
                else if (isCenterCore) cellBg = 'var(--theme-accent-primary, #06b6d4)';
                else if (playerHomeStep !== null || isPlayerStart) cellBg = 'rgba(6, 182, 212, 0.25)';
                else if (aiHomeStep !== null || isAiStart) cellBg = 'rgba(244, 63, 94, 0.25)';
                else if (isSafeCell) cellBg = 'rgba(245, 158, 11, 0.15)';
                else if (!isTrackOrLane) cellBg = 'rgba(30, 41, 59, 0.35)';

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
                        : 'var(--theme-border-hairline, rgba(255,255,255,0.1))',
                    }}
                    className={`aspect-square w-full h-full relative rounded-md flex items-center justify-center select-none overflow-hidden border transition-all ${
                      isCellClickable ? 'ring-2 ring-cyan-400 cursor-pointer animate-pulse z-10' : ''
                    }`}
                  >
                    {/* Yard Labels */}
                    {isPlayerYard && r === 1 && c === 1 && (
                      <span className="text-[9px] font-black font-mono text-cyan-300 tracking-wider">
                        YOU
                      </span>
                    )}
                    {isAiYard && r === 7 && c === 7 && (
                      <span className="text-[9px] font-black font-mono text-rose-300 tracking-wider">
                        AI
                      </span>
                    )}

                    {/* Center HOME Core */}
                    {isCenterCore && (
                      <div className="flex flex-col items-center justify-center text-slate-950 leading-none">
                        <Crown className="w-3.5 h-3.5 mb-0.5" />
                        <span className="text-[7px] font-black uppercase">HOME</span>
                        {(playerHomeCount > 0 || aiHomeCount > 0) && (
                          <span className="text-[8px] font-mono font-bold mt-0.5">
                            {playerHomeCount}/{aiHomeCount}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Safe Star Square Marker */}
                    {isSafeCell && playerTokenIndicesOnCell.length === 0 && aiTokenIndicesOnCell.length === 0 && (
                      <Star
                        className={`w-3 h-3 opacity-60 ${
                          isPlayerStart
                            ? 'text-cyan-300'
                            : isAiStart
                            ? 'text-rose-300'
                            : 'text-amber-300'
                        }`}
                      />
                    )}

                    {/* Yard Token Circle */}
                    {playerYardTokenIdx !== null && (
                      <div
                        className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-cyan-500 border-2 border-cyan-200 flex items-center justify-center text-[8px] font-black text-slate-950 shadow-md ${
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
                        className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-rose-500 border-2 border-rose-200 flex items-center justify-center text-[8px] font-black text-white shadow-md"
                        title={`AI Token #${aiYardTokenIdx + 1} (In Yard)`}
                      >
                        {aiYardTokenIdx + 1}
                      </div>
                    )}

                    {/* Active Track & Home Lane Tokens */}
                    {(playerTokenIndicesOnCell.length > 0 || aiTokenIndicesOnCell.length > 0) && (
                      <div className="absolute inset-0 flex items-center justify-center gap-0.5 pointer-events-none">
                        {playerTokenIndicesOnCell.length > 0 && (
                          <div
                            className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-cyan-500 border-2 border-cyan-200 shadow-md flex items-center justify-center text-[8px] font-black text-slate-950 leading-none"
                            title={`Your Token(s): ${playerTokenIndicesOnCell.map((i) => `#${i + 1}`).join(', ')}`}
                          >
                            {playerTokenIndicesOnCell.length > 1
                              ? `×${playerTokenIndicesOnCell.length}`
                              : playerTokenIndicesOnCell[0] + 1}
                          </div>
                        )}
                        {aiTokenIndicesOnCell.length > 0 && (
                          <div
                            className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-rose-500 border-2 border-rose-200 shadow-md flex items-center justify-center text-[8px] font-black text-white leading-none"
                            title={`AI Token(s): ${aiTokenIndicesOnCell.map((i) => `#${i + 1}`).join(', ')}`}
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
        <div className="w-full max-w-[min(88vw,440px)] grid grid-cols-2 gap-3">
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
        <div className="w-full max-w-[min(88vw,440px)] flex items-center justify-center gap-4 text-[11px] text-slate-400 flex-wrap">
          <span className="flex items-center gap-1">
            <Shield className="w-3 h-3 text-amber-300" /> ★ = Safe Square
          </span>
          <span>6 = Deploy / Bonus Roll</span>
          <span>⚔ Capture = Bonus Roll</span>
          <span>Exact roll to reach HOME</span>
        </div>
      </div>
    </BaseGameContainer>
  );
};

export default LudoGame;
