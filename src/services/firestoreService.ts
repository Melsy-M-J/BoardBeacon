import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  limit,
  writeBatch,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AIDifficulty,
  Badge,
  GameId,
  LeaderboardPlayer,
  ThemeId,
  UserAccountDetails,
  UserProfile,
  UserStats,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';

const VALID_THEMES: ThemeId[] = [
  'classic-midnight',
  'neon-cyberpunk',
  'minimalist-paper',
  'walnut-woodcraft',
  'emerald-casino',
];

const VALID_DIFFICULTIES: AIDifficulty[] = ['Easy', 'Medium', 'Hard', 'Impossible'];

const ALL_GAME_IDS: GameId[] = [
  'tic-tac-toe',
  'connect-four',
  'checkers',
  'chess',
  'memory-game',
  'sudoku',
  'ludo',
  'snake-and-ladder',
  'mahjong',
];

export const DEFAULT_STATS: UserStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  gamesLost: 0,
  gamesDrawn: 0,
  winStreak: 0,
  bestStreak: 0,
};

function sanitizeStatsMap(s?: Partial<UserStats>): UserStats {
  return {
    gamesPlayed: Math.max(0, Number(s?.gamesPlayed) || 0),
    gamesWon: Math.max(0, Number(s?.gamesWon) || 0),
    gamesLost: Math.max(0, Number(s?.gamesLost) || 0),
    gamesDrawn: Math.max(0, Number(s?.gamesDrawn) || 0),
    winStreak: Math.max(0, Number(s?.winStreak) || 0),
    bestStreak: Math.max(0, Number(s?.bestStreak) || 0),
  };
}

function sanitizeAllGameStats(
  rawStats?: Partial<Record<GameId, UserStats>>
): Record<GameId, UserStats> {
  const result = {} as Record<GameId, UserStats>;
  for (const id of ALL_GAME_IDS) {
    result[id] = sanitizeStatsMap(rawStats?.[id]);
  }
  return result;
}

export function sanitizeUsername(name?: string | null, email?: string | null): string {
  const raw = (name || '').trim() || (email ? email.split('@')[0] : '') || 'Challenger';
  const cleaned = raw.slice(0, 32).trim();
  return cleaned.length >= 1 ? cleaned : 'Challenger';
}

function sanitizeAvatar(avatar?: string): string {
  const clean = (avatar || '🎲').trim().slice(0, 16);
  return clean.length >= 1 ? clean : '🎲';
}

function sanitizeTheme(theme?: ThemeId): ThemeId {
  return theme && VALID_THEMES.includes(theme) ? theme : 'classic-midnight';
}

function sanitizeDifficulty(diff?: AIDifficulty): AIDifficulty {
  return diff && VALID_DIFFICULTIES.includes(diff) ? diff : 'Medium';
}

function sanitizeBadge(b: Badge): Badge {
  return {
    id: String(b.id).slice(0, 64),
    name: String(b.name).slice(0, 64),
    description: String(b.description).slice(0, 256),
    icon: String(b.icon).slice(0, 16),
    rarity: b.rarity,
    ...(b.unlockedAt !== undefined ? { unlockedAt: Number(b.unlockedAt) } : {}),
  };
}

function sanitizeRecentGame(g: UserProfile['recentGames'][number]) {
  return {
    id: String(g.id).replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128),
    gameId: g.gameId,
    gameName: String(g.gameName).slice(0, 64),
    date: Number(g.date) || Date.now(),
    result: g.result,
    turns: Math.max(0, Number(g.turns) || 0),
    durationSeconds: Math.max(0, Number(g.durationSeconds) || 0),
    ...(g.difficulty && VALID_DIFFICULTIES.includes(g.difficulty)
      ? { difficulty: g.difficulty }
      : {}),
    ...(Array.isArray(g.moveHistorySummary)
      ? {
          moveHistorySummary: g.moveHistorySummary
            .slice(0, 300)
            .map((line) => String(line).slice(0, 256)),
        }
      : {}),
  };
}

export function buildDefaultUserProfile(
  uid: string,
  username: string,
  email?: string,
  authProvider: 'password' | 'google' = 'password'
): UserProfile {
  return {
    id: uid,
    username: sanitizeUsername(username, email),
    email: email || '',
    role: 'player',
    authProvider,
    emailVerified: true,
    avatar: '🎲',
    soundEnabled: true,
    theme: 'classic-midnight',
    aiDifficulty: 'Medium',
    seenGuideIds: [],
    points: 120,
    coins: 0,
    dailyStreak: 0,
    lastChallengeDate: '',
    loginStreak: 0,
    bestLoginStreak: 0,
    lastLoginDate: '',
    totalLoginDays: 0,
    completedChallengeIds: [],
    unlockedChallengeIds: [],
    unlockedBadges: [],
    globalStats: { ...DEFAULT_STATS },
    stats: sanitizeAllGameStats(),
    recentGames: [],
  };
}

