import React, { useState, useMemo, useContext, useEffect } from 'react';
import { Game, GameId, DailyChallenge, AIDifficulty } from './types';
import GameLobby from './components/GameLobby';
import TicTacToeGame from './games/tic-tac-toe/TicTacToeGame';
import ConnectFourGame from './games/connect-four/ConnectFourGame';
import MemoryGame from './games/memory-game/MemoryGame';
import SudokuGame from './games/sudoku/SudokuGame';
import ChessGame from './games/chess/ChessGame';
import CheckersGame from './games/checkers/CheckersGame';
import LudoGame from './games/ludo/LudoGame';
import SnakesAndLaddersGame from './games/snakes-and-ladders/SnakesAndLaddersGame';
import MahjongGame from './games/mahjong/MahjongGame';
import ChompGame from './games/chomp/ChompGame';
import Header from './components/Header';
import ProfilePage from './components/ProfilePage';
import Leaderboard from './components/Leaderboard';
import CoinHistoryPage from './components/CoinHistoryPage';
import MatchHistoryPage from './components/MatchHistoryPage';
import StreakCalendarPage from './components/StreakCalendarPage';
import XpHistoryPage from './components/XpHistoryPage';
import ChallengesHub from './components/challenges/ChallengesHub';
import DailyChallengeView from './components/challenges/DailyChallengeView';
import TournamentsHub from './components/tournaments/TournamentsHub';
import FriendChallengeHub from './components/multiplayer/FriendChallengeHub';
import { captureRoomCodeFromUrl } from './services/multiplayerService';
import AuthModal from './components/auth/AuthModal';
import AuthPage from './components/auth/AuthPage';
import ConfirmationModal from './components/ConfirmationModal';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthContext, AuthProvider } from './contexts/AuthContext';
import { GameAudioContext, AudioProvider } from './contexts/AudioContext';
import { ThemeProvider } from './contexts/ThemeContext';
import {
  TicTacToeIcon,
  ConnectFourIcon,
  MemoryGameIcon,
  ChessIcon,
  CheckersIcon,
  LudoIcon,
  SnakeAndLadderIcon,
  SudokuIcon,
  MahjongIcon,
  ChompIcon,
} from './components/icons';

type View =
  | 'lobby'
  | 'challenges'
  | 'tournaments'
  | 'friends'
  | 'profile'
  | 'leaderboard'
  | 'coins'
  | 'matches'
  | 'streak'
  | 'xp';

