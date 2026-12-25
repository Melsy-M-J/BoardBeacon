import React, { useState, useEffect, useCallback, useContext, useRef } from 'react';
import { GameComponentProps, AIDifficulty } from '../../types';
import { useMoveRecorder } from '../../hooks/useMoveRecorder';
import BaseGameContainer from '../../components/base/BaseGameContainer';
import { GameAudioContext } from '../../contexts/AudioContext';
import { AuthContext } from '../../contexts/AuthContext';
import {
  CHOMP_PRESETS,
  ChompBoardState,
  ChompSizePreset,
  applyChompMove,
  chooseChompAiMove,
  countBiteRemoval,
  countRemainingCells,
  createInitialChompBoard,
  formatChompNotation,
  isCellRemaining,
  isOnlyPoisonLeft,
} from './chompEngine';
import { Bot, Skull, Users, AlertTriangle, Play, SlidersHorizontal } from 'lucide-react';

type GameMode = 'ai' | 'pvp';
type TurnOwner = 'player1' | 'ai' | 'player2';

export const ChompGame: React.FC<GameComponentProps> = ({
  onBackToLobby,
  gameName,
  difficulty: initialDifficulty = 'Medium',
}) => {
  const { playMoveSound, playWinSound, playLoseSound, soundEnabled, toggleSound } =
    useContext(GameAudioContext);
  const { recordMatchResult } = useContext(AuthContext);

  const [preset, setPreset] = useState<ChompSizePreset>(CHOMP_PRESETS[1]); // 4x7 Classic
  const [mode, setMode] = useState<GameMode>('ai');
  const [draftPreset, setDraftPreset] = useState<ChompSizePreset>(CHOMP_PRESETS[1]);
  const [draftMode, setDraftMode] = useState<GameMode>('ai');
  const [isSetupOpen, setIsSetupOpen] = useState<boolean>(true);
  const difficulty: AIDifficulty = initialDifficulty as AIDifficulty;
  const [board, setBoard] = useState<ChompBoardState>(() =>
    createInitialChompBoard(CHOMP_PRESETS[1].rows, CHOMP_PRESETS[1].cols)
  );
  const [currentTurn, setCurrentTurn] = useState<TurnOwner>('player1');
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number } | null>(null);
  const [recentlyChomped, setRecentlyChomped] = useState<Set<string>>(new Set());
  const aiTimerRef = useRef<number | null>(null);
  const chompAnimRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
      if (chompAnimRef.current !== null) window.clearTimeout(chompAnimRef.current);
    };
  }, []);

  const initialBoard = createInitialChompBoard(preset.rows, preset.cols);

  const recorder = useMoveRecorder<ChompBoardState>({
    gameId: 'chomp',
    gameName,
    initialBoard,
    onGameEnd: (result, moves) => {
      if (result.winner === 'player1') {
        playWinSound();
      } else if (result.winner === 'ai') {
        playLoseSound();
      } else {
        playWinSound();
      }
      recordMatchResult({
        gameId: 'chomp',
        gameName,
        result:
          mode === 'ai'
            ? result.winner === 'player1'
              ? 'win'
              : 'loss'
            : result.winner === 'player1'
            ? 'win'
            : 'loss',
        turns: moves.length,
        durationSeconds: result.durationSeconds,
        difficulty: mode === 'ai' ? difficulty : undefined,
        moveHistorySummary: moves.map((m) => `${m.playerName}: ${m.notation}`),
      });
    },
  });

  const activeBoard: ChompBoardState =
    recorder.isReviewMode && recorder.activeSnapshot
      ? recorder.activeSnapshot
      : board;

  const isAiTurn =
    !isSetupOpen &&
    mode === 'ai' &&
    currentTurn === 'ai' &&
    !recorder.isGameOver &&
    !recorder.isReviewMode;
  const remainingCount = countRemainingCells(activeBoard);
  const onlyPoison = isOnlyPoisonLeft(activeBoard);

  const previewBiteCount =
    hoveredCell && !isSetupOpen && !recorder.isReviewMode && !recorder.isGameOver && !isAiTurn
      ? countBiteRemoval(activeBoard, hoveredCell.r, hoveredCell.c)
      : 0;

  const performMove = useCallback(
    (r: number, c: number, actor: TurnOwner, currentState: ChompBoardState) => {
      if (!isCellRemaining(currentState, r, c)) return;

      const isPoison = r === 0 && c === 0;
      const removedKeys = new Set<string>();
      for (let rr = r; rr < currentState.rows; rr++) {
        for (let cc = c; cc < currentState.rowLengths[rr]; cc++) {
          removedKeys.add(`${rr}-${cc}`);
        }
      }
      const nextState = applyChompMove(currentState, r, c, actor);
      const removedCount = nextState.lastMove?.removedCount || 0;

      if (chompAnimRef.current !== null) window.clearTimeout(chompAnimRef.current);
      setRecentlyChomped(removedKeys);
      chompAnimRef.current = window.setTimeout(() => {
        setRecentlyChomped(new Set());
        chompAnimRef.current = null;
      }, 320);

      setBoard(nextState);
      setHoveredCell(null);
      playMoveSound(isPoison ? 'capture' : 'place');

      const actorName =
        actor === 'player1'
          ? mode === 'pvp'
            ? 'Player 1'
            : 'You'
          : actor === 'ai'
          ? `BoardBeacon AI (${difficulty})`
          : 'Player 2';

      recorder.recordMove({
        player: actor === 'player2' ? 'player2' : actor,
        playerName: actorName,
        playerType: actor === 'ai' ? 'ai' : 'human',
        notation: formatChompNotation(r, c, removedCount, isPoison),
        action: isPoison ? 'Ate Poison Square' : 'Chomped Chocolate',
        description: isPoison
          ? `${actorName} was forced to eat the poisoned square at Row 1, Col 1!`
          : `${actorName} chomped ${removedCount} ${removedCount === 1 ? 'square' : 'squares'} starting from Row ${r + 1}, Col ${c + 1}.`,
        boardSnapshot: nextState,
      });

      if (isPoison) {
        const winnerKey =
          actor === 'player1' ? (mode === 'ai' ? 'ai' : 'player2') : 'player1';
        const winnerName =
          winnerKey === 'player1'
            ? mode === 'pvp'
              ? 'Player 1'
              : 'You'
            : winnerKey === 'ai'
            ? `AI (${difficulty})`
            : 'Player 2';
        recorder.finishGame({
          winner: winnerKey,
          winnerName,
          reason: `${actorName} ate the poisoned top-left square! ${winnerName} wins.`,
        });
        return;
      }

      const nextTurn: TurnOwner =
        actor === 'player1' ? (mode === 'ai' ? 'ai' : 'player2') : 'player1';
      setCurrentTurn(nextTurn);
    },
    [difficulty, mode, playMoveSound, recorder]
  );

  // Trigger AI turn
  useEffect(() => {
    if (!isAiTurn) return;
    aiTimerRef.current = window.setTimeout(() => {
      const choice = chooseChompAiMove(board, difficulty);
      performMove(choice.r, choice.c, 'ai', board);
      aiTimerRef.current = null;
    }, 520);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [isAiTurn, board, difficulty, performMove]);

  const handleRestartWithPreset = useCallback(
    (nextPreset: ChompSizePreset = preset, nextMode: GameMode = mode) => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      if (chompAnimRef.current !== null) {
        window.clearTimeout(chompAnimRef.current);
        chompAnimRef.current = null;
      }
      const fresh = createInitialChompBoard(nextPreset.rows, nextPreset.cols);
      setPreset(nextPreset);
      setMode(nextMode);
      setBoard(fresh);
      setCurrentTurn('player1');
      setHoveredCell(null);
      setRecentlyChomped(new Set());
      recorder.resetGame(fresh);
    },
    [mode, preset, recorder]
  );

  const handleConfirmSetup = () => {
    setIsSetupOpen(false);
    handleRestartWithPreset(draftPreset, draftMode);
  };

  const handleOpenSetup = () => {
    setDraftPreset(preset);
    setDraftMode(mode);
    setIsSetupOpen(true);
  };

  const canInteract =
    !isSetupOpen && !recorder.isReviewMode && !recorder.isGameOver && !isAiTurn;

  const statusMessage = recorder.isGameOver
    ? recorder.gameResult?.reason || 'Match finished!'
    : isAiTurn
    ? `AI (${difficulty}) is calculating its bite...`
    : onlyPoison
    ? mode === 'pvp'
      ? `${currentTurn === 'player1' ? 'Player 1' : 'Player 2'} must take the poisoned square!`
      : 'Only the poisoned square remains — click it to concede.'
    : mode === 'pvp'
    ? `${currentTurn === 'player1' ? 'Player 1' : 'Player 2'}'s turn — bite any safe chocolate square!`
    : 'Your turn — click any square to bite it and everything below & right.';

  return (
    <BaseGameContainer
      gameName={gameName}
      gameCategory="Strategy"
      onBackToLobby={onBackToLobby}
      recorder={recorder}
      onRestartGame={() => handleRestartWithPreset(preset, mode)}
      soundEnabled={soundEnabled}
      onToggleSound={toggleSound}
      statusMessage={statusMessage}
      isAiTurn={isAiTurn}
      difficulty={mode === 'ai' ? difficulty : undefined}
    >
      <div className="w-full flex flex-col items-center gap-5">
        {/* Live Bar Counter & Bite Preview */}
        <div className="w-full max-w-2xl flex items-center justify-between gap-3 px-4 py-2 rounded-xl bg-[var(--theme-bg-canvas)]/60 border border-[var(--theme-border-hairline)] text-xs flex-wrap">
          <div className="flex items-center gap-3">
            <span className="text-[var(--theme-text-secondary)]">
              Squares Left:{' '}
              <strong className="font-mono text-amber-300">
                {remainingCount} / {activeBoard.rows * activeBoard.cols}
              </strong>
            </span>
            <button
              type="button"
              onClick={handleOpenSetup}
              className="px-2 py-1 rounded-lg bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/60 text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Setup</span>
            </button>
            {onlyPoison && !recorder.isGameOver && (
              <span className="flex items-center gap-1 text-emerald-400 font-bold animate-pulse">
                <AlertTriangle className="w-3.5 h-3.5" />
                Poison square forced!
              </span>
            )}
          </div>

          <div className="font-mono text-[11px]">
            {previewBiteCount > 0 ? (
              hoveredCell?.r === 0 && hoveredCell?.c === 0 ? (
                <span className="text-rose-400 font-bold">☠ Eat poison (lose!)</span>
              ) : (
                <span className="text-amber-300 font-bold">
                  Bite removes {previewBiteCount} {previewBiteCount === 1 ? 'sq' : 'sqs'}
                </span>
              )
            ) : activeBoard.lastMove ? (
              <span className="text-[var(--theme-text-secondary)]">
                Last: R{activeBoard.lastMove.r + 1}C{activeBoard.lastMove.c + 1} (-
                {activeBoard.lastMove.removedCount})
              </span>
            ) : (
              <span className="text-[var(--theme-text-secondary)]">
                Avoid top-left (R1C1)
              </span>
            )}
          </div>
        </div>

        {/* Chocolate Bar Tray */}
        <div
          className="w-full max-w-2xl p-4 sm:p-6 rounded-3xl border border-[var(--theme-border-hairline)] shadow-2xl"
          style={{
            background:
              'linear-gradient(145deg, var(--theme-board-casing, #1c1917), rgba(15, 10, 8, 0.92))',
          }}
          onMouseLeave={() => setHoveredCell(null)}
        >
          {/* Wrapper Foil Lip */}
          <div className="flex items-center justify-between px-2 pb-2.5 text-[10px] font-mono text-amber-200/50 uppercase tracking-widest select-none">
            <span>BoardBeacon Cocoa Bar · {activeBoard.rows}×{activeBoard.cols}</span>
            <span>Top-left is poisoned</span>
          </div>

          <div
            className="grid gap-1.5 sm:gap-2 p-2.5 sm:p-3 rounded-2xl border border-amber-900/40 bg-black/35 shadow-inner"
            style={{
              gridTemplateColumns: `repeat(${activeBoard.cols}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: activeBoard.rows }).map((_, r) =>
              Array.from({ length: activeBoard.cols }).map((__, c) => {
                const exists = isCellRemaining(activeBoard, r, c);
                const isPoison = r === 0 && c === 0;
                const key = `${r}-${c}`;
                const wasJustChomped = recentlyChomped.has(key);
                const inBitePreview =
                  exists &&
                  canInteract &&
                  hoveredCell !== null &&
                  r >= hoveredCell.r &&
                  c >= hoveredCell.c;
                const isBiteCorner =
                  inBitePreview && hoveredCell?.r === r && hoveredCell?.c === c;
                const isDangerPoisonPreview =
                  inBitePreview && hoveredCell?.r === 0 && hoveredCell?.c === 0;

                if (!exists) {
                  return (
                    <div
                      key={key}
                      className={`aspect-square rounded-xl border border-dashed border-amber-900/20 bg-black/25 flex items-center justify-center transition-all duration-300 ${
                        wasJustChomped ? 'bg-amber-700/25 scale-90 animate-pulse' : ''
                      }`}
                      aria-hidden="true"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-900/20" />
                    </div>
                  );
                }

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!canInteract}
                    onMouseEnter={() => canInteract && setHoveredCell({ r, c })}
                    onClick={() => canInteract && performMove(r, c, currentTurn, board)}
                    aria-label={
                      isPoison
                        ? 'Poisoned square Row 1 Col 1'
                        : `Chocolate square Row ${r + 1} Column ${c + 1}`
                    }
                    className={`aspect-square w-full rounded-xl relative flex items-center justify-center select-none transition-all duration-150 ${
                      canInteract ? 'cursor-pointer active:scale-95' : 'cursor-default'
                    } ${
                      isPoison
                        ? onlyPoison && !recorder.isGameOver
                          ? 'ring-2 ring-emerald-300 animate-pulse shadow-[0_0_24px_rgba(16,185,129,0.65)]'
                          : isDangerPoisonPreview
                          ? 'ring-2 ring-rose-400 scale-[1.03] shadow-[0_0_20px_rgba(244,63,94,0.55)]'
                          : 'ring-1 ring-emerald-400/70 shadow-lg'
                        : isBiteCorner
                        ? 'ring-2 ring-amber-300 scale-[1.03] z-10'
                        : inBitePreview
                        ? isDangerPoisonPreview
                          ? 'ring-1 ring-rose-400/70 opacity-65 scale-[0.96]'
                          : 'ring-1 ring-amber-300/70 opacity-60 scale-[0.95]'
                        : 'hover:brightness-110 shadow-md'
                    }`}
                    style={
                      isPoison
                        ? {
                            background:
                              'linear-gradient(145deg, #10b981 0%, #047857 60%, #064e3b 100%)',
                            boxShadow:
                              'inset 2px 2px 3px rgba(167,243,208,0.4), inset -2px -2px 4px rgba(2,44,34,0.75)',
                          }
                        : {
                            background: inBitePreview
                              ? isDangerPoisonPreview
                                ? 'linear-gradient(145deg, #9f1239 0%, #581c2c 100%)'
                                : 'linear-gradient(145deg, #92400e 0%, #451a03 100%)'
                              : 'linear-gradient(145deg, #7c4a2d 0%, #5b331d 55%, #3d2111 100%)',
                            boxShadow:
                              'inset 2px 2px 3px rgba(251,191,36,0.18), inset -3px -3px 5px rgba(18,8,3,0.68)',
                          }
                    }
                  >
                    {/* Embossed inner ridge like a real chocolate piece */}
                    <div
                      className={`absolute inset-[14%] rounded-md border flex items-center justify-center ${
                        isPoison
                          ? 'border-emerald-200/40 bg-emerald-950/30'
                          : 'border-amber-200/15 bg-black/15'
                      }`}
                    >
                      {isPoison ? (
                        <Skull className="w-[62%] h-[62%] text-emerald-100 drop-shadow-md" />
                      ) : (
                        <span className="text-[9px] sm:text-[10px] font-mono text-amber-200/35">
                          {r + 1},{c + 1}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <p className="text-[11px] text-center text-amber-200/55 mt-3">
            Clicking a square eats it plus every remaining square <strong>below and to the right</strong>. Force your opponent to eat the green poisoned corner!
          </p>
        </div>
      </div>

      {/* Floating Setup Modal (shown before the board starts) */}
      {isSetupOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card, #0f172a)',
              borderColor: 'var(--theme-border-hairline, #1e293b)',
            }}
            className="w-full max-w-md border rounded-3xl p-6 sm:p-7 shadow-2xl flex flex-col gap-5 animate-scale-in"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                <Skull className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[var(--theme-text-primary)]">
                  Chomp Match Setup
                </h2>
                <p className="text-xs text-[var(--theme-text-secondary)]">
                  Choose opponents and chocolate bar size before starting.
                </p>
              </div>
            </div>

            {/* Opponent Mode Selection */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">
                Opponent Mode
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDraftMode('ai')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                    draftMode === 'ai'
                      ? 'bg-[var(--theme-accent-primary)]/15 border-[var(--theme-accent-primary)] ring-1 ring-[var(--theme-accent-primary)]/50'
                      : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/40'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-[var(--theme-text-primary)]">
                    <Bot className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                    <span>vs AI</span>
                  </div>
                  <span className="text-[11px] text-[var(--theme-text-secondary)]">
                    Uses app difficulty ({difficulty})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraftMode('pvp')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                    draftMode === 'pvp'
                      ? 'bg-[var(--theme-accent-primary)]/15 border-[var(--theme-accent-primary)] ring-1 ring-[var(--theme-accent-primary)]/50'
                      : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/40'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-[var(--theme-text-primary)]">
                    <Users className="w-4 h-4 text-amber-400" />
                    <span>2P Local</span>
                  </div>
                  <span className="text-[11px] text-[var(--theme-text-secondary)]">
                    Pass &amp; play on one screen
                  </span>
                </button>
              </div>
            </div>

            {/* Table Size Selection */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">
                Table Size
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {CHOMP_PRESETS.map((p) => {
                  const selected = draftPreset.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setDraftPreset(p)}
                      className={`p-3 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                        selected
                          ? 'bg-amber-600/25 border-amber-400 ring-1 ring-amber-400/50 text-amber-200'
                          : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] hover:border-amber-500/40'
                      }`}
                    >
                      <span className="font-mono font-black text-base">{p.label}</span>
                      <span className="text-[10px] text-[var(--theme-text-secondary)] capitalize">
                        {p.id} · {p.rows * p.cols} sq
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onBackToLobby}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[var(--theme-bg-canvas)] hover:bg-slate-800 border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] font-semibold text-xs transition-colors cursor-pointer"
              >
                Back to Lobby
              </button>
              <button
                type="button"
                onClick={handleConfirmSetup}
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20 transition-transform active:scale-95 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start Game</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </BaseGameContainer>
  );
};

export default ChompGame;
