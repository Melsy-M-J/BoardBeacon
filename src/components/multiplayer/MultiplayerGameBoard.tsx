import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from '../../contexts/AuthContext';
import { GameAudioContext } from '../../contexts/AudioContext';
import { MultiplayerRoomDoc } from '../../types';
import {
  C4_COLS,
  buildRoomInviteUrl,
  deleteFriendRoom,
  getConnectFourHint,
  getTicTacToeHint,
  parseConnectFourBoard,
  parseTicTacToeBoard,
  requestRoomRematch,
  submitConnectFourMove,
  submitTicTacToeMove,
} from '../../services/multiplayerService';
import { ArrowLeft, Check, Copy, Lightbulb, RotateCcw, Share2, Users } from 'lucide-react';

interface MultiplayerGameBoardProps {
  room: MultiplayerRoomDoc;
  onLeave: () => void;
}

export const MultiplayerGameBoard: React.FC<MultiplayerGameBoardProps> = ({ room, onLeave }) => {
  const { user, firebaseUser, recordMatchResult, consumeHintToken } = useContext(AuthContext);
  const { playMoveSound, playWinSound, playLoseSound } = useContext(GameAudioContext);

  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hintCell, setHintCell] = useState<number | null>(null);
  const [hintMsg, setHintMsg] = useState<string | null>(null);
  const recordedRoundRef = useRef<number>(0);
  const roundStartRef = useRef<number>(Date.now());

  const myUid = firebaseUser?.uid || user.id;
  const myRole: 'host' | 'guest' = room.hostUid === myUid ? 'host' : 'guest';
  const isMyTurn = room.status === 'playing' && room.currentTurn === myRole;
  const inviteUrl = useMemo(() => buildRoomInviteUrl(room.roomCode), [room.roomCode]);

  const tttBoard = useMemo(
    () => (room.gameId === 'tic-tac-toe' ? parseTicTacToeBoard(room.boardJson) : []),
    [room.gameId, room.boardJson]
  );
  const c4Board = useMemo(
    () => (room.gameId === 'connect-four' ? parseConnectFourBoard(room.boardJson) : []),
    [room.gameId, room.boardJson]
  );

  const winningTttSet = useMemo(() => {
    if (room.gameId !== 'tic-tac-toe' || !room.winningLineJson) return new Set<number>();
    try {
      return new Set<number>(JSON.parse(room.winningLineJson) as number[]);
    } catch {
      return new Set<number>();
    }
  }, [room.gameId, room.winningLineJson]);

  const winningC4Set = useMemo(() => {
    if (room.gameId !== 'connect-four' || !room.winningLineJson) return new Set<string>();
    try {
      const coords = JSON.parse(room.winningLineJson) as [number, number][];
      return new Set<string>(coords.map(([r, c]) => `${r}-${c}`));
    } catch {
      return new Set<string>();
    }
  }, [room.gameId, room.winningLineJson]);

  // Clear hint whenever turn or round changes
  useEffect(() => {
    setHintCell(null);
    setHintMsg(null);
  }, [room.moveCount, room.roundNumber]);

  // Track start time for each round
  useEffect(() => {
    roundStartRef.current = Date.now();
  }, [room.roundNumber]);

  // Record finished match once per round
  useEffect(() => {
    if (room.status !== 'finished' || room.winner === 'none') return;
    if (recordedRoundRef.current === room.roundNumber) return;
    recordedRoundRef.current = room.roundNumber;

    const didWin = room.winner === myRole;
    const didDraw = room.winner === 'draw';
    if (didWin) playWinSound();
    else if (!didDraw) playLoseSound();

    const durationSeconds = Math.max(1, Math.round((Date.now() - roundStartRef.current) / 1000));
    recordMatchResult({
      gameId: room.gameId,
      gameName:
        room.gameId === 'tic-tac-toe' ? 'Tic-Tac-Toe (Friend)' : 'Connect Four (Friend)',
      result: didDraw ? 'draw' : didWin ? 'win' : 'loss',
      turns: room.moveCount || 0,
      durationSeconds,
      moveHistorySummary: [
        `Friend Match Room ${room.roomCode} · Round ${room.roundNumber}`,
        `${room.hostName} vs ${room.guestName || 'Friend'}`,
      ],
    });
  }, [
    room.status,
    room.winner,
    room.roundNumber,
    room.gameId,
    room.moveCount,
    room.roomCode,
    room.hostName,
    room.guestName,
    myRole,
    playWinSound,
    playLoseSound,
    recordMatchResult,
  ]);

  const handleCopy = async (text: string, target: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedTarget(target);
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === target ? null : prev));
    }, 2000);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'BoardBeacon Friend Challenge',
          text: `Join my ${room.gameId === 'tic-tac-toe' ? 'Tic-Tac-Toe' : 'Connect Four'} room! Code: ${room.roomCode}`,
          url: inviteUrl,
        });
        return;
      } catch {}
    }
    await handleCopy(inviteUrl, 'link');
  };

  const handleTttClick = async (idx: number) => {
    if (!isMyTurn || submitting || tttBoard[idx] !== null) return;
    setSubmitting(true);
    playMoveSound();
    try {
      await submitTicTacToeMove(room.roomCode, myUid, idx);
    } finally {
      setSubmitting(false);
    }
  };

  const handleC4Drop = async (col: number) => {
    if (!isMyTurn || submitting || c4Board[0]?.[col] !== null) return;
    setSubmitting(true);
    playMoveSound();
    try {
      await submitConnectFourMove(room.roomCode, myUid, col);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseHint = () => {
    if (!isMyTurn || room.status !== 'playing') return;
    if ((user.hintTokens || 0) <= 0) {
      setHintMsg('No Hint tokens left. Grab a 3-pack in Profile → Settings & Shop.');
      return;
    }
    if (room.gameId === 'tic-tac-toe') {
      const sym = myRole === 'host' ? 'X' : 'O';
      const move = getTicTacToeHint(tttBoard, sym);
      if (move === null) return;
      if (consumeHintToken()) {
        setHintCell(move);
        setHintMsg(`Suggested move highlighted (cell ${move + 1}).`);
      }
    } else {
      const sym = myRole === 'host' ? 'Y' : 'R';
      const col = getConnectFourHint(c4Board, sym);
      if (col === null) return;
      if (consumeHintToken()) {
        setHintCell(col);
        setHintMsg(`Suggested drop: Column ${col + 1}.`);
      }
    }
  };

  const handleRematch = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await requestRoomRematch(room.roomCode, myUid);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveClick = async () => {
    if (room.status === 'waiting' && myRole === 'host') {
      await deleteFriendRoom(room.roomCode);
    }
    onLeave();
  };

  const opponentName = myRole === 'host' ? room.guestName || 'Waiting...' : room.hostName;
  const gameTitle = room.gameId === 'tic-tac-toe' ? 'Tic-Tac-Toe' : 'Connect Four';
  const statusText =
    room.status === 'waiting'
      ? 'Waiting for a friend to join...'
      : room.status === 'finished'
      ? room.winner === 'draw'
        ? "It's a Draw!"
        : room.winner === myRole
        ? 'You Won!'
        : `${opponentName} Won`
      : isMyTurn
      ? 'Your Turn'
      : `${opponentName}'s Turn`;

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-5 pb-12 animate-fade-in">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => void handleLeaveClick()}
          className="px-3.5 py-2 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Leave Room</span>
        </button>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[var(--theme-text-secondary)]">{gameTitle} · Round {room.roundNumber}</span>
          <span aria-hidden="true" className="text-[var(--theme-text-muted)]">·</span>
          <span className="font-mono font-bold tracking-widest text-[var(--theme-accent-primary)]">
            {room.roomCode}
          </span>
        </div>
      </div>

      {/* Room Card */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card)',
          borderColor: 'var(--theme-border-hairline)',
        }}
        className="rounded-3xl border p-5 sm:p-6 shadow-xl flex flex-col gap-5"
      >
        {/* Players & Score Header */}
        <div className="grid grid-cols-3 items-center gap-2 pb-4 border-b border-[var(--theme-border-hairline)]">
          <div
            className={`flex items-center gap-2.5 min-w-0 ${
              room.status === 'playing' && room.currentTurn === 'host'
                ? 'text-[var(--theme-accent-primary)]'
                : 'text-[var(--theme-text-primary)]'
            }`}
          >
            <span className="text-2xl shrink-0">{room.hostAvatar || '🎲'}</span>
            <div className="min-w-0">
              <span className="text-xs font-bold block truncate">
                {room.hostName}{myRole === 'host' ? ' (You)' : ''}
              </span>
              <span className="text-[11px] font-mono text-[var(--theme-text-secondary)]">
                {room.gameId === 'tic-tac-toe' ? 'X' : 'Disc 1'} · {room.hostWins}W
              </span>
            </div>
          </div>

          <div className="text-center">
            <span className="text-xs font-bold text-[var(--theme-text-primary)] block">
              {statusText}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--theme-text-secondary)]">
              {room.draws} Draw{room.draws === 1 ? '' : 's'}
            </span>
          </div>

          <div
            className={`flex items-center justify-end gap-2.5 min-w-0 text-right ${
              room.status === 'playing' && room.currentTurn === 'guest'
                ? 'text-[var(--theme-accent-primary)]'
                : 'text-[var(--theme-text-primary)]'
            }`}
          >
            <div className="min-w-0">
              <span className="text-xs font-bold block truncate">
                {room.guestName || 'Open Seat'}{myRole === 'guest' ? ' (You)' : ''}
              </span>
              <span className="text-[11px] font-mono text-[var(--theme-text-secondary)]">
                {room.gameId === 'tic-tac-toe' ? 'O' : 'Disc 2'} · {room.guestWins}W
              </span>
            </div>
            <span className="text-2xl shrink-0">{room.guestAvatar || '⏳'}</span>
          </div>
        </div>

        {/* Waiting Invite Panel */}
        {room.status === 'waiting' && (
          <div className="py-6 flex flex-col items-center gap-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[var(--theme-accent-primary)]/15 text-[var(--theme-accent-primary)] flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--theme-text-primary)]">
                Share this room with a friend
              </h2>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                As soon as they enter the code or open your invite link, the match begins live.
              </p>
            </div>
            <div className="text-3xl font-black font-mono tracking-[0.25em] text-[var(--theme-accent-primary)] py-2 px-5 rounded-2xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)]">
              {room.roomCode}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(room.roomCode, 'code')}
                className="px-4 py-2 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/60 text-xs font-semibold text-[var(--theme-text-primary)] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedTarget === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedTarget === 'code' ? 'Code Copied' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy(inviteUrl, 'link')}
                className="px-4 py-2 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/60 text-xs font-semibold text-[var(--theme-text-primary)] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedTarget === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedTarget === 'link' ? 'Link Copied' : 'Copy Invite Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                style={{
                  backgroundColor: 'var(--theme-accent-primary)',
                  color: '#020617',
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        )}

        {/* Active Board */}
        {room.status !== 'waiting' && room.gameId === 'tic-tac-toe' && (
          <div className="flex flex-col items-center gap-4">
            <div
              style={{
                backgroundColor: 'var(--theme-board-casing)',
                borderColor: 'var(--theme-board-border)',
              }}
              className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl border w-full max-w-[320px] aspect-square"
            >
              {tttBoard.map((cell, idx) => {
                const isWin = winningTttSet.has(idx);
                const isHint = hintCell === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!isMyTurn || submitting || cell !== null}
                    onClick={() => void handleTttClick(idx)}
                    style={{
                      backgroundColor: isWin
                        ? 'var(--theme-highlight-win)'
                        : isHint
                        ? 'var(--theme-highlight-move)'
                        : 'var(--theme-cell-dark)',
                      borderColor: isHint ? 'var(--theme-accent-primary)' : 'var(--theme-border-hairline)',
                    }}
                    className={`rounded-xl border text-4xl font-black flex items-center justify-center transition-transform active:scale-95 ${
                      !cell && isMyTurn ? 'cursor-pointer hover:brightness-110' : 'cursor-default'
                    }`}
                  >
                    {cell === 'X' && (
                      <span style={{ color: 'var(--theme-piece-player)' }}>X</span>
                    )}
                    {cell === 'O' && (
                      <span style={{ color: 'var(--theme-piece-opponent)' }}>O</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {room.status !== 'waiting' && room.gameId === 'connect-four' && (
          <div className="flex flex-col items-center gap-2 w-full">
            {/* Column drop headers */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 w-full max-w-[460px] px-2.5">
              {Array.from({ length: C4_COLS }).map((_, col) => {
                const canDrop = isMyTurn && !submitting && c4Board[0]?.[col] === null;
                const isHint = hintCell === col;
                return (
                  <button
                    key={col}
                    type="button"
                    disabled={!canDrop}
                    onClick={() => void handleC4Drop(col)}
                    className={`h-7 rounded-lg text-[11px] font-mono font-bold transition-colors ${
                      isHint
                        ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                        : canDrop
                        ? 'hover:bg-[var(--theme-accent-primary)]/20 text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] cursor-pointer'
                        : 'opacity-30 cursor-default'
                    }`}
                  >
                    {isHint ? '▼' : col + 1}
                  </button>
                );
              })}
            </div>
            <div
              style={{
                backgroundColor: 'var(--theme-board-casing)',
                borderColor: 'var(--theme-board-border)',
              }}
              className="grid grid-cols-7 gap-1.5 sm:gap-2 p-2.5 sm:p-3 rounded-2xl border w-full max-w-[460px]"
            >
              {c4Board.map((row, rIdx) =>
                row.map((cell, cIdx) => {
                  const isWin = winningC4Set.has(`${rIdx}-${cIdx}`);
                  const canDrop = isMyTurn && !submitting && c4Board[0]?.[cIdx] === null;
                  return (
                    <button
                      key={`${rIdx}-${cIdx}`}
                      type="button"
                      disabled={!canDrop}
                      onClick={() => void handleC4Drop(cIdx)}
                      style={{
                        backgroundColor: cell
                          ? cell === 'Y'
                            ? 'var(--theme-piece-player)'
                            : 'var(--theme-piece-opponent)'
                          : 'var(--theme-grid-bg)',
                        borderColor: isWin
                          ? '#facc15'
                          : cell === 'Y'
                          ? 'var(--theme-piece-player-border)'
                          : cell === 'R'
                          ? 'var(--theme-piece-opponent-border)'
                          : 'var(--theme-border-hairline)',
                      }}
                      className={`aspect-square rounded-full border-2 transition-transform ${
                        isWin ? 'scale-105 ring-2 ring-yellow-300' : ''
                      } ${canDrop ? 'cursor-pointer' : 'cursor-default'}`}
                      aria-label={`Row ${rIdx + 1}, Column ${cIdx + 1}`}
                    />
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Controls Footer (Hint & Rematch) */}
        {room.status !== 'waiting' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2">
              {room.status === 'playing' && (
                <button
                  type="button"
                  disabled={!isMyTurn}
                  onClick={handleUseHint}
                  className="px-3.5 py-2 rounded-xl border border-[var(--theme-border-hairline)] text-xs font-semibold text-[var(--theme-text-primary)] hover:border-[var(--theme-accent-primary)]/60 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  <span>Hint ({user.hintTokens || 0})</span>
                </button>
              )}
              {hintMsg && (
                <span className="text-xs text-[var(--theme-text-secondary)]">{hintMsg}</span>
              )}
            </div>

            {room.status === 'finished' && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRematch()}
                style={{
                  backgroundColor: 'var(--theme-accent-primary)',
                  color: '#020617',
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rematch</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MultiplayerGameBoard;