const AppContent: React.FC = () => {
  const {
    user,
    authStatus,
    isAuthModalOpen,
    deleteAccount,
    updateAiDifficulty,
    referralNotice,
    clearReferralNotice,
    activeTournamentMatch,
    startTournamentMatch,
    clearActiveTournamentMatch,
    lastTournamentOutcome,
    clearLastTournamentOutcome,
  } = useContext(AuthContext);

  const [selectedGameId, setSelectedGameId] = useState<GameId | null>(null);
  const [selectedChallenge, setSelectedChallenge] = useState<DailyChallenge | null>(null);
  const [currentView, setCurrentView] = useState<View>('lobby');
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() =>
    captureRoomCodeFromUrl()
  );
  const [profileInitialTab, setProfileInitialTab] = useState<'profile' | 'stats' | 'badges' | 'settings'>('profile');
  const [tourMatchRemountKey, setTourMatchRemountKey] = useState(0);
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>(
    user.aiDifficulty || 'Medium'
  );

  useEffect(() => {
    if (authStatus === 'authorized' && pendingRoomCode) {
      setCurrentView('friends');
    }
  }, [authStatus, pendingRoomCode]);

  useEffect(() => {
    if (user.aiDifficulty) {
      setAiDifficulty(user.aiDifficulty);
    }
  }, [user.aiDifficulty]);

  // Reset navigation when signing out
  useEffect(() => {
    if (authStatus !== 'authorized') {
      setSelectedGameId(null);
      setSelectedChallenge(null);
      setCurrentView('lobby');
    }
  }, [authStatus]);

  const handleSetAiDifficulty = (diff: AIDifficulty) => {
    setAiDifficulty(diff);
    updateAiDifficulty(diff);
  };

  const { playLobbyMusic, playGameMusic, stopMusic, userHasInteracted, setUserHasInteracted } =
    useContext(GameAudioContext);
  const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);

  useEffect(() => {
    if (authStatus !== 'authorized' || !userHasInteracted || !user?.soundEnabled) {
      stopMusic();
      return;
    }

    if (selectedGameId || selectedChallenge) {
      playGameMusic();
    } else {
      playLobbyMusic();
    }

    return () => stopMusic();
  }, [
    authStatus,
    selectedGameId,
    selectedChallenge,
    userHasInteracted,
    user?.soundEnabled,
    playLobbyMusic,
    playGameMusic,
    stopMusic,
  ]);

  const GAMES: Game[] = useMemo(
    () => [
      {
        id: 'chess',
        name: 'Chess',
        description:
          'The ultimate strategy game. Full legal chess rules, FEN snapshots, and move-by-move replay.',
        category: 'Strategy',
        component: ChessGame,
        icon: ChessIcon,
      },
      {
        id: 'checkers',
        name: 'Checkers',
        description:
          'Capture all opponent pieces with diagonal moves, jumping captures, kings, and replay review.',
        category: 'Strategy',
        component: CheckersGame,
        icon: CheckersIcon,
      },
      {
        id: 'connect-four',
        name: 'Connect Four',
        description:
          'Be first to connect 4 discs vertically, horizontally, or diagonally against smart AI.',
        category: 'Strategy',
        component: ConnectFourGame,
        icon: ConnectFourIcon,
      },
      {
        id: 'tic-tac-toe',
        name: 'Tic-Tac-Toe',
        description:
          'Classic 3x3 grid game. Outsmart the AI to get three in a row with coordinate notation replay.',
        category: 'Classic',
        component: TicTacToeGame,
        icon: TicTacToeIcon,
      },
      {
        id: 'memory-game',
        name: 'Memory Game',
        description:
          'Test cognitive memory by discovering all matching pairs with turn flip history.',
        category: 'Puzzle',
        component: MemoryGame,
        icon: MemoryGameIcon,
      },
      {
        id: 'snake-and-ladder',
        name: 'Snakes & Ladders',
        description:
          'Climb ladders and dodge snakes on the 100-cell board with roll trajectory replay.',
        category: 'Classic',
        component: SnakesAndLaddersGame,
        icon: SnakeAndLadderIcon,
      },
      {
        id: 'sudoku',
        name: 'Sudoku',
        description:
          'Logic-based number puzzle with full placement step recording and undo analysis.',
        category: 'Puzzle',
        component: SudokuGame,
        icon: SudokuIcon,
      },
      {
        id: 'ludo',
        name: 'Ludo',
        description:
          'Classic race-to-the-finish dice game. Advance 4 tokens home with move logs.',
        category: 'Classic',
        component: LudoGame,
        icon: LudoIcon,
      },
      {
        id: 'mahjong',
        name: 'Mahjong Solitaire',
        description:
          'Match pairs of free tiles to clear the board with step-by-step clear history.',
        category: 'Puzzle',
        component: MahjongGame,
        icon: MahjongIcon,
      },
      {
        id: 'chomp',
        name: 'Chomp',
        description:
          'Classic poisoned chocolate-bar strategy! Bite rectangles from the bar and force your opponent to eat the toxic corner.',
        category: 'Strategy',
        component: ChompGame,
        icon: ChompIcon,
      },
    ],
    []
  );

  const selectedGame = useMemo(
    () => GAMES.find((game) => game.id === selectedGameId),
    [selectedGameId, GAMES]
  );

  if (authStatus === 'loading') {
    return (
      <div className="min-h-screen bg-[#071122] text-slate-100 flex flex-col items-center justify-center gap-4 p-6">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 flex items-center justify-center font-black text-2xl shadow-lg animate-pulse">
          ♟
        </div>
        <p className="text-xs font-semibold text-slate-400 tracking-wide">
          Checking authorization & loading your profile...
        </p>
      </div>
    );
  }

  if (authStatus === 'unauthenticated' || authStatus === 'unverified') {
    return <AuthPage />;
  }

  const handleSelectGame = (gameId: GameId) => {
    clearActiveTournamentMatch();
    clearLastTournamentOutcome();
    setSelectedChallenge(null);
    setSelectedGameId(gameId);
  };

  const handleSelectChallenge = (challenge: DailyChallenge) => {
    setSelectedGameId(null);
    setSelectedChallenge(challenge);
  };

  const handleBackToLobby = () => {
    setSelectedGameId(null);
    setSelectedChallenge(null);
    setCurrentView('lobby');
  };

  const handleBackToChallenges = () => {
    setSelectedChallenge(null);
    setCurrentView('challenges');
  };

  const handleDeleteConfirm = () => {
    deleteAccount();
    setDeleteModalOpen(false);
    setCurrentView('lobby');
  };

  const handleLaunchTournamentMatch = (gameId: GameId) => {
    setSelectedChallenge(null);
    setCurrentView('tournaments');
    setSelectedGameId(gameId);
  };

  const handleReturnToTournaments = () => {
    clearActiveTournamentMatch();
    setSelectedGameId(null);
    setSelectedChallenge(null);
    setCurrentView('tournaments');
  };

  const renderContent = () => {
    if (selectedChallenge) {
      return (
        <DailyChallengeView
          challenge={selectedChallenge}
          onBack={handleBackToChallenges}
        />
      );
    }

    if (selectedGame) {
      const isActiveTourGame =
        activeTournamentMatch && activeTournamentMatch.tournament.gameId === selectedGame.id;
      const isOutcomeForCurrentGame = Boolean(
        lastTournamentOutcome &&
          currentView === 'tournaments' &&
          (!lastTournamentOutcome.gameId || lastTournamentOutcome.gameId === selectedGame.id)
      );

      return (
        <div className="flex flex-col gap-4">
          {isActiveTourGame && (
            <div
              style={{
                backgroundColor: 'var(--theme-surface-card)',
                borderColor: 'var(--theme-accent-primary)',
              }}
              className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="text-[var(--theme-text-primary)]">
                <span className="font-bold">{activeTournamentMatch.tournament.title}</span>
                <span className="text-[var(--theme-text-secondary)]">
                  {' '}· {activeTournamentMatch.roundLabel} vs {activeTournamentMatch.opponent.name} ({activeTournamentMatch.difficulty})
                </span>
              </div>
              <button
                type="button"
                onClick={handleReturnToTournaments}
                className="px-3 py-1.5 rounded-lg border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] font-semibold cursor-pointer"
              >
                Leave to Bracket
              </button>
            </div>
          )}
          {!isActiveTourGame && isOutcomeForCurrentGame && (
            <div
              style={{
                backgroundColor: 'var(--theme-surface-card)',
                borderColor: 'var(--theme-accent-primary)',
              }}
              className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="text-[var(--theme-text-primary)]">
                <span className="font-bold">
                  {lastTournamentOutcome?.isChampion
                    ? 'Tournament Champion!'
                    : lastTournamentOutcome?.result === 'win'
                    ? 'Bracket Victory Recorded'
                    : lastTournamentOutcome?.result === 'draw'
                    ? 'Draw Recorded — Replay Round'
                    : 'Match Complete — Bracket Updated'}
                </span>
                <span className="text-[var(--theme-text-secondary)]">
                  {' '}· +{lastTournamentOutcome?.coinsAwarded ?? 0} coins · +{lastTournamentOutcome?.xpAwarded ?? 0} XP
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {lastTournamentOutcome?.result === 'win' &&
                  !lastTournamentOutcome.isChampion &&
                  lastTournamentOutcome.nextMatch &&
                  lastTournamentOutcome.updatedEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        startTournamentMatch(
                          lastTournamentOutcome.nextMatch!,
                          lastTournamentOutcome.updatedEntry!
                        );
                        setTourMatchRemountKey((k) => k + 1);
                      }}
                      style={{
                        backgroundColor: 'var(--theme-accent-primary)',
                        color: '#020617',
                      }}
                      className="px-3.5 py-1.5 rounded-lg font-bold cursor-pointer"
                    >
                      Play Next Round ({lastTournamentOutcome.nextRoundLabel || lastTournamentOutcome.nextMatch.roundLabel})
                    </button>
                  )}
                <button
                  type="button"
                  onClick={handleReturnToTournaments}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--theme-border-hairline)] text-[var(--theme-text-primary)] hover:border-[var(--theme-accent-primary)] font-bold cursor-pointer"
                >
                  {lastTournamentOutcome?.isChampion || lastTournamentOutcome?.result === 'loss'
                    ? 'Other Tournaments'
                    : 'View Updated Bracket'}
                </button>
              </div>
            </div>
          )}
          {React.createElement(selectedGame.component, {
            key: `${selectedGame.id}-${tourMatchRemountKey}`,
            onBackToLobby:
              isActiveTourGame || isOutcomeForCurrentGame
                ? handleReturnToTournaments
                : handleBackToLobby,
            gameName: selectedGame.name,
            difficulty: isActiveTourGame ? activeTournamentMatch.difficulty : aiDifficulty,
          })}
        </div>
      );
    }

    switch (currentView) {
      case 'challenges':
        return (
          <ChallengesHub
            onSelectChallenge={handleSelectChallenge}
            onBackToLobby={handleBackToLobby}
            onOpenCoins={() => setCurrentView('coins')}
            onOpenStreak={() => setCurrentView('streak')}
            onOpenXp={() => setCurrentView('xp')}
          />
        );
      case 'streak':
        return (
          <StreakCalendarPage
            onBack={() => setCurrentView('challenges')}
            onSelectChallenge={handleSelectChallenge}
          />
        );
      case 'xp':
        return (
          <XpHistoryPage
            onBack={() => setCurrentView('challenges')}
            onOpenChallenges={() => setCurrentView('challenges')}
          />
        );
      case 'profile':
        return (
          <ProfilePage
            onBack={() => setCurrentView('lobby')}
            onDeleteRequest={() => setDeleteModalOpen(true)}
            onOpenCoins={() => setCurrentView('coins')}
            onOpenMatches={() => setCurrentView('matches')}
            initialTab={profileInitialTab}
          />
        );
      case 'coins':
        return (
          <CoinHistoryPage
            onBack={() => setCurrentView('lobby')}
            onOpenChallenges={() => setCurrentView('challenges')}
          />
        );
      case 'matches':
        return (
          <MatchHistoryPage
            onBack={() => setCurrentView('lobby')}
            onSelectGame={handleSelectGame}
          />
        );
      case 'friends':
        return (
          <FriendChallengeHub
            onBackToLobby={handleBackToLobby}
            initialRoomCode={pendingRoomCode}
            onClearInitialRoom={() => setPendingRoomCode(null)}
          />
        );
      case 'tournaments':
        return (
          <TournamentsHub
            onBackToLobby={handleBackToLobby}
            onLaunchMatch={handleLaunchTournamentMatch}
            onOpenCoins={() => setCurrentView('coins')}
          />
        );
      case 'leaderboard':
        return <Leaderboard onBack={() => setCurrentView('lobby')} />;
      case 'lobby':
      default:
        return (
          <GameLobby
            games={GAMES}
            onSelectGame={handleSelectGame}
            onOpenChallenges={() => setCurrentView('challenges')}
            onOpenTournaments={() => setCurrentView('tournaments')}
            onOpenFriends={() => setCurrentView('friends')}
            onSelectChallenge={handleSelectChallenge}
            onOpenMatches={() => setCurrentView('matches')}
            aiDifficulty={aiDifficulty}
            onSetAiDifficulty={handleSetAiDifficulty}
          />
        );
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--theme-bg-canvas, #0a192f)',
        color: 'var(--theme-text-primary, #f8fafc)',
      }}
      className="min-h-screen p-4 sm:p-6 md:p-8 flex flex-col items-center transition-colors duration-300"
      onClick={() => !userHasInteracted && setUserHasInteracted(true)}
    >
      {isAuthModalOpen && <AuthModal />}
      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Reset Game Data"
        message="Are you sure you want to permanently reset your profile progress and match history in the database? All recorded matches, stats, and earned badges will be cleared."
      />
      <Header
        currentView={currentView}
        setView={(v) => {
          clearActiveTournamentMatch();
          if (v !== 'tournaments') {
            clearLastTournamentOutcome();
          }
          setSelectedGameId(null);
          setSelectedChallenge(null);
          if (v === 'profile') setProfileInitialTab('profile');
          setCurrentView(v);
        }}
      />
      <main className="w-full max-w-5xl mt-20">
        {referralNotice && (
          <div className="mb-5 px-4 py-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-100 text-xs sm:text-sm font-medium flex items-center justify-between gap-3">
            <span>{referralNotice}</span>
            <button
              type="button"
              onClick={clearReferralNotice}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-xs font-semibold shrink-0 cursor-pointer transition-colors"
            >
              Dismiss
            </button>
          </div>
        )}
        {renderContent()}
      </main>
      <footer className="text-center text-slate-500 mt-12 text-xs flex flex-col gap-1 pb-4">
        <div>BoardBeacon · Classic Board Games & Daily Challenges with Move Replay</div>
        <div className="text-slate-600">
          Cloud-Synced Profiles, Verified Accounts & Tactical Leaderboards
        </div>
      </footer>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ThemeProvider>
          <AudioProvider>
            <AppContent />
          </AudioProvider>
        </ThemeProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
};

export default App;