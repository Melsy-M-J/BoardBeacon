import React, { useState, useEffect, useContext } from 'react';
import { GameComponentProps } from '../../types';
import { useMoveRecorder } from '../../hooks/useMoveRecorder';
import BaseGameContainer from '../../components/base/BaseGameContainer';
import { GameAudioContext } from '../../contexts/AudioContext';
import { AuthContext } from '../../contexts/AuthContext';
import { Dices, ArrowUpRight, ArrowDownRight } from 'lucide-react';

interface SLState {
  playerPos: number; // 1 to 100
  aiPos: number;     // 1 to 100
  lastRoll: number;
}

const LADDERS: Record<number, number> = {
  4: 14,
  9: 31,
  20: 38,
  28: 84,
  40: 59,
  51: 67,
  63: 81,
  71: 91,
};

const SNAKES: Record<number, number> = {
  17: 7,
  54: 34,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  99: 78,
};

const SNAKE_PALETTES = [
  { body: '#f43f5e', stripe: '#fda4af', eye: '#fef08a' },
  { body: '#e11d48', stripe: '#fecdd3', eye: '#fde047' },
  { body: '#ea580c', stripe: '#fdba74', eye: '#fef9c3' },
  { body: '#db2777', stripe: '#f9a8d4', eye: '#fef08a' },
];

function getSquareCoords(sq: number): { x: number; y: number } {
  const zeroIdx = Math.max(0, Math.min(99, sq - 1));
  const r = Math.floor(zeroIdx / 10); // 0 = bottom (1-10), 9 = top (91-100)
  const offset = zeroIdx % 10;
  const col = r % 2 === 1 ? 9 - offset : offset;
  const visualRow = 9 - r; // 0 = top, 9 = bottom
  // 1000x1000 viewBox across 10 cells + 9 small grid gaps
  return {
    x: 45.5 + col * 101,
    y: 45.5 + visualRow * 101,
  };
}

function buildLadderGeometry(from: number, to: number) {
  const start = getSquareCoords(from);
  const end = getSquareCoords(to);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const trim = Math.min(18, len * 0.12);
  const x1 = start.x + ux * trim;
  const y1 = start.y + uy * trim;
  const x2 = end.x - ux * trim;
  const y2 = end.y - uy * trim;

  const halfWidth = 12;
  const rail1 = {
    x1: x1 + nx * halfWidth,
    y1: y1 + ny * halfWidth,
    x2: x2 + nx * halfWidth,
    y2: y2 + ny * halfWidth,
  };
  const rail2 = {
    x1: x1 - nx * halfWidth,
    y1: y1 - ny * halfWidth,
    x2: x2 - nx * halfWidth,
    y2: y2 - ny * halfWidth,
  };

  const innerLen = Math.max(1, len - trim * 2);
  const rungCount = Math.max(3, Math.floor(innerLen / 26));
  const rungs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 1; i <= rungCount; i++) {
    const t = i / (rungCount + 1);
    const cx = x1 + (x2 - x1) * t;
    const cy = y1 + (y2 - y1) * t;
    rungs.push({
      x1: cx + nx * halfWidth,
      y1: cy + ny * halfWidth,
      x2: cx - nx * halfWidth,
      y2: cy - ny * halfWidth,
    });
  }

  return { rail1, rail2, rungs, start, end };
}

