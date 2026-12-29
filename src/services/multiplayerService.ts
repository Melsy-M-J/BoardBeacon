import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  runTransaction,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MultiplayerGameId, MultiplayerRoomDoc } from '../types';

export type TicTacToeCell = 'X' | 'O' | null;
export type TicTacToeBoard = TicTacToeCell[];

export type ConnectFourCell = 'Y' | 'R' | null;
export type ConnectFourBoard = ConnectFourCell[][];

export const C4_ROWS = 6;
export const C4_COLS = 7;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const TTT_COMBOS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function buildRoomInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.searchParams.delete('ref');
  url.searchParams.set('room', normalizeRoomCode(roomCode));
  return url.toString();
}

export function captureRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room');
  if (!raw) return null;
  const normalized = normalizeRoomCode(raw);
  return normalized.length >= 6 ? normalized : null;
}

export function clearRoomCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('room')) {
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  }
}

export function createEmptyBoard(gameId: MultiplayerGameId): TicTacToeBoard | ConnectFourBoard {
  if (gameId === 'connect-four') {
    return Array.from({ length: C4_ROWS }, () => Array<ConnectFourCell>(C4_COLS).fill(null));
  }
  return Array<TicTacToeCell>(9).fill(null);
}

export function parseTicTacToeBoard(boardJson: string): TicTacToeBoard {
  try {
    const parsed = JSON.parse(boardJson);
    if (Array.isArray(parsed) && parsed.length === 9) {
      return parsed.map((c) => (c === 'X' || c === 'O' ? c : null));
    }
  } catch {}
  return Array<TicTacToeCell>(9).fill(null);
}

export function parseConnectFourBoard(boardJson: string): ConnectFourBoard {
  try {
    const parsed = JSON.parse(boardJson);
    if (Array.isArray(parsed) && parsed.length === C4_ROWS) {
      return parsed.map((row) =>
        Array.isArray(row) && row.length === C4_COLS
          ? row.map((c) => (c === 'Y' || c === 'R' ? c : null))
          : Array<ConnectFourCell>(C4_COLS).fill(null)
      );
    }
  } catch {}
  return createEmptyBoard('connect-four') as ConnectFourBoard;
}

export function checkTicTacToeWinner(board: TicTacToeBoard): {
  winner: 'X' | 'O' | 'draw' | null;
  line: number[];
} {
  for (const [a, b, c] of TTT_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c] };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

export function checkConnectFourWinner(board: ConnectFourBoard): {
  winner: 'Y' | 'R' | 'draw' | null;
  line: [number, number][];
} {
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const p = board[r][c];
      if (p && p === board[r][c + 1] && p === board[r][c + 2] && p === board[r][c + 3]) {
        return {
          winner: p,
          line: [
            [r, c],
            [r, c + 1],
            [r, c + 2],
            [r, c + 3],
          ],
        };
      }
    }
  }
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const p = board[r][c];
      if (p && p === board[r + 1][c] && p === board[r + 2][c] && p === board[r + 3][c]) {
        return {
          winner: p,
          line: [
            [r, c],
            [r + 1, c],
            [r + 2, c],
            [r + 3, c],
          ],
        };
      }
    }
  }
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const p = board[r][c];
      if (p && p === board[r + 1][c + 1] && p === board[r + 2][c + 2] && p === board[r + 3][c + 3]) {
        return {
          winner: p,
          line: [
            [r, c],
            [r + 1, c + 1],
            [r + 2, c + 2],
            [r + 3, c + 3],
          ],
        };
      }
    }
  }
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 3; c < C4_COLS; c++) {
      const p = board[r][c];
      if (p && p === board[r + 1][c - 1] && p === board[r + 2][c - 2] && p === board[r + 3][c - 3]) {
        return {
          winner: p,
          line: [
            [r, c],
            [r + 1, c - 1],
            [r + 2, c - 2],
            [r + 3, c - 3],
          ],
        };
      }
    }
  }
  if (board[0].every((c) => c !== null)) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

function tttMinimax(board: TicTacToeBoard, isMax: boolean, me: 'X' | 'O', opp: 'X' | 'O', depth: number): number {
  const { winner } = checkTicTacToeWinner(board);
  if (winner === me) return 10 - depth;
  if (winner === opp) return depth - 10;
  if (winner === 'draw') return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      board[i] = isMax ? me : opp;
      const score = tttMinimax(board, !isMax, me, opp, depth + 1);
      board[i] = null;
      best = isMax ? Math.max(best, score) : Math.min(best, score);
    }
  }
  return best;
}

