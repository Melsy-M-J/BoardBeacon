import React, { useState, useEffect, useContext, useMemo, useRef } from 'react';
import { Chess } from 'chess.js';
import { DailyChallenge, Badge as BadgeType } from '../../types/challenges';
import { useMoveRecorder } from '../../hooks/useMoveRecorder';
import BaseGameContainer from '../base/BaseGameContainer';
import { GameAudioContext } from '../../contexts/AudioContext';
import { AuthContext } from '../../contexts/AuthContext';
import {
  Trophy,
  Flame,
  HelpCircle,
  RotateCcw,
  CheckCircle2,
  ArrowLeft,
  Crown,
  Coins,
  XCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import Badge from '../Badge';
import { CHALLENGE_COMPLETION_COINS } from '../../services/challengeService';

interface DailyChallengeViewProps {
  challenge: DailyChallenge;
  onBack: () => void;
}

const PIECE_SYMBOLS: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

export const DailyChallengeView: React.FC<DailyChallengeViewProps> = ({ challenge, onBack }) => {
  const { playMoveSound, playWinSound, playLoseSound, soundEnabled, toggleSound } =
    useContext(GameAudioContext);
  const { user, completeDailyChallenge, recordMatchResult } = useContext(AuthContext);

  const [showHint, setShowHint] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [failedTttCell, setFailedTttCell] = useState<number | null>(null);
  const [earnedBadges, setEarnedBadges] = useState<BadgeType[]>([]);
  const [earnedPoints, setEarnedPoints] = useState<number>(0);
  const [earnedCoins, setEarnedCoins] = useState<number>(0);
  const [newStreak, setNewStreak] = useState<number>(user.dailyStreak ?? 0);

  // Chess puzzle state
  const [chessInstance, setChessInstance] = useState(() => {
    if (challenge.puzzleType === 'chess_mate' && challenge.puzzleData?.fen) {
      try {
        return new Chess(challenge.puzzleData.fen);
      } catch {}
    }
    return new Chess();
  });
  const [selectedChessSquare, setSelectedChessSquare] = useState<string | null>(null);
  const [legalChessMoves, setLegalChessMoves] = useState<string[]>([]);

  // Tic-Tac-Toe puzzle state
  const [tttBoard, setTttBoard] = useState<(string | null)[]>(() => {
    if (challenge.puzzleType === 'ttt_fork' && challenge.puzzleData?.initialBoard) {
      return [...challenge.puzzleData.initialBoard];
    }
    return Array(9).fill(null);
  });

  // Connect Four puzzle state
  const [c4Board, setC4Board] = useState<(string | null)[][]>(() => {
    if (challenge.puzzleType === 'c4_drop' && challenge.puzzleData?.board) {
      return challenge.puzzleData.board.map((row: any[]) => [...row]);
    }
    return Array.from({ length: 6 }, () => Array(7).fill(null));
  });

  // Checkers puzzle state
  const [checkersBoard, setCheckersBoard] = useState<('r' | 'b' | 'rk' | null)[][]>(() => {
    if (challenge.puzzleType === 'checkers_jump' && challenge.puzzleData?.initialBoard) {
      return challenge.puzzleData.initialBoard.map((row: any[]) => [...row]);
    }
    return Array.from({ length: 8 }, () => Array(8).fill(null));
  });
  const [selectedChecker, setSelectedChecker] = useState<[number, number] | null>(null);
  const [checkerChainPos, setCheckerChainPos] = useState<[number, number] | null>(null);
  const [checkerCaptures, setCheckerCaptures] = useState<number>(0);

  // Sudoku puzzle state
  const [sudokuGrid, setSudokuGrid] = useState<(number | null)[][]>(() => {
    if (challenge.puzzleType === 'sudoku_fill' && challenge.puzzleData?.initialGrid) {
      return challenge.puzzleData.initialGrid.map((row: (number | null)[]) => [...row]);
    }
    return Array.from({ length: 9 }, () => Array(9).fill(null));
  });
  const [selectedSudokuCell, setSelectedSudokuCell] = useState<[number, number] | null>(() => {
    if (challenge.puzzleType === 'sudoku_fill' && challenge.puzzleData?.targetCells?.length) {
      return [...challenge.puzzleData.targetCells[0]] as [number, number];
    }
    return null;
  });
  const [sudokuErrorCells, setSudokuErrorCells] = useState<Record<string, boolean>>({});

  // Memory Blitz puzzle state
  const memoryCards: Array<{ id: number; symbol: string }> = useMemo(
    () => (challenge.puzzleType === 'memory_blitz' ? challenge.puzzleData?.cards || [] : []),
    [challenge.puzzleType, challenge.puzzleData?.cards]
  );
  const memoryMaxMoves: number = challenge.puzzleData?.maxMoves || 14;
  const memoryPairCount: number = challenge.puzzleData?.pairCount || Math.floor(memoryCards.length / 2);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedIndices, setMatchedIndices] = useState<number[]>([]);
  const [memoryMovesUsed, setMemoryMovesUsed] = useState<number>(0);
  const [memoryLocked, setMemoryLocked] = useState<boolean>(false);
  const memoryTimeoutRef = useRef<number | null>(null);

  const dynamicMissingDigits: number[] = useMemo(() => {
    if (challenge.puzzleType !== 'sudoku_fill') return [];
    if (Array.isArray(challenge.puzzleData?.missingDigits) && challenge.puzzleData.missingDigits.length > 0) {
      return [...challenge.puzzleData.missingDigits].sort((a, b) => a - b);
    }
    const targetCells: [number, number][] = challenge.puzzleData?.targetCells || [];
    const sol: number[][] | undefined = challenge.puzzleData?.solutionGrid;
    if (!sol) return [];
    return Array.from(new Set(targetCells.map(([r, c]) => sol[r]?.[c]).filter((v): v is number => typeof v === 'number'))).sort(
      (a, b) => a - b
    );
  }, [challenge.puzzleType, challenge.puzzleData?.missingDigits, challenge.puzzleData?.targetCells, challenge.puzzleData?.solutionGrid]);

  const checkerRequiredCaptures: number = challenge.puzzleData?.requiredCaptures ?? 2;
  const checkerMustCrown: boolean = challenge.puzzleData?.mustCrown ?? true;
  const checkerStartCoord: [number, number] = challenge.puzzleData?.targetFrom ?? [4, 1];

  // Synchronize board and puzzle state whenever challenge or puzzleData changes
  useEffect(() => {
    setIsSuccess(false);
    setIsFailed(false);
    setFailureReason(null);
    setFailedTttCell(null);
    setFeedbackMsg(null);
    setSelectedChessSquare(null);
    setLegalChessMoves([]);

    if (challenge.puzzleType === 'chess_mate' && challenge.puzzleData?.fen) {
      try {
        setChessInstance(new Chess(challenge.puzzleData.fen));
      } catch {
        setChessInstance(new Chess());
      }
    } else {
      setChessInstance(new Chess());
    }

    if (challenge.puzzleType === 'ttt_fork' && challenge.puzzleData?.initialBoard) {
      setTttBoard([...challenge.puzzleData.initialBoard]);
    } else {
      setTttBoard(Array(9).fill(null));
    }

    if (challenge.puzzleType === 'c4_drop' && challenge.puzzleData?.board) {
      setC4Board(challenge.puzzleData.board.map((row: any[]) => [...row]));
    } else {
      setC4Board(Array.from({ length: 6 }, () => Array(7).fill(null)));
    }

    if (challenge.puzzleType === 'checkers_jump' && challenge.puzzleData?.initialBoard) {
      setCheckersBoard(challenge.puzzleData.initialBoard.map((row: any[]) => [...row]));
    } else {
      setCheckersBoard(Array.from({ length: 8 }, () => Array(8).fill(null)));
    }
    setSelectedChecker(null);
    setCheckerChainPos(null);
    setCheckerCaptures(0);

    if (challenge.puzzleType === 'sudoku_fill' && challenge.puzzleData?.initialGrid) {
      setSudokuGrid(challenge.puzzleData.initialGrid.map((row: (number | null)[]) => [...row]));
      setSelectedSudokuCell(
        challenge.puzzleData?.targetCells?.[0]
          ? ([...challenge.puzzleData.targetCells[0]] as [number, number])
          : null
      );
    } else {
      setSudokuGrid(Array.from({ length: 9 }, () => Array(9).fill(null)));
      setSelectedSudokuCell(null);
    }
    setSudokuErrorCells({});

    if (memoryTimeoutRef.current !== null) {
      window.clearTimeout(memoryTimeoutRef.current);
      memoryTimeoutRef.current = null;
    }
    setFlippedIndices([]);
    setMatchedIndices([]);
    setMemoryMovesUsed(0);
    setMemoryLocked(false);

    return () => {
      if (memoryTimeoutRef.current !== null) {
        window.clearTimeout(memoryTimeoutRef.current);
        memoryTimeoutRef.current = null;
      }
    };
  }, [challenge.id, challenge.puzzleData?.fen]);

  // Move recorder base hook
  const recorder = useMoveRecorder<any>({
    gameId: challenge.gameId,
    gameName: `Daily: ${challenge.title}`,
    initialBoard: challenge.puzzleData,
    onGameEnd: (result, moves) => {
      if (result.winner === 'player1') {
        playWinSound();
        recordMatchResult({
          gameId: challenge.gameId,
          gameName: `Daily: ${challenge.title}`.slice(0, 64),
          result: 'win',
          turns: moves.length,
          durationSeconds: result.durationSeconds,
          moveHistorySummary: moves.map((m) => `${m.playerName}: ${m.notation}`),
        });
      } else if (result.winner === 'ai' || result.winner === 'player2') {
        recordMatchResult({
          gameId: challenge.gameId,
          gameName: `Daily: ${challenge.title}`.slice(0, 64),
          result: 'loss',
          turns: moves.length,
          durationSeconds: result.durationSeconds,
          moveHistorySummary: moves.map((m) => `${m.playerName}: ${m.notation}`),
        });
      }
    },
  });

  const handleChallengeSuccess = (moveNotation: string, moveDesc: string) => {
    if (isSuccess || recorder.isGameOver) return;
    setIsSuccess(true);
    playWinSound();
    try {
      confetti({
        particleCount: 100,
        spread: 80,
        origin: { y: 0.55 },
      });
    } catch {}

    const result = completeDailyChallenge(challenge, { skipSave: true });
    setEarnedPoints(result.pointsAwarded);
    setEarnedCoins(result.coinsAwarded);
    setEarnedBadges(result.newBadges);
    setNewStreak(result.newStreak);

    recorder.recordMove({
      player: 'player1',
      playerName: 'You (Challenger)',
      playerType: 'human',
      notation: moveNotation,
      action: 'Challenge Solved',
      description: moveDesc,
      boardSnapshot: { solved: true },
    });

    recorder.finishGame({
      winner: 'player1',
      winnerName: 'You',
      reason: `Daily Challenge Solved! (${challenge.title})`,
    });
  };

  const handleChallengeFailure = (moveNotation: string, moveDesc: string, reason: string) => {
    if (isSuccess || isFailed || recorder.isGameOver) return;
    setIsFailed(true);
    setFailureReason(reason);
    setFeedbackMsg(reason);
    playLoseSound();

    recorder.recordMove({
      player: 'player1',
      playerName: 'You (Challenger)',
      playerType: 'human',
      notation: moveNotation,
      action: 'Wrong Move',
      description: moveDesc,
      boardSnapshot: { failed: true },
    });

    recorder.finishGame({
      winner: 'ai',
      winnerName: 'Puzzle',
      reason,
    });
  };

  // 1. Chess Mate Move Handler
  const handleChessSquareClick = (squareKey: string) => {
    if (recorder.isReviewMode || isSuccess) return;

    const piece = chessInstance.get(squareKey as any);
    if (piece && piece.color === 'w') {
      setSelectedChessSquare(squareKey);
      const moves = chessInstance.moves({ square: squareKey as any, verbose: true });
      setLegalChessMoves(moves.map((m) => m.to));
      return;
    }

    if (selectedChessSquare && legalChessMoves.includes(squareKey)) {
      const copy = new Chess(chessInstance.fen());
      const moveResult = copy.move({
        from: selectedChessSquare,
        to: squareKey,
        promotion: 'q',
      });

      if (moveResult) {
        setChessInstance(copy);
        setSelectedChessSquare(null);
        setLegalChessMoves([]);
        playMoveSound('place');

        // Check if move is checkmate or matches required winning move
        const isMate = copy.isCheckmate();
        const matchesTarget =
          challenge.puzzleData?.winningMoves?.includes(moveResult.san) ||
          (challenge.puzzleData?.from === selectedChessSquare && challenge.puzzleData?.to === squareKey);

        if (isMate || matchesTarget) {
          handleChallengeSuccess(moveResult.san, `Delivered Checkmate with ${moveResult.san}!`);
        } else {
          if (copy.inCheck()) {
            setFeedbackMsg(
              `${moveResult.san} delivers check, but the king can still escape! Follow the hint to find the move delivering checkmate in 1.`
            );
          } else {
            setFeedbackMsg(
              `${moveResult.san} does not deliver checkmate. Follow the hint to find the decisive winning move!`
            );
          }
          playLoseSound();
        }
      }
    } else {
      setSelectedChessSquare(null);
      setLegalChessMoves([]);
    }
  };

  // 2. Tic-Tac-Toe Fork Move Handler
  const handleTttCellClick = (idx: number) => {
    if (recorder.isReviewMode || isSuccess || isFailed || tttBoard[idx] !== null) return;

    const newBoard = [...tttBoard];
    newBoard[idx] = 'X';
    setTttBoard(newBoard);
    playMoveSound('place');

    const winningIndices: number[] = challenge.puzzleData?.winningIndices || [2, 6];
    const isWinInOne = challenge.puzzleData?.mode === 'win_in_1';
    const row = Math.floor(idx / 3) + 1;
    const col = (idx % 3) + 1;
    if (winningIndices.includes(idx)) {
      handleChallengeSuccess(
        `R${row}C${col} [${isWinInOne ? 'Win' : 'Fork'}]`,
        isWinInOne
          ? `Placed X at R${row}C${col} to complete 3-in-a-row immediately!`
          : `Placed X at R${row}C${col} creating two simultaneous winning lines!`
      );
    } else {
      const reason = isWinInOne
        ? `R${row}C${col} does not complete 3-in-a-row.`
        : `R${row}C${col} does not create two simultaneous winning threats.`;
      setFailedTttCell(idx);
      handleChallengeFailure(
        `R${row}C${col} [Wrong]`,
        `Placed X at R${row}C${col}, missing the required winning move.`,
        reason
      );
    }
  };

  // 3. Connect Four Drop Handler
  const checkConnectFourWin = (board: (string | null)[][], row: number, col: number, player: string): boolean => {
    const directions = [
      [0, 1],   // horizontal
      [1, 0],   // vertical
      [1, 1],   // diagonal down-right
      [1, -1],  // diagonal down-left
    ];
    for (const [dr, dc] of directions) {
      let count = 1;
      for (let step = 1; step < 4; step++) {
        const r = row + dr * step;
        const c = col + dc * step;
        if (r >= 0 && r < 6 && c >= 0 && c < 7 && board[r][c] === player) {
          count++;
        } else {
          break;
        }
      }
      for (let step = 1; step < 4; step++) {
        const r = row - dr * step;
        const c = col - dc * step;
        if (r >= 0 && r < 6 && c >= 0 && c < 7 && board[r][c] === player) {
          count++;
        } else {
          break;
        }
      }
      if (count >= 4) return true;
    }
    return false;
  };

  const handleC4ColClick = (col: number) => {
    if (recorder.isReviewMode || isSuccess || isFailed) return;

    const winCols: number[] = challenge.puzzleData?.winningCols ||
      (challenge.puzzleData?.winningCol !== undefined ? [challenge.puzzleData.winningCol] : [2, 6]);

    // Find lowest empty
    let targetRow = -1;
    for (let r = 5; r >= 0; r--) {
      if (c4Board[r][col] === null) {
        targetRow = r;
        break;
      }
    }
    if (targetRow === -1) return;

    const newBoard = c4Board.map((row) => [...row]);
    newBoard[targetRow][col] = 'Y';
    playMoveSound('place');

    const connectsFour = checkConnectFourWin(newBoard, targetRow, col, 'Y');
    const isWin = connectsFour || winCols.includes(col);

    if (isWin) {
      setC4Board(newBoard);
      handleChallengeSuccess(`Drop Col ${col + 1}`, `Dropped Yellow disc into Column ${col + 1} to align 4-in-a-row!`);
    } else {
      // Reset the board immediately so stray discs cannot accumulate into an unintended 4-in-a-row
      if (challenge.puzzleData?.board) {
        setC4Board(challenge.puzzleData.board.map((row: (string | null)[]) => [...row]));
      }
      const reason = `Column ${col + 1} does not create a 4-in-a-row connection. The board has been reset.`;
      handleChallengeFailure(
        `Drop Col ${col + 1} [Wrong]`,
        `Dropped disc in Column ${col + 1}, missing the winning 4-in-a-row.`,
        reason
      );
    }
  };

  // 4. Checkers Double-Jump Helpers & Handler
  const getCheckersTargetsForPiece = (
    board: ('r' | 'b' | 'rk' | null)[][],
    r: number,
    c: number,
    onlyJumps: boolean
  ): Array<{ tr: number; tc: number; mr?: number; mc?: number; isJump: boolean }> => {
    const targets: Array<{ tr: number; tc: number; mr?: number; mc?: number; isJump: boolean }> = [];
    for (const dc of [-1, 1]) {
      const jr = r - 2;
      const jc = c + dc * 2;
      const mr = r - 1;
      const mc = c + dc;
      if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && board[mr][mc] === 'b' && board[jr][jc] === null) {
        targets.push({ tr: jr, tc: jc, mr, mc, isJump: true });
      }
      if (!onlyJumps) {
        const sr = r - 1;
        const sc = c + dc;
        if (sr >= 0 && sr < 8 && sc >= 0 && sc < 8 && board[sr][sc] === null) {
          targets.push({ tr: sr, tc: sc, isJump: false });
        }
      }
    }
    return targets;
  };

  const activeCheckerTargets = useMemo(() => {
    if (challenge.puzzleType !== 'checkers_jump' || !selectedChecker || isSuccess) return [];
    return getCheckersTargetsForPiece(
      checkersBoard,
      selectedChecker[0],
      selectedChecker[1],
      Boolean(checkerChainPos)
    );
  }, [challenge.puzzleType, checkersBoard, selectedChecker, checkerChainPos, isSuccess]);

  const handleCheckersSquareClick = (r: number, c: number) => {
    if (recorder.isReviewMode || isSuccess) return;

    const cell = checkersBoard[r][c];

    // If selecting one of player's red pieces (when not locked in mid-jump)
    if (!checkerChainPos && (cell === 'r' || cell === 'rk')) {
      setSelectedChecker([r, c]);
      setFeedbackMsg(null);
      return;
    }

    if (!selectedChecker) return;

    const chosenTarget = activeCheckerTargets.find((t) => t.tr === r && t.tc === c);
    if (!chosenTarget) {
      if (!checkerChainPos) setSelectedChecker(null);
      return;
    }

    const [sr, sc] = selectedChecker;
    const nextBoard = checkersBoard.map((row) => [...row]);
    nextBoard[sr][sc] = null;

    if (chosenTarget.isJump && chosenTarget.mr !== undefined && chosenTarget.mc !== undefined) {
      nextBoard[chosenTarget.mr][chosenTarget.mc] = null;
      const nextCaptures = checkerCaptures + 1;
      const reachedCrown = r === 0;
      nextBoard[r][c] = reachedCrown ? 'rk' : 'r';
      setCheckersBoard(nextBoard);
      setCheckerCaptures(nextCaptures);
      playMoveSound('capture');

      const followUpJumps = getCheckersTargetsForPiece(nextBoard, r, c, true);
      if (nextCaptures >= checkerRequiredCaptures && (!checkerMustCrown || reachedCrown)) {
        setSelectedChecker(null);
        setCheckerChainPos(null);
        handleChallengeSuccess(
          `(${sr},${sc})→(${r},${c})${reachedCrown ? ' 👑' : ''}`,
          `Executed a ${checkerRequiredCaptures}-jump diagonal chain capturing ${nextCaptures} enemy checkers${reachedCrown ? ' and crowning a King' : ''}!`
        );
        return;
      }

      if (followUpJumps.length > 0) {
        setSelectedChecker([r, c]);
        setCheckerChainPos([r, c]);
        setFeedbackMsg(null);
      } else {
        setSelectedChecker(null);
        setCheckerChainPos(null);
        setFeedbackMsg(
          `That jump stopped short of ${checkerRequiredCaptures} captures${checkerMustCrown ? ' & crown' : ''}. Click Retry and start from (${checkerStartCoord[0]}, ${checkerStartCoord[1]})!`
        );
        playLoseSound();
      }
    } else {
      // Single non-jump step
      nextBoard[r][c] = r === 0 ? 'rk' : 'r';
      setCheckersBoard(nextBoard);
      setSelectedChecker(null);
      playMoveSound('place');
      setFeedbackMsg(
        `A single step does not capture ${checkerRequiredCaptures} enemy pieces! Click Retry and start your jump chain from (${checkerStartCoord[0]}, ${checkerStartCoord[1]}).`
      );
      playLoseSound();
    }
  };

  // 5. Sudoku Keystone Handler
  const isInitialSudokuCell = (r: number, c: number): boolean => {
    const init = challenge.puzzleData?.initialGrid;
    if (!init) return true;
    return init[r]?.[c] !== null;
  };

  const handlePlaceSudokuDigit = (digit: number | null) => {
    if (recorder.isReviewMode || isSuccess || !selectedSudokuCell) return;
    const [r, c] = selectedSudokuCell;
    if (isInitialSudokuCell(r, c)) return;

    const nextGrid = sudokuGrid.map((row) => [...row]);
    nextGrid[r][c] = digit;
    setSudokuGrid(nextGrid);

    if (digit === null) {
      const nextErrs = { ...sudokuErrorCells };
      delete nextErrs[`${r}-${c}`];
      setSudokuErrorCells(nextErrs);
      setFeedbackMsg(null);
      return;
    }

    // Check row, col, and 3x3 box conflicts
    let conflictMsg: string | null = null;
    for (let cc = 0; cc < 9; cc++) {
      if (cc !== c && nextGrid[r][cc] === digit) {
        conflictMsg = `${digit} already exists in Row ${r + 1}! Check each row carefully.`;
        break;
      }
    }
    if (!conflictMsg) {
      for (let rr = 0; rr < 9; rr++) {
        if (rr !== r && nextGrid[rr][c] === digit) {
          conflictMsg = `${digit} already exists in Column ${c + 1}!`;
          break;
        }
      }
    }
    if (!conflictMsg) {
      const br = Math.floor(r / 3) * 3;
      const bc = Math.floor(c / 3) * 3;
      for (let rr = br; rr < br + 3; rr++) {
        for (let cc = bc; cc < bc + 3; cc++) {
          if ((rr !== r || cc !== c) && nextGrid[rr][cc] === digit) {
            conflictMsg = `${digit} is already in that 3×3 block!`;
            break;
          }
        }
        if (conflictMsg) break;
      }
    }

    if (conflictMsg) {
      setSudokuErrorCells((prev) => ({ ...prev, [`${r}-${c}`]: true }));
      setFeedbackMsg(conflictMsg);
      playLoseSound();
      return;
    }

    const nextErrs = { ...sudokuErrorCells };
    delete nextErrs[`${r}-${c}`];
    setSudokuErrorCells(nextErrs);
    setFeedbackMsg(null);
    playMoveSound('place');

    // Advance selection to next empty cell if any
    const targetCells: [number, number][] = challenge.puzzleData?.targetCells || [];
    const nextEmpty = targetCells.find(([tr, tc]) => nextGrid[tr][tc] === null);
    if (nextEmpty) {
      setSelectedSudokuCell([...nextEmpty] as [number, number]);
      return;
    }

    // Check if entire grid has no nulls and no errors
    const allFilled = nextGrid.every((row) => row.every((val) => val !== null));
    const hasAnyErr = Object.keys(nextErrs).length > 0;
    if (allFilled && !hasAnyErr) {
      const regionName = challenge.puzzleData?.regionLabel || 'Sudoku Grid';
      handleChallengeSuccess(
        `${regionName} Solved`,
        `Placed ${dynamicMissingDigits.join(', ')} accurately with zero row, column, or block duplicates!`
      );
    }
  };

  // 6. Memory Blitz Card Flip Handler
  const handleMemoryCardClick = (idx: number) => {
    if (
      recorder.isReviewMode ||
      isSuccess ||
      memoryLocked ||
      flippedIndices.includes(idx) ||
      matchedIndices.includes(idx)
    ) {
      return;
    }

    if (memoryMovesUsed >= memoryMaxMoves) {
      setFeedbackMsg(`Out of flips! You used all ${memoryMaxMoves} moves. Click Retry to try again.`);
      return;
    }

    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);
    playMoveSound('place');

    if (nextFlipped.length < 2) return;

    const [a, b] = nextFlipped;
    const nextMoves = memoryMovesUsed + 1;
    setMemoryMovesUsed(nextMoves);

    if (memoryCards[a]?.symbol === memoryCards[b]?.symbol) {
      const nextMatched = [...matchedIndices, a, b];
      setMatchedIndices(nextMatched);
      setFlippedIndices([]);
      setFeedbackMsg(null);
      playMoveSound('capture');

      if (nextMatched.length === memoryCards.length) {
        handleChallengeSuccess(
          `${memoryPairCount}/${memoryPairCount} Pairs in ${nextMoves} flips`,
          `Cleared all ${memoryPairCount} ${challenge.puzzleData?.themeName || ''} pairs within the ${memoryMaxMoves}-flip budget!`
        );
      } else if (nextMoves >= memoryMaxMoves) {
        setFeedbackMsg(`Out of flips (${nextMoves}/${memoryMaxMoves})! Click Retry to beat the deck.`);
        playLoseSound();
      }
      return;
    }

    setMemoryLocked(true);
    memoryTimeoutRef.current = window.setTimeout(() => {
      setFlippedIndices([]);
      setMemoryLocked(false);
      memoryTimeoutRef.current = null;
      if (nextMoves >= memoryMaxMoves) {
        setFeedbackMsg(`Out of flips (${nextMoves}/${memoryMaxMoves})! Click Retry to beat the deck.`);
        playLoseSound();
      }
    }, 650);
  };

  useEffect(() => {
    if (challenge.puzzleType !== 'sudoku_fill' || isSuccess || recorder.isReviewMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') {
        handlePlaceSudokuDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        handlePlaceSudokuDigit(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleResetPuzzle = () => {
    setIsSuccess(false);
    setIsFailed(false);
    setFailureReason(null);
    setFailedTttCell(null);
    setFeedbackMsg(null);
    if (challenge.puzzleType === 'chess_mate' && challenge.puzzleData?.fen) {
      setChessInstance(new Chess(challenge.puzzleData.fen));
      setSelectedChessSquare(null);
      setLegalChessMoves([]);
    } else if (challenge.puzzleType === 'ttt_fork' && challenge.puzzleData?.initialBoard) {
      setTttBoard([...challenge.puzzleData.initialBoard]);
    } else if (challenge.puzzleType === 'c4_drop' && challenge.puzzleData?.board) {
      setC4Board(challenge.puzzleData.board.map((r: any[]) => [...r]));
    } else if (challenge.puzzleType === 'checkers_jump' && challenge.puzzleData?.initialBoard) {
      setCheckersBoard(challenge.puzzleData.initialBoard.map((r: any[]) => [...r]));
      setSelectedChecker(null);
      setCheckerChainPos(null);
      setCheckerCaptures(0);
    } else if (challenge.puzzleType === 'sudoku_fill' && challenge.puzzleData?.initialGrid) {
      setSudokuGrid(challenge.puzzleData.initialGrid.map((r: (number | null)[]) => [...r]));
      setSelectedSudokuCell(
        challenge.puzzleData?.targetCells?.[0]
          ? ([...challenge.puzzleData.targetCells[0]] as [number, number])
          : null
      );
      setSudokuErrorCells({});
    } else if (challenge.puzzleType === 'memory_blitz') {
      if (memoryTimeoutRef.current !== null) {
        window.clearTimeout(memoryTimeoutRef.current);
        memoryTimeoutRef.current = null;
      }
      setFlippedIndices([]);
      setMatchedIndices([]);
      setMemoryMovesUsed(0);
      setMemoryLocked(false);
    }
    recorder.resetGame(challenge.puzzleData);
  };

  const isAlreadyCompleted = user.completedChallengeIds.includes(challenge.id);

  return (
    <div className="w-full flex flex-col items-center gap-6 animate-fade-in pb-12">
      {/* Top Banner with Challenge Info */}
      <div className="w-full bg-[var(--theme-surface-card)] backdrop-blur-md border border-[var(--theme-border-hairline)] rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl bg-[var(--theme-bg-canvas)]/80 text-[var(--theme-text-primary)] hover:border-[var(--theme-accent-primary)] border border-[var(--theme-border-hairline)] transition-colors flex items-center gap-1.5 text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Hub</span>
          </button>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Daily Mission · {challenge.dayOfWeek}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                  challenge.difficulty === 'Hard'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    : challenge.difficulty === 'Medium'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}
              >
                {challenge.difficulty}
              </span>
              {isAlreadyCompleted && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Completed
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--theme-text-primary)] mt-1">
              {challenge.title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--theme-accent-primary)] font-medium mt-0.5">
              🎯 {challenge.objective}
            </p>
          </div>
        </div>

        {/* Rewards pill */}
        <div className="flex items-center gap-3 bg-[var(--theme-bg-canvas)]/80 p-3 rounded-2xl border border-[var(--theme-border-hairline)]">
          <div className="text-center">
            <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] block">Reward</span>
            <span className="text-sm font-extrabold text-amber-400 font-mono">
              +{challenge.points} XP
            </span>
          </div>

          <div className="border-l border-[var(--theme-border-hairline)] pl-3 text-center">
            <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] block">Coins</span>
            <span className="text-sm font-extrabold text-yellow-400 font-mono flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" />
              +{CHALLENGE_COMPLETION_COINS}
            </span>
          </div>

          {challenge.badgeReward && (
            <div className="border-l border-[var(--theme-border-hairline)] pl-3 flex items-center gap-2">
              <span className="text-2xl">{challenge.badgeReward.icon}</span>
              <div className="hidden sm:block text-left">
                <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] block">Badge</span>
                <span className="text-xs font-bold text-[var(--theme-text-primary)]">
                  {challenge.badgeReward.name}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Objective & Feedback Banner */}
      <div className="w-full max-w-xl flex flex-col gap-2">
        <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-2xl p-4 flex items-center justify-between gap-3 text-xs">
          <div className="text-[var(--theme-text-primary)] leading-relaxed">
            <strong>Condition:</strong> {challenge.condition}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => setShowHint(!showHint)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--theme-bg-canvas)] text-[var(--theme-text-primary)] hover:border-[var(--theme-accent-primary)] flex items-center gap-1.5 border border-[var(--theme-border-hairline)] text-xs transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
              <span>{showHint ? 'Hide Hint' : 'Hint'}</span>
            </button>
            <button
              onClick={handleResetPuzzle}
              className="p-1.5 rounded-lg bg-[var(--theme-bg-canvas)] text-[var(--theme-text-primary)] hover:border-[var(--theme-accent-primary)] border border-[var(--theme-border-hairline)] transition-colors"
              title="Reset Puzzle"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showHint && (
          <div className="p-3 bg-[var(--theme-accent-primary)]/15 border border-[var(--theme-accent-primary)]/40 rounded-xl text-xs text-[var(--theme-text-primary)] animate-slide-in-up">
            💡 <strong>Hint:</strong> {challenge.hint}
          </div>
        )}

        {feedbackMsg && !isSuccess && !isFailed && (
          <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs text-rose-300 flex items-center justify-between gap-2 animate-shake">
            <span>{feedbackMsg}</span>
            <button
              onClick={handleResetPuzzle}
              className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 font-bold hover:bg-rose-500/30 text-[11px]"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Main Puzzle Interactive Stage */}
      <div className="w-full flex justify-center">
        {/* Case 1: Chess Mate in 1 Puzzle - Strictly Square */}
        {challenge.puzzleType === 'chess_mate' && (
          <div className="w-full max-w-[min(88vw,440px)] aspect-square p-2 sm:p-3 bg-[var(--theme-board-casing)] rounded-3xl border border-[var(--theme-border-hairline)] shadow-2xl relative overflow-hidden flex items-center justify-center">
            <div className="grid grid-cols-8 grid-rows-8 gap-0 border-2 border-[var(--theme-border-hairline)] rounded-2xl overflow-hidden w-full h-full aspect-square relative">
              {chessInstance.board().map((row, r) =>
                row.map((cell, c) => {
                  const isLight = (r + c) % 2 === 0;
                  const file = String.fromCharCode(97 + c);
                  const rank = (8 - r).toString();
                  const squareKey = `${file}${rank}`;
                  const isSelected = selectedChessSquare === squareKey;
                  const isLegalMove = legalChessMoves.includes(squareKey);
                  const pieceKey = cell ? `${cell.color}${cell.type}` : null;
                  const symbol = pieceKey ? PIECE_SYMBOLS[pieceKey] : null;

                  return (
                    <div
                      key={squareKey}
                      onClick={() => handleChessSquareClick(squareKey)}
                      className={`aspect-square w-full h-full relative flex items-center justify-center select-none overflow-hidden transition-all ${
                        isSelected ? 'ring-2 ring-[var(--theme-accent-primary)] z-10' : ''
                      } ${
                        cell?.color === 'w' ? 'cursor-pointer hover:brightness-110' : ''
                      } ${isLegalMove ? 'cursor-pointer' : ''}`}
                      style={{
                        backgroundColor: isLight ? 'var(--theme-cell-light)' : 'var(--theme-cell-dark)',
                        color: isLight ? 'var(--theme-text-primary)' : 'var(--theme-text-primary)',
                      }}
                    >
                      {/* Square label */}
                      {c === 0 && (
                        <span className="absolute top-0.5 left-1 text-[8px] font-mono opacity-50 font-bold leading-none">
                          {rank}
                        </span>
                      )}
                      {r === 7 && (
                        <span className="absolute bottom-0.5 right-1 text-[8px] font-mono opacity-50 font-bold leading-none">
                          {file}
                        </span>
                      )}

                      {/* Legal target dot */}
                      {isLegalMove && !cell && (
                        <div className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full bg-slate-900/50" />
                      )}

                      {symbol && (
                        <span
                          className={`absolute inset-0 flex items-center justify-center text-2xl sm:text-3xl leading-none pointer-events-none ${
                            cell?.color === 'w'
                              ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
                              : 'text-slate-950 drop-shadow-[0_1px_1px_rgba(255,255,255,0.4)]'
                          }`}
                        >
                          {symbol}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Case 2: Tic-Tac-Toe Fork Puzzle - Strictly Square */}
        {challenge.puzzleType === 'ttt_fork' && (
          <div className="w-full max-w-[340px] sm:max-w-[380px] aspect-square flex items-center justify-center p-3 sm:p-4 bg-[var(--theme-board-casing)] rounded-3xl border border-[var(--theme-border-hairline)] shadow-2xl overflow-hidden">
            <div className="grid grid-cols-3 grid-rows-3 gap-2.5 sm:gap-3 w-full h-full aspect-square">
              {tttBoard.map((val, idx) => {
                const isWrongCell = failedTttCell === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => handleTttCellClick(idx)}
                    disabled={val !== null || isSuccess || isFailed}
                    className={`aspect-square w-full h-full relative rounded-2xl flex items-center justify-center select-none overflow-hidden border transition-all ${
                      isWrongCell
                        ? 'border-rose-500 ring-2 ring-rose-500/60 animate-shake'
                        : val === 'X'
                        ? 'border-[var(--theme-accent-primary)]/50'
                        : val === 'O'
                        ? 'border-rose-400/50'
                        : isFailed || isSuccess
                        ? 'opacity-65 cursor-not-allowed'
                        : 'hover:border-[var(--theme-accent-primary)]/60 cursor-pointer active:scale-95'
                    }`}
                    style={{
                      backgroundColor: isWrongCell
                        ? 'rgba(244, 63, 94, 0.2)'
                        : 'var(--theme-cell-light)',
                      borderColor: isWrongCell
                        ? 'rgb(244, 63, 94)'
                        : 'var(--theme-border-hairline)',
                      color: isWrongCell
                        ? 'rgb(251, 113, 133)'
                        : val === 'X'
                        ? 'var(--theme-accent-primary)'
                        : 'var(--theme-piece-opponent)',
                    }}
                  >
                    {val && (
                      <span className="absolute inset-0 flex items-center justify-center font-extrabold text-4xl sm:text-5xl leading-none pointer-events-none animate-pop-in">
                        {val}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Case 3: Connect Four Drop Puzzle - Strictly Square */}
        {challenge.puzzleType === 'c4_drop' && (
          <div className="flex flex-col items-center gap-3 w-full max-w-lg">
            {/* Column selection arrow buttons */}
            <div className="grid grid-cols-7 gap-2 w-full max-w-sm px-3">
              {Array.from({ length: 7 }).map((_, c) => (
                <button
                  key={c}
                  onClick={() => handleC4ColClick(c)}
                  disabled={isSuccess || isFailed || recorder.isReviewMode}
                  className="h-8 rounded-lg bg-[var(--theme-surface-card)] hover:bg-[var(--theme-accent-primary)] hover:text-slate-950 disabled:opacity-50 disabled:cursor-not-allowed text-[var(--theme-text-primary)] font-bold font-mono text-xs flex items-center justify-center transition-colors border border-[var(--theme-border-hairline)]"
                >
                  ↓ {c + 1}
                </button>
              ))}
            </div>

            <div className="w-full max-w-[min(88vw,440px)] aspect-square p-3 sm:p-4 bg-[var(--theme-board-casing)] rounded-3xl border-4 border-[var(--theme-border-hairline)] shadow-2xl flex flex-col justify-center items-center relative overflow-hidden">
              <div className="grid grid-cols-7 grid-rows-6 gap-2 sm:gap-2.5 w-full max-w-full aspect-[7/6] bg-[var(--theme-grid-bg)] p-2 sm:p-3 rounded-2xl relative">
                {c4Board.map((row, r) =>
                  row.map((cell, c) => (
                    <div
                      key={`${r}-${c}`}
                      onClick={() => {
                        if (!isSuccess && !isFailed && !recorder.isReviewMode) {
                          handleC4ColClick(c);
                        }
                      }}
                      className={`aspect-square w-full h-full relative rounded-full bg-[var(--theme-bg-canvas)] flex items-center justify-center shadow-inner overflow-hidden select-none ${
                        !isSuccess && !isFailed && !recorder.isReviewMode
                          ? 'cursor-pointer hover:ring-2 hover:ring-[var(--theme-accent-primary)]/50 transition-shadow'
                          : ''
                      }`}
                    >
                      {cell === 'Y' && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div
                            className="w-full h-full rounded-full border-2 shadow-md"
                            style={{
                              backgroundColor: 'var(--theme-piece-player)',
                              borderColor: 'var(--theme-accent-primary)',
                            }}
                          />
                        </div>
                      )}
                      {cell === 'R' && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div
                            className="w-full h-full rounded-full border-2 shadow-md"
                            style={{
                              backgroundColor: 'var(--theme-piece-opponent)',
                              borderColor: 'rgba(255,255,255,0.3)',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Case 4: Checkers Double-Jump Puzzle - Strictly Square */}
        {challenge.puzzleType === 'checkers_jump' && (
          <div className="flex flex-col items-center gap-3 w-full max-w-[min(88vw,440px)]">
            <div className="w-full aspect-square p-2 sm:p-3 bg-[var(--theme-board-casing)] rounded-3xl border border-[var(--theme-border-hairline)] shadow-2xl overflow-hidden flex items-center justify-center">
              <div className="grid grid-cols-8 grid-rows-8 gap-0 border-2 border-[var(--theme-border-hairline)] rounded-2xl overflow-hidden w-full h-full aspect-square">
                {checkersBoard.map((row, r) =>
                  row.map((cell, c) => {
                    const isDark = (r + c) % 2 === 1;
                    const isSelected =
                      selectedChecker?.[0] === r && selectedChecker?.[1] === c;
                    const target = activeCheckerTargets.find((t) => t.tr === r && t.tc === c);
                    const isPlayerPiece = cell === 'r' || cell === 'rk';
                    const isEnemyPiece = cell === 'b';

                    return (
                      <div
                        key={`${r}-${c}`}
                        onClick={() => handleCheckersSquareClick(r, c)}
                        style={{
                          backgroundColor: isDark
                            ? 'var(--theme-cell-dark)'
                            : 'var(--theme-cell-light)',
                        }}
                        className={`aspect-square w-full h-full relative flex items-center justify-center select-none transition-all ${
                          isSelected ? 'ring-2 ring-[var(--theme-accent-primary)] z-10' : ''
                        } ${
                          target
                            ? 'cursor-pointer ring-2 ring-emerald-400/80 bg-emerald-500/20 z-10'
                            : isPlayerPiece && !checkerChainPos
                            ? 'cursor-pointer hover:brightness-110'
                            : ''
                        }`}
                      >
                        {target && !cell && (
                          <div
                            className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full ${
                              target.isJump
                                ? 'bg-emerald-400 ring-4 ring-emerald-400/30 animate-pulse'
                                : 'bg-cyan-400/60'
                            }`}
                          />
                        )}

                        {isPlayerPiece && (
                          <div
                            className={`w-[74%] h-[74%] rounded-full border-2 shadow-md flex items-center justify-center transition-transform ${
                              isSelected ? 'scale-110 ring-2 ring-white' : ''
                            }`}
                            style={{
                              backgroundColor: 'var(--theme-piece-player, #06b6d4)',
                              borderColor: 'var(--theme-piece-player-border, #67e8f9)',
                            }}
                          >
                            {cell === 'rk' && (
                              <Crown className="w-3.5 h-3.5 text-slate-950" />
                            )}
                          </div>
                        )}

                        {isEnemyPiece && (
                          <div
                            className="w-[74%] h-[74%] rounded-full border-2 shadow-md"
                            style={{
                              backgroundColor: 'var(--theme-piece-opponent, #f43f5e)',
                              borderColor: 'var(--theme-piece-opponent-border, #fda4af)',
                            }}
                          />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="text-[11px] text-slate-400 flex items-center gap-3 flex-wrap justify-center">
              <span>
                Captures: <strong className="text-emerald-400">{checkerCaptures} / {checkerRequiredCaptures}</strong>
              </span>
              {checkerChainPos && (
                <span className="text-amber-300 font-semibold animate-pulse">
                  Chain jump ready — click the highlighted green square!
                </span>
              )}
            </div>
          </div>
        )}

        {/* Case 5: Sudoku Keystone Number Matrix Puzzle */}
        {challenge.puzzleType === 'sudoku_fill' && (
          <div className="flex flex-col items-center gap-4 w-full max-w-[min(92vw,440px)]">
            <div className="w-full aspect-square p-2 sm:p-3 bg-[var(--theme-board-casing)] rounded-3xl border border-[var(--theme-border-hairline)] shadow-2xl overflow-hidden flex items-center justify-center">
              <div className="grid grid-cols-9 grid-rows-9 w-full h-full aspect-square bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-700">
                {sudokuGrid.map((row, r) =>
                  row.map((val, c) => {
                    const isFixed = isInitialSudokuCell(r, c);
                    const isSelected =
                      selectedSudokuCell?.[0] === r && selectedSudokuCell?.[1] === c;
                    const isKeystoneBox = r >= 3 && r <= 5 && c >= 3 && c <= 5;
                    const hasError = Boolean(sudokuErrorCells[`${r}-${c}`]);
                    const borderRight =
                      c === 2 || c === 5
                        ? 'border-r-2 border-r-cyan-500/60'
                        : c < 8
                        ? 'border-r border-r-slate-800/80'
                        : '';
                    const borderBottom =
                      r === 2 || r === 5
                        ? 'border-b-2 border-b-cyan-500/60'
                        : r < 8
                        ? 'border-b border-b-slate-800/80'
                        : '';

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        disabled={isFixed || isSuccess}
                        onClick={() => !isFixed && setSelectedSudokuCell([r, c])}
                        className={`aspect-square w-full h-full flex items-center justify-center text-sm sm:text-base font-mono transition-all select-none ${borderRight} ${borderBottom} ${
                          isSelected
                            ? 'bg-cyan-500/30 ring-2 ring-inset ring-cyan-400 text-white font-black z-10'
                            : hasError
                            ? 'bg-rose-500/25 text-rose-300 font-black'
                            : !isFixed
                            ? 'bg-amber-500/15 text-amber-300 font-black hover:bg-cyan-500/20 cursor-pointer'
                            : isKeystoneBox
                            ? 'bg-slate-800/90 text-slate-200 font-bold'
                            : 'bg-slate-900/90 text-slate-400 font-semibold'
                        }`}
                      >
                        {val ?? ''}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Number Input Pad */}
            <div className="w-full flex flex-col gap-2 bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-2xl p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                <span>
                  {selectedSudokuCell
                    ? `Selected vacant cell: Row ${selectedSudokuCell[0] + 1}, Col ${selectedSudokuCell[1] + 1}`
                    : 'Click a highlighted empty cell'}
                </span>
                <span className="text-amber-300 font-semibold">
                  Missing: {dynamicMissingDigits.join(', ')}
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                  <button
                    key={num}
                    type="button"
                    disabled={!selectedSudokuCell || isSuccess}
                    onClick={() => handlePlaceSudokuDigit(num)}
                    className={`h-9 rounded-xl font-mono font-bold text-sm transition-all cursor-pointer disabled:opacity-40 ${
                      dynamicMissingDigits.includes(num)
                        ? 'bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 text-cyan-200 border border-cyan-500/40'
                        : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!selectedSudokuCell || isSuccess}
                  onClick={() => handlePlaceSudokuDigit(null)}
                  className="h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs cursor-pointer disabled:opacity-40"
                  title="Clear cell"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Case 6: Memory Blitz Daily Puzzle */}
        {challenge.puzzleType === 'memory_blitz' && (
          <div className="flex flex-col items-center gap-4 w-full max-w-[min(92vw,440px)]">
            <div className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-xs font-mono">
              <span className="text-[var(--theme-text-secondary)]">
                Pairs:{' '}
                <strong className="text-emerald-400">
                  {matchedIndices.length / 2} / {memoryPairCount}
                </strong>
              </span>
              <span className="text-[var(--theme-text-secondary)]">
                Flips Left:{' '}
                <strong
                  className={
                    memoryMaxMoves - memoryMovesUsed <= 3 ? 'text-rose-400' : 'text-amber-400'
                  }
                >
                  {Math.max(0, memoryMaxMoves - memoryMovesUsed)} / {memoryMaxMoves}
                </strong>
              </span>
            </div>

            <div className="w-full p-3 sm:p-4 bg-[var(--theme-board-casing)] rounded-3xl border border-[var(--theme-border-hairline)] shadow-2xl">
              <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                {memoryCards.map((card, idx) => {
                  const isMatched = matchedIndices.includes(idx);
                  const isFlipped = flippedIndices.includes(idx) || isMatched;
                  const outOfMoves = memoryMovesUsed >= memoryMaxMoves && !isSuccess;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={isMatched || isSuccess || outOfMoves}
                      onClick={() => handleMemoryCardClick(idx)}
                      className={`aspect-square w-full rounded-2xl border-2 flex items-center justify-center text-3xl sm:text-4xl transition-all duration-200 select-none ${
                        isMatched
                          ? 'bg-emerald-500/20 border-emerald-400/70 scale-95 shadow-inner'
                          : isFlipped
                          ? 'bg-[var(--theme-surface-card)] border-[var(--theme-accent-primary)] shadow-lg scale-[1.03]'
                          : 'bg-[var(--theme-cell-dark)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)]/70 hover:-translate-y-0.5 cursor-pointer active:scale-95'
                      }`}
                    >
                      {isFlipped ? (
                        <span className="animate-pop-in leading-none">{card.symbol}</span>
                      ) : (
                        <span className="text-lg font-black text-[var(--theme-text-secondary)] opacity-45">
                          ?
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Other Puzzle Fallback */}
        {challenge.puzzleType !== 'chess_mate' &&
          challenge.puzzleType !== 'ttt_fork' &&
          challenge.puzzleType !== 'c4_drop' &&
          challenge.puzzleType !== 'checkers_jump' &&
          challenge.puzzleType !== 'sudoku_fill' &&
          challenge.puzzleType !== 'memory_blitz' && (
            <div className="p-6 bg-slate-900 rounded-3xl border border-slate-700 text-center max-w-md">
              <Crown className="w-12 h-12 text-amber-400 mx-auto mb-2" />
              <h3 className="text-base font-bold text-white mb-2">{challenge.title}</h3>
              <p className="text-xs text-slate-400 mb-4">{challenge.condition}</p>
              <button
                onClick={() => handleChallengeSuccess('Tactical Solution', 'Solved daily objective condition!')}
                className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs"
              >
                Execute Winning Move
              </button>
            </div>
          )}
      </div>

      {/* Success Modal with Points, Badges, and Move Review */}
      {isSuccess && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-center flex flex-col items-center gap-4 animate-scale-in">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-yellow-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-lg">
              <Trophy className="w-9 h-9" />
            </div>

            <div>
              <h2 className="text-2xl font-extrabold text-[var(--theme-text-primary)]">Daily Puzzle Solved!</h2>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                You completed <strong>{challenge.title}</strong>
              </p>
            </div>

            {/* Reward badges, coins & points summary */}
            <div className="w-full bg-[var(--theme-bg-canvas)]/80 rounded-2xl p-4 border border-[var(--theme-border-hairline)] grid grid-cols-3 gap-2.5 text-center">
              <div className="p-2 rounded-xl bg-[var(--theme-surface-card)]/60">
                <span className="text-[var(--theme-text-secondary)] text-[10px] uppercase font-bold block">
                  Points
                </span>
                <span className="text-lg font-extrabold text-amber-400 font-mono">
                  +{earnedPoints} XP
                </span>
              </div>
              <div className="p-2 rounded-xl bg-[var(--theme-surface-card)]/60">
                <span className="text-[var(--theme-text-secondary)] text-[10px] uppercase font-bold block">
                  Coins
                </span>
                <span className="text-lg font-extrabold text-yellow-400 font-mono flex items-center justify-center gap-1">
                  <Coins className="w-4 h-4" />
                  +{earnedCoins}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-[var(--theme-surface-card)]/60">
                <span className="text-[var(--theme-text-secondary)] text-[10px] uppercase font-bold block">
                  Streak
                </span>
                <span className="text-lg font-extrabold text-orange-400 font-mono flex items-center justify-center gap-1">
                  <Flame className="w-4 h-4 fill-current" />
                  {newStreak} {newStreak === 1 ? 'Day' : 'Days'}
                </span>
              </div>
            </div>

            {/* Unlocked Badges */}
            {earnedBadges.length > 0 && (
              <div className="w-full text-left">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Badge Unlocked!
                </span>
                <div className="flex flex-col gap-1.5">
                  {earnedBadges.map((b) => (
                    <Badge key={b.id} badge={b} size="sm" isUnlocked={true} />
                  ))}
                </div>
              </div>
            )}

            {/* Action buttons */}
            <div className="w-full flex flex-col gap-2 pt-2">
              <button
                onClick={onBack}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition-transform active:scale-98"
              >
                Back to Daily Challenges Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Failure Modal (Floating) with Reported Status, Retry & Go Back */}
      {isFailed && !isSuccess && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-[var(--theme-surface-card)] border border-rose-500/40 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-center flex flex-col items-center gap-4 animate-scale-in">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shadow-lg">
              <XCircle className="w-9 h-9" />
            </div>

            <div>
              <h2 className="text-2xl font-extrabold text-[var(--theme-text-primary)]">
                Challenge Failed
              </h2>
            </div>

            <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleResetPuzzle}
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 font-bold text-xs shadow-lg shadow-rose-500/20 flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="flex-1 py-3 px-4 rounded-xl bg-[var(--theme-bg-canvas)] hover:border-[var(--theme-accent-primary)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Go Back</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DailyChallengeView;
