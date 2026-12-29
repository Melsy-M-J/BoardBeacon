export type MultiplayerGameId = 'tic-tac-toe' | 'connect-four';

export type MultiplayerRoomStatus = 'waiting' | 'playing' | 'finished';

export interface MultiplayerRoomDoc {
  roomCode: string;
  gameId: MultiplayerGameId;
  hostUid: string;
  hostName: string;
  hostAvatar: string;
  guestUid: string;
  guestName: string;
  guestAvatar: string;
  /** 'host' | 'guest' */
  currentTurn: 'host' | 'guest';
  /** 'host' | 'guest' */
  startingPlayer: 'host' | 'guest';
  /**
   * Serialized board state:
   * - tic-tac-toe: JSON array of 9 items ('X' | 'O' | null)
   * - connect-four: JSON 6x7 matrix ('Y' | 'R' | null)
   */
  boardJson: string;
  /** Serialized winning indices/coords array or empty string */
  winningLineJson: string;
  /** 'none' | 'host' | 'guest' | 'draw' */
  winner: 'none' | 'host' | 'guest' | 'draw';
  status: MultiplayerRoomStatus;
  moveCount: number;
  roundNumber: number;
  hostWins: number;
  guestWins: number;
  draws: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}