function buildSnakeGeometry(from: number, to: number) {
  const head = getSquareCoords(from);
  const tail = getSquareCoords(to);
  const dx = tail.x - head.x;
  const dy = tail.y - head.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const headInset = 10;
  const tailInset = 12;
  const sx = head.x + ux * headInset;
  const sy = head.y + uy * headInset;
  const ex = tail.x - ux * tailInset;
  const ey = tail.y - uy * tailInset;

  const spanX = ex - sx;
  const spanY = ey - sy;
  const spanLen = Math.hypot(spanX, spanY) || 1;
  const segments = Math.max(2, Math.min(6, Math.round(spanLen / 95)));
  const amp = Math.min(26, Math.max(15, spanLen * 0.1));

  let path = `M ${sx.toFixed(1)} ${sy.toFixed(1)}`;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const tm = (t0 + t1) / 2;
    const sign = i % 2 === 0 ? 1 : -1;
    // Taper amplitude smoothly near head & tail
    const taper = Math.sin(tm * Math.PI) * 0.65 + 0.35;
    const cpx = sx + spanX * tm + nx * amp * sign * taper;
    const cpy = sy + spanY * tm + ny * amp * sign * taper;
    const px = sx + spanX * t1;
    const py = sy + spanY * t1;
    path += ` Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
  }

  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { path, headX: sx, headY: sy, tailX: ex, tailY: ey, angleDeg };
}

export const SnakesAndLaddersGame: React.FC<GameComponentProps> = ({ onBackToLobby, gameName }) => {
  const { playMoveSound, playWinSound, playLoseSound, soundEnabled, toggleSound } = useContext(GameAudioContext);
  const { recordMatchResult } = useContext(AuthContext);

  const initialSL: SLState = { playerPos: 1, aiPos: 1, lastRoll: 0 };
  const [gameState, setGameState] = useState<SLState>(initialSL);
  const [isPlayerTurn, setIsPlayerTurn] = useState<boolean>(true);
  const [rolling, setRolling] = useState<boolean>(false);
  const [hoveredSquare, setHoveredSquare] = useState<number | null>(null);
  const [lastMoveEvent, setLastMoveEvent] = useState<{
    who: 'player' | 'ai';
    type: 'hop' | 'ladder' | 'snake';
  } | null>(null);

  const recorder = useMoveRecorder<SLState>({
    gameId: 'snake-and-ladder',
    gameName,
    initialBoard: initialSL,
    onGameEnd: (result, moves) => {
      if (result.winner === 'player1') {
        playWinSound();
      } else {
        playLoseSound();
      }
      recordMatchResult({
        gameId: 'snake-and-ladder',
        gameName,
        result: result.winner === 'player1' ? 'win' : 'loss',
        turns: moves.length,
        durationSeconds: result.durationSeconds,
        moveHistorySummary: moves.map((m) => `${m.playerName}: ${m.notation}`),
      });
    },
  });

  const rollDice = () => Math.floor(Math.random() * 6) + 1;

  // Handle Player Roll
  const handlePlayerRoll = () => {
    if (recorder.isReviewMode || recorder.isGameOver || !isPlayerTurn || rolling) return;

    setRolling(true);
    playMoveSound('jump');

    setTimeout(() => {
      const roll = rollDice();
      let nextPos = gameState.playerPos + roll;
      if (nextPos > 100) {
        nextPos = gameState.playerPos; // Exact roll needed to win
      }

      let action = `Rolled ${roll}`;
      let eventType: 'hop' | 'ladder' | 'snake' = 'hop';

      if (LADDERS[nextPos]) {
        nextPos = LADDERS[nextPos];
        action = `Ladder Jump! (+${roll})`;
        eventType = 'ladder';
      } else if (SNAKES[nextPos]) {
        nextPos = SNAKES[nextPos];
        action = `Snake Slide! (+${roll})`;
        eventType = 'snake';
      }

      const newState: SLState = {
        ...gameState,
        playerPos: nextPos,
        lastRoll: roll,
      };

      setGameState(newState);
      setLastMoveEvent({ who: 'player', type: eventType });
      setRolling(false);

      const notation = `Roll ${roll} -> Sq ${nextPos}`;
      const desc = `You rolled a ${roll} and landed on square ${nextPos}${
        eventType === 'ladder'
          ? ' (Climbed a ladder!)'
          : eventType === 'snake'
          ? ' (Slid down a snake!)'
          : ''
      }`;

      recorder.recordMove({
        player: 'player1',
        playerName: 'You (Blue)',
        playerType: 'human',
        notation,
        action,
        description: desc,
        boardSnapshot: newState,
        highlightCells: [{ index: nextPos, type: 'to' }],
      });

      if (nextPos === 100) {
        recorder.finishGame({
          winner: 'player1',
          winnerName: 'You',
          reason: 'You reached square 100 first!',
        });
      } else {
        setIsPlayerTurn(false);
      }
    }, 400);
  };

  // AI Turn
  useEffect(() => {
    if (!isPlayerTurn && !recorder.isGameOver && !recorder.isReviewMode) {
      const timer = setTimeout(() => {
        const roll = rollDice();
        let nextPos = gameState.aiPos + roll;
        if (nextPos > 100) {
          nextPos = gameState.aiPos;
        }

        let action = `Rolled ${roll}`;
        let eventType: 'hop' | 'ladder' | 'snake' = 'hop';

        if (LADDERS[nextPos]) {
          nextPos = LADDERS[nextPos];
          action = `Ladder Jump! (+${roll})`;
          eventType = 'ladder';
        } else if (SNAKES[nextPos]) {
          nextPos = SNAKES[nextPos];
          action = `Snake Slide! (+${roll})`;
          eventType = 'snake';
        }

        const newState: SLState = {
          ...gameState,
          aiPos: nextPos,
          lastRoll: roll,
        };

        setGameState(newState);
        setLastMoveEvent({ who: 'ai', type: eventType });

        const notation = `Roll ${roll} -> Sq ${nextPos}`;
        const desc = `AI rolled a ${roll} and landed on square ${nextPos}${
          eventType === 'ladder'
            ? ' (Climbed a ladder!)'
            : eventType === 'snake'
            ? ' (Slid down a snake!)'
            : ''
        }`;

        recorder.recordMove({
          player: 'ai',
          playerName: 'AI Opponent (Red)',
          playerType: 'ai',
          notation,
          action,
          description: desc,
          boardSnapshot: newState,
          highlightCells: [{ index: nextPos, type: 'to' }],
        });

        if (nextPos === 100) {
          recorder.finishGame({
            winner: 'ai',
            winnerName: 'AI Opponent',
            reason: 'AI reached square 100 first!',
          });
        } else {
          setIsPlayerTurn(true);
        }
      }, 700);

      return () => clearTimeout(timer);
    }
  }, [isPlayerTurn, gameState, recorder]);

  const handleRestart = () => {
    setGameState(initialSL);
    setIsPlayerTurn(true);
    setRolling(false);
    setLastMoveEvent(null);
    recorder.resetGame(initialSL);
  };

  const displayState: SLState = recorder.isReviewMode
    ? recorder.activeSnapshot || initialSL
    : gameState;

  // Build 10x10 grid with boustrophedon (bouncing) zigzag numbering (100 down to 1)
  const rows = [];
  for (let r = 9; r >= 0; r--) {
    const rowSquares = [];
    for (let c = 0; c < 10; c++) {
      const num = r % 2 === 1 ? r * 10 + (10 - c) : r * 10 + (c + 1);
      rowSquares.push(num);
    }
    rows.push(rowSquares);
  }

  return (
    <BaseGameContainer
      gameName={gameName}
      gameCategory="Race to 100"
      onBackToLobby={onBackToLobby}
      recorder={recorder}
      onRestartGame={handleRestart}
      soundEnabled={soundEnabled}
      onToggleSound={toggleSound}
      statusMessage={isPlayerTurn ? 'Roll the dice to advance!' : 'AI rolling dice...'}
      isAiTurn={!isPlayerTurn && !recorder.isGameOver && !recorder.isReviewMode}
    >
      <div className="flex flex-col items-center gap-4 w-full max-w-lg">
        {/* Dice Controls */}
        {!recorder.isReviewMode && !recorder.isGameOver && (
          <div className="flex items-center gap-4 bg-slate-900/90 p-3 rounded-2xl border border-slate-700 shadow-lg">
            <button
              onClick={handlePlayerRoll}
              disabled={!isPlayerTurn || rolling}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 font-bold text-sm flex items-center gap-2 shadow-md shadow-cyan-500/20 disabled:opacity-40 transition-transform active:scale-95"
            >
              <Dices className={`w-5 h-5 ${rolling ? 'animate-spin' : ''}`} />
              <span>{rolling ? 'Rolling...' : 'Roll Dice'}</span>
            </button>

            {gameState.lastRoll > 0 && (
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="text-slate-400">Last Roll:</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-cyan-300 font-bold border border-slate-700">
                  {gameState.lastRoll}
                </span>
              </div>
            )}
          </div>
        )}

        {/* 10x10 Board - Strictly Square */}
        <div
          style={{
            backgroundColor: 'var(--theme-board-casing, #091322)',
            borderColor: 'var(--theme-board-border, #1e293b)',
          }}
          className="w-full max-w-[min(88vw,460px)] aspect-square p-2 sm:p-3 rounded-3xl border shadow-2xl overflow-hidden flex items-center justify-center transition-colors"
        >
          <div
            style={{
              backgroundColor: 'var(--theme-grid-bg, #020617)',
            }}
            className="p-1.5 sm:p-2 rounded-2xl w-full h-full aspect-square"
          >
            <div className="relative w-full h-full">
              <div className="grid grid-cols-10 grid-rows-10 gap-1 w-full h-full">
                {rows.map((row) =>
                  row.map((sq) => {
                    const hasPlayer = displayState.playerPos === sq;
                    const hasAi = displayState.aiPos === sq;
                    const ladderTo = LADDERS[sq];
                    const snakeTo = SNAKES[sq];
                    const isLadderStart = ladderTo !== undefined;
                    const isSnakeStart = snakeTo !== undefined;
                    const isHighlightedTarget =
                      (hoveredSquare !== null &&
                        (LADDERS[hoveredSquare] === sq || SNAKES[hoveredSquare] === sq)) ||
                      hoveredSquare === sq;

                    const isPlayerAnimated = hasPlayer && lastMoveEvent?.who === 'player';
                    const isAiAnimated = hasAi && lastMoveEvent?.who === 'ai';

                    const playerAnimClass = isPlayerAnimated
                      ? lastMoveEvent.type === 'ladder'
                        ? 'anim-climb-ladder'
                        : lastMoveEvent.type === 'snake'
                        ? 'anim-slide-snake'
                        : 'anim-pawn-hop'
                      : '';

                    const aiAnimClass = isAiAnimated
                      ? lastMoveEvent.type === 'ladder'
                        ? 'anim-climb-ladder'
                        : lastMoveEvent.type === 'snake'
                        ? 'anim-slide-snake'
                        : 'anim-pawn-hop'
                      : '';

                    return (
                      <div
                        key={sq}
                        onMouseEnter={() => {
                          if (isLadderStart || isSnakeStart) setHoveredSquare(sq);
                        }}
                        onMouseLeave={() => {
                          if (hoveredSquare === sq) setHoveredSquare(null);
                        }}
                        title={
                          isLadderStart
                            ? `Ladder: Square ${sq} → ${ladderTo}`
                            : isSnakeStart
                            ? `Snake: Square ${sq} → ${snakeTo}`
                            : `Square ${sq}`
                        }
                        style={{
                          backgroundColor:
                            sq % 2 === 0
                              ? 'var(--theme-cell-dark, #0f172a)'
                              : 'var(--theme-cell-light, #1e293b)',
                          color:
                            sq % 2 === 0
                              ? 'var(--theme-cell-text-dark, #94a3b8)'
                              : 'var(--theme-cell-text-light, #f1f5f9)',
                          borderColor: isHighlightedTarget
                            ? isLadderStart || (hoveredSquare !== null && LADDERS[hoveredSquare] === sq)
                              ? '#34d399'
                              : '#fb7185'
                            : isLadderStart
                            ? 'rgba(16, 185, 129, 0.55)'
                            : isSnakeStart
                            ? 'rgba(244, 63, 94, 0.55)'
                            : 'var(--theme-border-hairline, rgba(255,255,255,0.08))',
                        }}
                        className={`aspect-square w-full h-full relative rounded-md sm:rounded-lg flex items-center justify-center text-[9px] sm:text-[11px] font-mono font-medium select-none overflow-hidden border transition-colors ${
                          isHighlightedTarget ? 'ring-1 ring-white/50' : ''
                        }`}
                      >
                        <span className="absolute top-0.5 left-1 text-[8px] sm:text-[9px] opacity-75 font-mono font-semibold leading-none z-10 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
                          {sq}
                        </span>

                        {isLadderStart && (
                          <span className="absolute bottom-0.5 right-0.5 px-0.5 rounded bg-slate-950/65 text-[7px] sm:text-[8px] font-mono font-bold text-emerald-300 leading-tight z-10">
                            ↑{ladderTo}
                          </span>
                        )}
                        {isSnakeStart && (
                          <span className="absolute bottom-0.5 right-0.5 px-0.5 rounded bg-slate-950/65 text-[7px] sm:text-[8px] font-mono font-bold text-rose-300 leading-tight z-10">
                            ↓{snakeTo}
                          </span>
                        )}

                        {/* Pawns */}
                        <div className="absolute inset-0 flex items-center justify-center gap-0.5 z-20 pointer-events-none">
                          {hasPlayer && (
                            <div
                              style={{
                                backgroundColor: 'var(--theme-piece-player, #06b6d4)',
                                borderColor: 'var(--theme-piece-player-border, #67e8f9)',
                              }}
                              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border-2 shadow-lg ${
                                playerAnimClass || ''
                              }`}
                              title="You"
                            />
                          )}
                          {hasAi && (
                            <div
                              style={{
                                backgroundColor: 'var(--theme-piece-opponent, #f43f5e)',
                                borderColor: 'var(--theme-piece-opponent-border, #fda4af)',
                              }}
                              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border-2 shadow-lg ${
                                aiAnimClass || ''
                              }`}
                              title="AI"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Visual Snakes & Ladders SVG Overlay */}
              <svg
                viewBox="0 0 1000 1000"
                className="absolute inset-0 w-full h-full pointer-events-none z-[15]"
                aria-hidden="true"
              >
                {/* Draw Ladders */}
                {Object.entries(LADDERS).map(([fromStr, to]) => {
                  const from = Number(fromStr);
                  const { rail1, rail2, rungs } = buildLadderGeometry(from, to);
                  const isActive = hoveredSquare === from;
                  const dimmed = hoveredSquare !== null && !isActive;

                  return (
                    <g
                      key={`ladder-${from}-${to}`}
                      opacity={dimmed ? 0.28 : isActive ? 1 : 0.88}
                      style={{ transition: 'opacity 150ms ease' }}
                    >
                      {/* Shadow layer */}
                      <g stroke="rgba(2, 6, 23, 0.65)" strokeLinecap="round">
                        <line x1={rail1.x1} y1={rail1.y1} x2={rail1.x2} y2={rail1.y2} strokeWidth={9} />
                        <line x1={rail2.x1} y1={rail2.y1} x2={rail2.x2} y2={rail2.y2} strokeWidth={9} />
                        {rungs.map((rung, idx) => (
                          <line key={idx} x1={rung.x1} y1={rung.y1} x2={rung.x2} y2={rung.y2} strokeWidth={7} />
                        ))}
                      </g>

                      {/* Emerald-wood rails & rungs */}
                      <g stroke={isActive ? '#6ee7b7' : '#10b981'} strokeLinecap="round">
                        <line x1={rail1.x1} y1={rail1.y1} x2={rail1.x2} y2={rail1.y2} strokeWidth={5.5} />
                        <line x1={rail2.x1} y1={rail2.y1} x2={rail2.x2} y2={rail2.y2} strokeWidth={5.5} />
                        {rungs.map((rung, idx) => (
                          <line
                            key={idx}
                            x1={rung.x1}
                            y1={rung.y1}
                            x2={rung.x2}
                            y2={rung.y2}
                            stroke={isActive ? '#d1fae5' : '#34d399'}
                            strokeWidth={4}
                          />
                        ))}
                      </g>
                    </g>
                  );
                })}

                {/* Draw Snakes */}
                {Object.entries(SNAKES).map(([fromStr, to], index) => {
                  const from = Number(fromStr);
                  const palette = SNAKE_PALETTES[index % SNAKE_PALETTES.length];
                  const { path, headX, headY, tailX, tailY, angleDeg } = buildSnakeGeometry(from, to);
                  const isActive = hoveredSquare === from;
                  const dimmed = hoveredSquare !== null && !isActive;

                  return (
                    <g
                      key={`snake-${from}-${to}`}
                      opacity={dimmed ? 0.28 : isActive ? 1 : 0.9}
                      style={{ transition: 'opacity 150ms ease' }}
                    >
                      {/* Outer outline for contrast across dark and light themes */}
                      <path
                        d={path}
                        fill="none"
                        stroke="rgba(2, 6, 23, 0.72)"
                        strokeWidth={isActive ? 20 : 17}
                        strokeLinecap="round"
                      />
                      {/* Snake body */}
                      <path
                        d={path}
                        fill="none"
                        stroke={palette.body}
                        strokeWidth={isActive ? 14 : 11.5}
                        strokeLinecap="round"
                      />
                      {/* Scale pattern */}
                      <path
                        d={path}
                        fill="none"
                        stroke={palette.stripe}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray="3 16"
                      />

                      {/* Tapered tail tip */}
                      <circle cx={tailX} cy={tailY} r={4} fill={palette.stripe} stroke="rgba(2,6,23,0.65)" strokeWidth={1.5} />

                      {/* Snake head oriented along body direction */}
                      <g transform={`translate(${headX.toFixed(1)}, ${headY.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}>
                        {/* Forked tongue */}
                        <path
                          d="M -11 0 L -19 0 M -17 0 L -22 -4 M -17 0 L -22 4"
                          fill="none"
                          stroke="#fda4af"
                          strokeWidth={2.2}
                          strokeLinecap="round"
                        />
                        <ellipse
                          cx={0}
                          cy={0}
                          rx={12}
                          ry={9}
                          fill={palette.body}
                          stroke="rgba(2, 6, 23, 0.78)"
                          strokeWidth={2.5}
                        />
                        {/* Eyes */}
                        <circle cx={-3} cy={-4} r={2.5} fill={palette.eye} />
                        <circle cx={-3} cy={4} r={2.5} fill={palette.eye} />
                        <circle cx={-3.8} cy={-4} r={1.2} fill="#020617" />
                        <circle cx={-3.8} cy={4} r={1.2} fill="#020617" />
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-5 text-xs text-slate-400 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-cyan-400" />
            <span>You (Sq {displayState.playerPos})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500" />
            <span>AI (Sq {displayState.aiPos})</span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-400">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Ladder Climb</span>
          </div>
          <div className="flex items-center gap-1.5 text-rose-400">
            <ArrowDownRight className="w-3.5 h-3.5" />
            <span>Snake Slide</span>
          </div>
        </div>
      </div>
    </BaseGameContainer>
  );
};

export default SnakesAndLaddersGame;