function buildProgressFirestorePayload(uid: string, profile: UserProfile) {
  const payload: Record<string, unknown> = {
    uid,
    username: sanitizeUsername(profile.username, profile.email),
    avatar: sanitizeAvatar(profile.avatar),
    soundEnabled: Boolean(profile.soundEnabled),
    theme: sanitizeTheme(profile.theme),
    aiDifficulty: sanitizeDifficulty(profile.aiDifficulty),
    points: Math.max(0, Number(profile.points) || 0),
    coins: Math.max(0, Number(profile.coins) || 0),
    dailyStreak: Math.max(0, Number(profile.dailyStreak) || 0),
    lastChallengeDate: String(profile.lastChallengeDate || '').slice(0, 20),
    loginStreak: Math.max(0, Number(profile.loginStreak) || 0),
    bestLoginStreak: Math.max(0, Number(profile.bestLoginStreak) || 0),
    lastLoginDate: String(profile.lastLoginDate || '').slice(0, 20),
    totalLoginDays: Math.max(0, Number(profile.totalLoginDays) || 0),
    completedChallengeIds: (profile.completedChallengeIds || [])
      .slice(0, 500)
      .map((id) => String(id).slice(0, 128)),
    unlockedChallengeIds: (profile.unlockedChallengeIds || [])
      .slice(0, 500)
      .map((id) => String(id).slice(0, 128)),
    seenGuideIds: (profile.seenGuideIds || [])
      .slice(0, 30)
      .map((id) => String(id).slice(0, 64)),
    unlockedBadges: (profile.unlockedBadges || []).slice(0, 100).map(sanitizeBadge),
    stats: sanitizeAllGameStats(profile.stats),
    globalStats: sanitizeStatsMap(profile.globalStats),
    recentGames: (profile.recentGames || []).slice(0, 20).map(sanitizeRecentGame),
    updatedAt: serverTimestamp(),
  };

  if (profile.lastLoginBonus && profile.lastLoginBonus.date) {
    payload.lastLoginBonus = {
      date: String(profile.lastLoginBonus.date).slice(0, 20),
      pointsAwarded: Math.max(0, Number(profile.lastLoginBonus.pointsAwarded) || 0),
      streakDay: Math.max(0, Number(profile.lastLoginBonus.streakDay) || 0),
    };
  }

  return payload;
}

function buildLeaderboardPayload(uid: string, profile: UserProfile) {
  return {
    uid,
    username: sanitizeUsername(profile.username, profile.email),
    avatar: sanitizeAvatar(profile.avatar),
    points: Math.max(0, Number(profile.points) || 0),
    gamesPlayed: Math.max(0, Number(profile.globalStats?.gamesPlayed) || 0),
    gamesWon: Math.max(0, Number(profile.globalStats?.gamesWon) || 0),
    bestStreak: Math.max(0, Number(profile.globalStats?.bestStreak) || 0),
    isPublic: true,
    updatedAt: serverTimestamp(),
  };
}

function hydrateProfileFromDoc(
  uid: string,
  data: Record<string, any>,
  firebaseUser: User,
  authProvider: 'password' | 'google'
): UserProfile {
  return {
    id: uid,
    username: sanitizeUsername(data.username || firebaseUser.displayName, firebaseUser.email),
    email: firebaseUser.email || '',
    role: 'player',
    authProvider,
    emailVerified: firebaseUser.emailVerified,
    avatar: sanitizeAvatar(data.avatar),
    soundEnabled: data.soundEnabled !== undefined ? Boolean(data.soundEnabled) : true,
    theme: sanitizeTheme(data.theme),
    aiDifficulty: sanitizeDifficulty(data.aiDifficulty),
    seenGuideIds: Array.isArray(data.seenGuideIds) ? data.seenGuideIds : [],
    points: Number(data.points) || 0,
    coins: Math.max(0, Number(data.coins) || 0),
    dailyStreak: data.dailyStreak !== undefined ? Math.max(0, Number(data.dailyStreak) || 0) : 0,
    lastChallengeDate: data.lastChallengeDate || '',
    loginStreak: Number(data.loginStreak) || 0,
    bestLoginStreak: Number(data.bestLoginStreak) || 0,
    lastLoginDate: data.lastLoginDate || '',
    totalLoginDays: Number(data.totalLoginDays) || 0,
    ...(data.lastLoginBonus ? { lastLoginBonus: data.lastLoginBonus } : {}),
    completedChallengeIds: Array.isArray(data.completedChallengeIds)
      ? data.completedChallengeIds
      : [],
    unlockedChallengeIds: Array.isArray(data.unlockedChallengeIds)
      ? data.unlockedChallengeIds
      : [],
    unlockedBadges: Array.isArray(data.unlockedBadges) ? data.unlockedBadges : [],
    stats: sanitizeAllGameStats(data.stats),
    globalStats: sanitizeStatsMap(data.globalStats),
    recentGames: Array.isArray(data.recentGames) ? data.recentGames : [],
  };
}

