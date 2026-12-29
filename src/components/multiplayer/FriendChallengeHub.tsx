import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../../contexts/AuthContext';
import { MultiplayerGameId, MultiplayerRoomDoc } from '../../types';
import {
  clearRoomCodeFromUrl,
  createFriendRoom,
  joinFriendRoom,
  normalizeRoomCode,
  subscribeToRoom,
} from '../../services/multiplayerService';
import MultiplayerGameBoard from './MultiplayerGameBoard';
import { ArrowLeft, Plus, Users, LogIn } from 'lucide-react';

interface FriendChallengeHubProps {
  onBackToLobby: () => void;
  initialRoomCode?: string | null;
  onClearInitialRoom?: () => void;
}

export const FriendChallengeHub: React.FC<FriendChallengeHubProps> = ({
  onBackToLobby,
  initialRoomCode,
  onClearInitialRoom,
}) => {
  const { user, firebaseUser } = useContext(AuthContext);
  const [selectedGame, setSelectedGame] = useState<MultiplayerGameId>('tic-tac-toe');
  const [joinCode, setJoinCode] = useState(initialRoomCode || '');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoomDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myUid = firebaseUser?.uid || user.id;

  // Auto-join if opened from ?room=CODE invite link
  useEffect(() => {
    if (!initialRoomCode || !firebaseUser?.uid || !firebaseUser.emailVerified) return;
    let active = true;
    setBusy(true);
    setErrorMsg(null);
    joinFriendRoom({
      rawCode: initialRoomCode,
      uid: firebaseUser.uid,
      username: user.username || 'Friend',
      avatar: user.avatar || '🎲',
    })
      .then((room) => {
        if (!active) return;
        setActiveRoomCode(room.roomCode);
        setActiveRoom(room);
        clearRoomCodeFromUrl();
        onClearInitialRoom?.();
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to join invited room.');
        clearRoomCodeFromUrl();
        onClearInitialRoom?.();
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [initialRoomCode, firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Live Firestore room sync
  useEffect(() => {
    if (!activeRoomCode || !firebaseUser?.uid || !firebaseUser.emailVerified) return;
    const unsub = subscribeToRoom(
      activeRoomCode,
      (room) => {
        if (!room) {
          setActiveRoomCode(null);
          setActiveRoom(null);
          setErrorMsg('The room was closed by the host.');
          return;
        }
        setActiveRoom(room);
      },
      (err) => {
        setErrorMsg(err.message || 'Connection to room lost.');
      }
    );
    return () => unsub();
  }, [activeRoomCode, firebaseUser?.uid, firebaseUser?.emailVerified]);

  const handleCreateRoom = async () => {
    if (!myUid || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const room = await createFriendRoom({
        gameId: selectedGame,
        hostUid: myUid,
        hostName: user.username || 'Host',
        hostAvatar: user.avatar || '🎲',
      });
      setActiveRoomCode(room.roomCode);
      setActiveRoom(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myUid || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const room = await joinFriendRoom({
        rawCode: joinCode,
        uid: myUid,
        username: user.username || 'Friend',
        avatar: user.avatar || '🎲',
      });
      setActiveRoomCode(room.roomCode);
      setActiveRoom(room);
      setJoinCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to join room.');
    } finally {
      setBusy(false);
    }
  };

  if (activeRoom) {
    return (
      <MultiplayerGameBoard
        room={activeRoom}
        onLeave={() => {
          setActiveRoomCode(null);
          setActiveRoom(null);
        }}
      />
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col gap-6 pb-12 animate-fade-in">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button
          type="button"
          onClick={onBackToLobby}
          className="px-3.5 py-2 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lobby</span>
        </button>
        <div className="flex items-center gap-2 text-[var(--theme-text-primary)] font-bold text-lg">
          <Users className="w-5 h-5 text-[var(--theme-accent-primary)]" />
          <span>Friend Challenges</span>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-200 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Host a Room */}
        <section
          style={{
            backgroundColor: 'var(--theme-surface-card)',
            borderColor: 'var(--theme-border-hairline)',
          }}
          className="rounded-3xl border p-6 shadow-xl flex flex-col gap-5"
        >
          <div>
            <h2 className="text-lg font-bold text-[var(--theme-text-primary)]">
              Create a Room
            </h2>
            <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
              Pick a game and share the 6-character code or invite link for a live 1v1 match.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'tic-tac-toe', label: 'Tic-Tac-Toe', desc: 'Classic 3×3' },
                { id: 'connect-four', label: 'Connect Four', desc: '6×7 Disc Drop' },
              ] as const
            ).map((g) => {
              const active = selectedGame === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGame(g.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--theme-accent-primary)] bg-[var(--theme-accent-primary)]/12 text-[var(--theme-text-primary)]'
                      : 'border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/60 text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <span className="text-sm font-bold block">{g.label}</span>
                  <span className="text-[11px] opacity-75">{g.desc}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreateRoom()}
            style={{
              backgroundColor: 'var(--theme-accent-primary)',
              color: '#020617',
            }}
            className="mt-auto w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{busy ? 'Creating...' : 'Create Room'}</span>
          </button>
        </section>

        {/* Join a Room */}
        <section
          style={{
            backgroundColor: 'var(--theme-surface-card)',
            borderColor: 'var(--theme-border-hairline)',
          }}
          className="rounded-3xl border p-6 shadow-xl flex flex-col gap-5"
        >
          <div>
            <h2 className="text-lg font-bold text-[var(--theme-text-primary)]">
              Join with a Code
            </h2>
            <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
              Got a room code from a friend? Enter it below to jump straight into their live board.
            </p>
          </div>

          <form onSubmit={(e) => void handleJoinRoom(e)} className="flex flex-col gap-3 mt-auto">
            <label htmlFor="friend-room-code" className="text-xs font-semibold text-[var(--theme-text-secondary)]">
              Room Code
            </label>
            <input
              id="friend-room-code"
              type="text"
              maxLength={8}
              placeholder="e.g. K7M9PX"
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-accent-primary)] focus:outline-none text-base font-mono font-bold tracking-[0.2em] uppercase text-[var(--theme-text-primary)] placeholder:tracking-normal placeholder:font-normal placeholder:text-xs"
            />
            <button
              type="submit"
              disabled={busy || joinCode.length < 6}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-accent-primary)] text-sm font-bold text-[var(--theme-text-primary)] flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{busy ? 'Joining...' : 'Join Room'}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};

export default FriendChallengeHub;