export function getTicTacToeHint(board: TicTacToeBoard, mySymbol: 'X' | 'O'): number | null {
  const opp: 'X' | 'O' = mySymbol === 'X' ? 'O' : 'X';
  const copy = [...board];
  let bestScore = -Infinity;
  let bestIdx: number | null = null;
  for (let i = 0; i < 9; i++) {
    if (copy[i] === null) {
      copy[i] = mySymbol;
      const score = tttMinimax(copy, false, mySymbol, opp, 0);
      copy[i] = null;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

export function getConnectFourHint(board: ConnectFourBoard, mySymbol: 'Y' | 'R'): number | null {
  const opp: 'Y' | 'R' = mySymbol === 'Y' ? 'R' : 'Y';
  const findDropRow = (b: ConnectFourBoard, col: number): number => {
    for (let r = C4_ROWS - 1; r >= 0; r--) {
      if (b[r][col] === null) return r;
    }
    return -1;
  };
  const validCols: number[] = [];
  for (let c = 0; c < C4_COLS; c++) {
    if (findDropRow(board, c) !== -1) validCols.push(c);
  }
  if (validCols.length === 0) return null;

  // 1. Immediate win
  for (const c of validCols) {
    const r = findDropRow(board, c);
    board[r][c] = mySymbol;
    const win = checkConnectFourWinner(board).winner === mySymbol;
    board[r][c] = null;
    if (win) return c;
  }
  // 2. Immediate block
  for (const c of validCols) {
    const r = findDropRow(board, c);
    board[r][c] = opp;
    const threat = checkConnectFourWinner(board).winner === opp;
    board[r][c] = null;
    if (threat) return c;
  }
  // 3. Center preference avoiding immediate gift above
  const order = [3, 2, 4, 1, 5, 0, 6];
  for (const c of order) {
    if (!validCols.includes(c)) continue;
    const r = findDropRow(board, c);
    if (r > 0) {
      board[r][c] = mySymbol;
      board[r - 1][c] = opp;
      const givesWin = checkConnectFourWinner(board).winner === opp;
      board[r - 1][c] = null;
      board[r][c] = null;
      if (givesWin) continue;
    }
    return c;
  }
  return validCols[0];
}

export async function createFriendRoom(params: {
  gameId: MultiplayerGameId;
  hostUid: string;
  hostName: string;
  hostAvatar: string;
}): Promise<MultiplayerRoomDoc> {
  const safeName = (params.hostName || 'Player').trim().slice(0, 32) || 'Player';
  const safeAvatar = (params.hostAvatar || '🎲').trim().slice(0, 16) || '🎲';

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomCode = generateRoomCode(6);
    const ref = doc(db, 'rooms', roomCode);
    const existing = await getDoc(ref);
    if (existing.exists()) continue;

    const payload: MultiplayerRoomDoc = {
      roomCode,
      gameId: params.gameId,
      hostUid: params.hostUid,
      hostName: safeName,
      hostAvatar: safeAvatar,
      guestUid: '',
      guestName: '',
      guestAvatar: '',
      currentTurn: 'host',
      startingPlayer: 'host',
      boardJson: JSON.stringify(createEmptyBoard(params.gameId)),
      winningLineJson: '',
      winner: 'none',
      status: 'waiting',
      moveCount: 0,
      roundNumber: 1,
      hostWins: 0,
      guestWins: 0,
      draws: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, payload);
      return payload;
    } catch (err) {
      if (attempt === 4) {
        handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}`);
      }
    }
  }
  throw new Error('Could not generate a unique room code. Please try again.');
}

export async function joinFriendRoom(params: {
  rawCode: string;
  uid: string;
  username: string;
  avatar: string;
}): Promise<MultiplayerRoomDoc> {
  const roomCode = normalizeRoomCode(params.rawCode);
  if (roomCode.length < 6) {
    throw new Error('Please enter a valid 6-character room code.');
  }
  const ref = doc(db, 'rooms', roomCode);
  const safeName = (params.username || 'Guest').trim().slice(0, 32) || 'Guest';
  const safeAvatar = (params.avatar || '🎲').trim().slice(0, 16) || '🎲';

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      throw new Error(`Room "${roomCode}" was not found. Double-check the code with your friend.`);
    }
    const data = snap.data() as MultiplayerRoomDoc;
    // Already seated player rejoining
    if (data.hostUid === params.uid || data.guestUid === params.uid) {
      return data;
    }
    if (data.status !== 'waiting' || data.guestUid !== '') {
      throw new Error('This room is already full.');
    }
    tx.update(ref, {
      guestUid: params.uid,
      guestName: safeName,
      guestAvatar: safeAvatar,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
    return {
      ...data,
      guestUid: params.uid,
      guestName: safeName,
      guestAvatar: safeAvatar,
      status: 'playing',
    };
  });
}

export function subscribeToRoom(
  roomCode: string,
  onUpdate: (room: MultiplayerRoomDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const code = normalizeRoomCode(roomCode);
  const ref = doc(db, 'rooms', code);
  return onSnapshot(
    ref,
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as MultiplayerRoomDoc) : null);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, `rooms/${code}`);
    }
  );
}

export async function submitTicTacToeMove(
  roomCode: string,
  playerUid: string,
  cellIndex: number
): Promise<void> {
  if (cellIndex < 0 || cellIndex > 8) return;
  const code = normalizeRoomCode(roomCode);
  const ref = doc(db, 'rooms', code);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const room = snap.data() as MultiplayerRoomDoc;
    if (room.gameId !== 'tic-tac-toe' || room.status !== 'playing') return;

    const myRole: 'host' | 'guest' | null =
      room.hostUid === playerUid ? 'host' : room.guestUid === playerUid ? 'guest' : null;
    if (!myRole || room.currentTurn !== myRole) return;

    const board = parseTicTacToeBoard(room.boardJson);
    if (board[cellIndex] !== null) return;

    const symbol: 'X' | 'O' = myRole === 'host' ? 'X' : 'O';
    board[cellIndex] = symbol;
    const { winner, line } = checkTicTacToeWinner(board);

    const isFinished = winner !== null;
    const mappedWinner: MultiplayerRoomDoc['winner'] =
      winner === 'draw' ? 'draw' : winner === 'X' ? 'host' : winner === 'O' ? 'guest' : 'none';

    tx.update(ref, {
      boardJson: JSON.stringify(board),
      winningLineJson: isFinished && line.length > 0 ? JSON.stringify(line) : '',
      winner: mappedWinner,
      status: isFinished ? 'finished' : 'playing',
      currentTurn: isFinished ? room.currentTurn : myRole === 'host' ? 'guest' : 'host',
      moveCount: Math.min(100, (room.moveCount || 0) + 1),
      hostWins: room.hostWins + (mappedWinner === 'host' ? 1 : 0),
      guestWins: room.guestWins + (mappedWinner === 'guest' ? 1 : 0),
      draws: room.draws + (mappedWinner === 'draw' ? 1 : 0),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function submitConnectFourMove(
  roomCode: string,
  playerUid: string,
  col: number
): Promise<void> {
  if (col < 0 || col >= C4_COLS) return;
  const code = normalizeRoomCode(roomCode);
  const ref = doc(db, 'rooms', code);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const room = snap.data() as MultiplayerRoomDoc;
    if (room.gameId !== 'connect-four' || room.status !== 'playing') return;

    const myRole: 'host' | 'guest' | null =
      room.hostUid === playerUid ? 'host' : room.guestUid === playerUid ? 'guest' : null;
    if (!myRole || room.currentTurn !== myRole) return;

    const board = parseConnectFourBoard(room.boardJson);
    let targetRow = -1;
    for (let r = C4_ROWS - 1; r >= 0; r--) {
      if (board[r][col] === null) {
        targetRow = r;
        break;
      }
    }
    if (targetRow === -1) return;

    const symbol: 'Y' | 'R' = myRole === 'host' ? 'Y' : 'R';
    board[targetRow][col] = symbol;
    const { winner, line } = checkConnectFourWinner(board);

    const isFinished = winner !== null;
    const mappedWinner: MultiplayerRoomDoc['winner'] =
      winner === 'draw' ? 'draw' : winner === 'Y' ? 'host' : winner === 'R' ? 'guest' : 'none';

    tx.update(ref, {
      boardJson: JSON.stringify(board),
      winningLineJson: isFinished && line.length > 0 ? JSON.stringify(line) : '',
      winner: mappedWinner,
      status: isFinished ? 'finished' : 'playing',
      currentTurn: isFinished ? room.currentTurn : myRole === 'host' ? 'guest' : 'host',
      moveCount: Math.min(100, (room.moveCount || 0) + 1),
      hostWins: room.hostWins + (mappedWinner === 'host' ? 1 : 0),
      guestWins: room.guestWins + (mappedWinner === 'guest' ? 1 : 0),
      draws: room.draws + (mappedWinner === 'draw' ? 1 : 0),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function requestRoomRematch(roomCode: string, playerUid: string): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  const ref = doc(db, 'rooms', code);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const room = snap.data() as MultiplayerRoomDoc;
    if (room.hostUid !== playerUid && room.guestUid !== playerUid) return;
    if (room.status !== 'finished') return;

    const nextStarter: 'host' | 'guest' = room.startingPlayer === 'host' ? 'guest' : 'host';
    tx.update(ref, {
      boardJson: JSON.stringify(createEmptyBoard(room.gameId)),
      winningLineJson: '',
      winner: 'none',
      status: 'playing',
      startingPlayer: nextStarter,
      currentTurn: nextStarter,
      moveCount: 0,
      roundNumber: Math.min(1000, (room.roundNumber || 1) + 1),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function deleteFriendRoom(roomCode: string): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  try {
    await deleteDoc(doc(db, 'rooms', code));
  } catch (err) {
    console.warn('Could not delete room:', err);
  }
}