export async function ensureUserDocuments(
  firebaseUser: User,
  options?: { preferredUsername?: string; authProvider?: 'password' | 'google' }
): Promise<{ profile: UserProfile; accountDetails: UserAccountDetails }> {
  const uid = firebaseUser.uid;
  const providerId = firebaseUser.providerData?.[0]?.providerId;
  const authProvider: 'password' | 'google' =
    options?.authProvider || (providerId === 'google.com' ? 'google' : 'password');

  const anchorRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'account');
  const progressRef = doc(db, 'users', uid, 'progress', 'state');
  const leaderboardRef = doc(db, 'leaderboard', uid);

  let anchorSnap;
  let privateSnap;
  let progressSnap;
  let leaderboardSnap;

  try {
    [anchorSnap, privateSnap, progressSnap, leaderboardSnap] = await Promise.all([
      getDoc(anchorRef),
      getDoc(privateRef),
      getDoc(progressRef),
      getDoc(leaderboardRef),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (anchorSnap.exists() && privateSnap.exists() && progressSnap.exists()) {
    const progressData = progressSnap.data() as Record<string, any>;
    const profile = hydrateProfileFromDoc(
      uid,
      progressData,
      firebaseUser,
      authProvider
    );

    if (
      progressData.coins === undefined ||
      !Array.isArray(progressData.unlockedChallengeIds)
    ) {
      await saveUserProgress(uid, profile);
    }

    const privateData = privateSnap.data() as Record<string, any>;
    if (
      privateData.emailVerified !== firebaseUser.emailVerified ||
      privateData.email !== (firebaseUser.email || '')
    ) {
      const batch = writeBatch(db);
      batch.update(privateRef, {
        email: (firebaseUser.email || privateData.email || '').slice(0, 254),
        emailVerified: Boolean(firebaseUser.emailVerified),
        updatedAt: serverTimestamp(),
      });
      if (!leaderboardSnap.exists()) {
        batch.set(leaderboardRef, buildLeaderboardPayload(uid, profile));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/account`);
      }
    } else if (!leaderboardSnap.exists()) {
      try {
        const batch = writeBatch(db);
        batch.set(leaderboardRef, buildLeaderboardPayload(uid, profile));
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `leaderboard/${uid}`);
      }
    }

    return {
      profile,
      accountDetails: {
        uid,
        email: firebaseUser.email || privateData.email || '',
        role: 'player',
        authProvider,
        emailVerified: firebaseUser.emailVerified,
      },
    };
  }

  // First time initialization in Firestore — atomic batch
  const initialName = sanitizeUsername(
    options?.preferredUsername || firebaseUser.displayName,
    firebaseUser.email
  );
  const freshProfile = buildDefaultUserProfile(
    uid,
    initialName,
    firebaseUser.email || '',
    authProvider
  );

  const batch = writeBatch(db);
  if (!anchorSnap.exists()) {
    batch.set(anchorRef, {
      uid,
      role: 'player',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  if (!privateSnap.exists()) {
    batch.set(privateRef, {
      uid,
      email: (firebaseUser.email || 'player@boardbeacon.app').slice(0, 254),
      authProvider,
      emailVerified: Boolean(firebaseUser.emailVerified),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  if (!progressSnap.exists()) {
    batch.set(progressRef, buildProgressFirestorePayload(uid, freshProfile));
  }
  if (!leaderboardSnap.exists()) {
    batch.set(leaderboardRef, buildLeaderboardPayload(uid, freshProfile));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  return {
    profile: freshProfile,
    accountDetails: {
      uid,
      email: firebaseUser.email || '',
      role: 'player',
      authProvider,
      emailVerified: firebaseUser.emailVerified,
    },
  };
}

export function subscribeToUserProgress(
  firebaseUser: User,
  authProvider: 'password' | 'google',
  onUpdate: (profile: UserProfile) => void
): Unsubscribe {
  const uid = firebaseUser.uid;
  const path = `users/${uid}/progress/state`;
  const progressRef = doc(db, 'users', uid, 'progress', 'state');

  return onSnapshot(
    progressRef,
    (snap) => {
      if (snap.exists()) {
        onUpdate(
          hydrateProfileFromDoc(uid, snap.data() as Record<string, any>, firebaseUser, authProvider)
        );
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function updateUserPreferences(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      'username' | 'avatar' | 'soundEnabled' | 'theme' | 'aiDifficulty' | 'seenGuideIds'
    >
  >,
  profileForLeaderboard?: UserProfile
): Promise<void> {
  const progressRef = doc(db, 'users', uid, 'progress', 'state');
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.username !== undefined) {
    cleanPatch.username = sanitizeUsername(patch.username);
  }
  if (patch.avatar !== undefined) {
    cleanPatch.avatar = sanitizeAvatar(patch.avatar);
  }
  if (patch.soundEnabled !== undefined) {
    cleanPatch.soundEnabled = Boolean(patch.soundEnabled);
  }
  if (patch.theme !== undefined) {
    cleanPatch.theme = sanitizeTheme(patch.theme);
  }
  if (patch.aiDifficulty !== undefined) {
    cleanPatch.aiDifficulty = sanitizeDifficulty(patch.aiDifficulty);
  }
  if (patch.seenGuideIds !== undefined) {
    cleanPatch.seenGuideIds = patch.seenGuideIds.slice(0, 30).map((id) => String(id).slice(0, 64));
  }

  const batch = writeBatch(db);
  batch.update(progressRef, cleanPatch);

  if ((patch.username !== undefined || patch.avatar !== undefined) && profileForLeaderboard) {
    const leaderboardRef = doc(db, 'leaderboard', uid);
    batch.update(leaderboardRef, {
      username: sanitizeUsername(patch.username ?? profileForLeaderboard.username),
      avatar: sanitizeAvatar(patch.avatar ?? profileForLeaderboard.avatar),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
  }
}

export async function saveUserProgress(uid: string, profile: UserProfile): Promise<void> {
  const progressRef = doc(db, 'users', uid, 'progress', 'state');
  const leaderboardRef = doc(db, 'leaderboard', uid);

  const fullPayload = buildProgressFirestorePayload(uid, profile);
  // Only update Action 2 progress keys so affectedKeys().hasOnly() strictly passes
  const progressUpdate: Record<string, unknown> = {
    points: fullPayload.points,
    coins: fullPayload.coins,
    dailyStreak: fullPayload.dailyStreak,
    lastChallengeDate: fullPayload.lastChallengeDate,
    loginStreak: fullPayload.loginStreak,
    bestLoginStreak: fullPayload.bestLoginStreak,
    lastLoginDate: fullPayload.lastLoginDate,
    totalLoginDays: fullPayload.totalLoginDays,
    completedChallengeIds: fullPayload.completedChallengeIds,
    unlockedChallengeIds: fullPayload.unlockedChallengeIds,
    seenGuideIds: fullPayload.seenGuideIds,
    unlockedBadges: fullPayload.unlockedBadges,
    stats: fullPayload.stats,
    globalStats: fullPayload.globalStats,
    recentGames: fullPayload.recentGames,
    updatedAt: serverTimestamp(),
  };
  if (fullPayload.lastLoginBonus) {
    progressUpdate.lastLoginBonus = fullPayload.lastLoginBonus;
  }

  const batch = writeBatch(db);
  batch.update(progressRef, progressUpdate);
  batch.update(leaderboardRef, buildLeaderboardPayload(uid, profile));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
  }
}

export async function recordMatchToDatabase(
  uid: string,
  match: UserProfile['recentGames'][number],
  updatedProfile: UserProfile
): Promise<void> {
  const cleanMatchId = String(match.id).replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const matchRef = doc(db, 'users', uid, 'matches', cleanMatchId);
  const progressRef = doc(db, 'users', uid, 'progress', 'state');
  const leaderboardRef = doc(db, 'leaderboard', uid);

  const matchPayload: Record<string, unknown> = {
    id: cleanMatchId,
    uid,
    gameId: String(match.gameId).slice(0, 32),
    gameName: String(match.gameName).slice(0, 64),
    result: match.result,
    turns: Math.max(0, Number(match.turns) || 0),
    durationSeconds: Math.max(0, Number(match.durationSeconds) || 0),
    moveHistorySummary: (match.moveHistorySummary || [])
      .slice(0, 300)
      .map((m) => String(m).slice(0, 256)),
    playedAt: Number(match.date) || Date.now(),
    createdAt: serverTimestamp(),
  };
  if (match.difficulty && VALID_DIFFICULTIES.includes(match.difficulty)) {
    matchPayload.difficulty = match.difficulty;
  }

  const fullPayload = buildProgressFirestorePayload(uid, updatedProfile);
  const progressUpdate: Record<string, unknown> = {
    points: fullPayload.points,
    coins: fullPayload.coins,
    dailyStreak: fullPayload.dailyStreak,
    lastChallengeDate: fullPayload.lastChallengeDate,
    loginStreak: fullPayload.loginStreak,
    bestLoginStreak: fullPayload.bestLoginStreak,
    lastLoginDate: fullPayload.lastLoginDate,
    totalLoginDays: fullPayload.totalLoginDays,
    completedChallengeIds: fullPayload.completedChallengeIds,
    unlockedChallengeIds: fullPayload.unlockedChallengeIds,
    seenGuideIds: fullPayload.seenGuideIds,
    unlockedBadges: fullPayload.unlockedBadges,
    stats: fullPayload.stats,
    globalStats: fullPayload.globalStats,
    recentGames: fullPayload.recentGames,
    updatedAt: serverTimestamp(),
  };
  if (fullPayload.lastLoginBonus) {
    progressUpdate.lastLoginBonus = fullPayload.lastLoginBonus;
  }

  const batch = writeBatch(db);
  batch.set(matchRef, matchPayload);
  batch.update(progressRef, progressUpdate);
  batch.update(leaderboardRef, buildLeaderboardPayload(uid, updatedProfile));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/matches/${cleanMatchId}`);
  }
}

export async function resetUserProgressInDatabase(
  uid: string,
  freshProfile: UserProfile
): Promise<void> {
  const progressRef = doc(db, 'users', uid, 'progress', 'state');
  const leaderboardRef = doc(db, 'leaderboard', uid);
  const matchesCol = collection(db, 'users', uid, 'matches');

  try {
    const matchesSnap = await getDocs(query(matchesCol, where('uid', '==', uid), limit(100)));
    const batch = writeBatch(db);
    matchesSnap.forEach((d) => batch.delete(d.ref));

    const fullPayload = buildProgressFirestorePayload(uid, freshProfile);
    const resetUpdate: Record<string, unknown> = {
      points: fullPayload.points,
      coins: fullPayload.coins,
      dailyStreak: fullPayload.dailyStreak,
      lastChallengeDate: fullPayload.lastChallengeDate,
      loginStreak: fullPayload.loginStreak,
      bestLoginStreak: fullPayload.bestLoginStreak,
      lastLoginDate: fullPayload.lastLoginDate,
      totalLoginDays: fullPayload.totalLoginDays,
      completedChallengeIds: fullPayload.completedChallengeIds,
      unlockedChallengeIds: fullPayload.unlockedChallengeIds,
      seenGuideIds: fullPayload.seenGuideIds,
      unlockedBadges: fullPayload.unlockedBadges,
      stats: fullPayload.stats,
      globalStats: fullPayload.globalStats,
      recentGames: fullPayload.recentGames,
      theme: fullPayload.theme,
      soundEnabled: fullPayload.soundEnabled,
      aiDifficulty: fullPayload.aiDifficulty,
      updatedAt: serverTimestamp(),
    };
    if (fullPayload.lastLoginBonus) {
      resetUpdate.lastLoginBonus = fullPayload.lastLoginBonus;
    }

    batch.update(progressRef, resetUpdate);
    batch.update(leaderboardRef, buildLeaderboardPayload(uid, freshProfile));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/progress/state`);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardPlayer[]> {
  const q = query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(50));
  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        username: String(data.username || 'Player'),
        avatar: String(data.avatar || '🎲'),
        points: Number(data.points) || 0,
        gamesPlayed: Number(data.gamesPlayed) || 0,
        gamesWon: Number(data.gamesWon) || 0,
        bestStreak: Number(data.bestStreak) || 0,
        isPublic: Boolean(data.isPublic),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}
