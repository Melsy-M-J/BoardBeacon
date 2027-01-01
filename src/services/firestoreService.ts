import {
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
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
  CoinTransaction,
  GameId,
  LeaderboardPlayer,
  MatchHistoryEntry,
  ThemeId,
  UserAccountDetails,
  UserProfile,
  UserStats,
  XpTransaction,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

const VALID_THEMES: ThemeId[] = [
  'classic-midnight',
  'neon-cyberpunk',
  'minimalist-paper',
  'walnut-woodcraft',
  'emerald-casino',
  'obsidian-gold',
  'arctic-frost',
  'sakura-dusk',
];

const VALID_DIFFICULTIES: AIDifficulty[] = ['Easy', 'Medium', 'Hard', 'Impossible'];

const REQUIRED_PROGRESS_KEYS = [
  'uid',
  'username',
  'avatar',
  'soundEnabled',
  'theme',
  'aiDifficulty',
  'points',
  'coins',
  'dailyStreak',
  'bestDailyStreak',
  'lastChallengeDate',
  'streakActivityDates',
  'loginStreak',
  'bestLoginStreak',
  'lastLoginDate',
  'totalLoginDays',
  'completedChallengeIds',
  'unlockedChallengeIds',
  'coinTransactions',
  'xpTransactions',
  'seenGuideIds',
  'unlockedBadges',
  'stats',
  'globalStats',
  'recentGames',
  'updatedAt',
] as const;

const ALLOWED_PROGRESS_KEYS = new Set<string>([
  ...REQUIRED_PROGRESS_KEYS,
  'lastLoginBonus',
  'ownedThemes',
  'ownedAvatars',
  'streakFreezes',
  'hintTokens',
  'tournamentBoosts',
]);

const REQUIRED_LEADERBOARD_KEYS = [
  'uid',
  'username',
  'avatar',
  'points',
  'gamesPlayed',
  'gamesWon',
  'bestStreak',
  'isPublic',
  'updatedAt',
] as const;

const ALLOWED_LEADERBOARD_KEYS = new Set<string>(REQUIRED_LEADERBOARD_KEYS);

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function isNotFoundError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  return code === 'not-found' || msg.includes('No document to update');
}

function diagnoseProgressPayloadForRules(uid: string, data: Record<string, unknown>): string[] {
  const fails: string[] = [];
  const req = [
    'uid', 'username', 'avatar', 'soundEnabled', 'theme', 'aiDifficulty',
    'points', 'coins', 'dailyStreak', 'bestDailyStreak', 'lastChallengeDate', 'streakActivityDates',
    'loginStreak', 'bestLoginStreak', 'lastLoginDate', 'totalLoginDays',
    'completedChallengeIds', 'unlockedChallengeIds', 'coinTransactions', 'xpTransactions',
    'seenGuideIds', 'unlockedBadges', 'stats', 'globalStats', 'recentGames', 'updatedAt',
  ];
  const allowed = new Set([
    ...req,
    'lastLoginBonus',
    'ownedThemes',
    'ownedAvatars',
    'streakFreezes',
    'hintTokens',
    'tournamentBoosts',
  ]);
  const keys = Object.keys(data);
  const missing = req.filter((k) => !(k in data));
  const extra = keys.filter((k) => !allowed.has(k));
  if (missing.length) fails.push(`missing:${missing.join(',')}`);
  if (extra.length) fails.push(`extra:${extra.join(',')}`);
  if (typeof data.uid !== 'string' || !/^[a-zA-Z0-9_\-]+$/.test(data.uid) || data.uid !== uid) fails.push('uid');
  if (typeof data.username !== 'string' || data.username.length < 1 || data.username.length > 32) fails.push(`username(${String(data.username).length})`);
  if (typeof data.avatar !== 'string' || data.avatar.length < 1 || data.avatar.length > 16) fails.push(`avatar(${String(data.avatar).length})`);
  if (typeof data.soundEnabled !== 'boolean') fails.push('soundEnabled');
  if (!VALID_THEMES.includes(data.theme as ThemeId)) fails.push(`theme(${String(data.theme)})`);
  if (!VALID_DIFFICULTIES.includes(data.aiDifficulty as AIDifficulty)) fails.push(`aiDifficulty(${String(data.aiDifficulty)})`);
  for (const nf of ['points', 'coins', 'dailyStreak', 'bestDailyStreak', 'loginStreak', 'bestLoginStreak', 'totalLoginDays']) {
    const v = data[nf];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) fails.push(`${nf}(${String(v)})`);
  }
  if (typeof data.lastChallengeDate !== 'string' || data.lastChallengeDate.length > 20) fails.push('lastChallengeDate');
  if (typeof data.lastLoginDate !== 'string' || data.lastLoginDate.length > 20) fails.push('lastLoginDate');
  const sad = data.streakActivityDates;
  if (!Array.isArray(sad) || sad.length > 365 || (sad.length > 0 && (typeof sad[0] !== 'string' || sad[0].length > 20))) fails.push('streakActivityDates');
  const isPlainObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  const isTimestampLike = (v: unknown): boolean =>
    isPlainObject(v) && (typeof v.toMillis === 'function' || typeof v.seconds === 'number');
  if (!isTimestampLike(data.updatedAt)) fails.push('updatedAt');
  const bRaw = data.lastLoginBonus;
  if ('lastLoginBonus' in data) {
    const b = isPlainObject(bRaw) ? bRaw : null;
    const bk = b ? Object.keys(b) : [];
    const expectedBKeys = ['date', 'pointsAwarded', 'streakDay'];
    const hasExactBKeys =
      bk.length === 3 && expectedBKeys.every((k) => k in b!) && bk.every((k) => expectedBKeys.includes(k));
    if (
      !b ||
      !hasExactBKeys ||
      typeof b.date !== 'string' ||
      b.date.length > 20 ||
      typeof b.pointsAwarded !== 'number' ||
      !Number.isFinite(b.pointsAwarded) ||
      b.pointsAwarded < 0 ||
      typeof b.streakDay !== 'number' ||
      !Number.isFinite(b.streakDay) ||
      b.streakDay < 0
    ) {
      fails.push('lastLoginBonus');
    }
  }
  const cTx = data.coinTransactions as Array<Record<string, unknown>>;
  if (!Array.isArray(cTx) || cTx.length > 200) fails.push('coinTxArr');
  else if (cTx.length > 0) {
    const c = isPlainObject(cTx[0]) ? cTx[0] : null;
    const ck = c && typeof c === 'object' ? Object.keys(c) : [];
    const expectedCKeys = ['id', 'type', 'amount', 'reason', 'category', 'timestamp'];
    const hasExactCKeys = ck.length === 6 && expectedCKeys.every((k) => k in c) && ck.every((k) => expectedCKeys.includes(k));
    if (
      !c ||
      typeof c !== 'object' ||
      !hasExactCKeys ||
      typeof c.id !== 'string' ||
      c.id.length < 1 ||
      c.id.length > 128 ||
      (c.type !== 'credit' && c.type !== 'debit') ||
      typeof c.amount !== 'number' ||
      !Number.isFinite(c.amount) ||
      c.amount <= 0 ||
      typeof c.reason !== 'string' ||
      c.reason.length < 1 ||
      c.reason.length > 200 ||
      !['challenge', 'badge', 'archive_unlock', 'referral', 'tournament', 'shop_purchase'].includes(String(c.category)) ||
      typeof c.timestamp !== 'number' ||
      !Number.isFinite(c.timestamp) ||
      c.timestamp <= 0
    ) {
      fails.push('coinTx[0]');
    }
  }
  const xTx = data.xpTransactions as Array<Record<string, unknown>>;
  if (!Array.isArray(xTx) || xTx.length > 200) fails.push('xpTxArr');
  else if (xTx.length > 0) {
    const x = isPlainObject(xTx[0]) ? xTx[0] : null;
    const xk = x ? Object.keys(x) : [];
    const expectedXKeys = ['id', 'amount', 'reason', 'category', 'timestamp'];
    const hasExactXKeys = xk.length === 5 && expectedXKeys.every((k) => k in x!) && xk.every((k) => expectedXKeys.includes(k));
    if (
      !x ||
      !hasExactXKeys ||
      typeof x.id !== 'string' ||
      x.id.length < 1 ||
      x.id.length > 128 ||
      typeof x.amount !== 'number' ||
      !Number.isFinite(x.amount) ||
      x.amount <= 0 ||
      typeof x.reason !== 'string' ||
      x.reason.length < 1 ||
      x.reason.length > 200 ||
      !['challenge', 'daily_login', 'welcome_bonus', 'match', 'tournament'].includes(String(x.category)) ||
      typeof x.timestamp !== 'number' ||
      !Number.isFinite(x.timestamp) ||
      x.timestamp <= 0
    ) {
      fails.push('xpTx[0]');
    }
  }
  const badges = data.unlockedBadges as Array<Record<string, unknown>>;
  if (
    !Array.isArray(badges) ||
    badges.length > 100 ||
    (badges.length > 0 && (!isPlainObject(badges[0]) || typeof badges[0].id !== 'string' || badges[0].id.length < 1 || badges[0].id.length > 64))
  ) {
    fails.push('unlockedBadges');
  }
  for (const [arrName, maxLen, itemMax] of [
    ['completedChallengeIds', 500, 128],
    ['unlockedChallengeIds', 500, 128],
    ['seenGuideIds', 30, 64],
  ] as const) {
    const arr = data[arrName];
    if (!Array.isArray(arr) || arr.length > maxLen || (arr.length > 0 && (typeof arr[0] !== 'string' || arr[0].length > itemMax))) {
      fails.push(arrName);
    }
  }
  const games = data.recentGames as Array<Record<string, unknown>>;
  if (
    !Array.isArray(games) ||
    games.length > 20 ||
    (games.length > 0 && (!isPlainObject(games[0]) || typeof games[0].id !== 'string' || games[0].id.length < 1 || games[0].id.length > 128))
  ) {
    fails.push('recentGames');
  }
  const stats = data.stats;
  if (!isPlainObject(stats) || Object.keys(stats).length > 15) fails.push('stats');
  const gs = data.globalStats;
  const expectedGsKeys = ['gamesPlayed', 'gamesWon', 'gamesLost', 'gamesDrawn', 'winStreak', 'bestStreak'];
  if (
    !isPlainObject(gs) ||
    Object.keys(gs).length !== 6 ||
    expectedGsKeys.some((k) => typeof gs[k] !== 'number' || !Number.isFinite(gs[k] as number) || (gs[k] as number) < 0)
  ) {
    fails.push('globalStats');
  }
  if ('ownedThemes' in data) {
    const ot = data.ownedThemes;
    if (!Array.isArray(ot) || ot.length > 20 || (ot.length > 0 && (typeof ot[0] !== 'string' || ot[0].length > 32))) {
      fails.push('ownedThemes');
    }
  }
  if ('ownedAvatars' in data) {
    const oa = data.ownedAvatars;
    if (!Array.isArray(oa) || oa.length > 30 || (oa.length > 0 && (typeof oa[0] !== 'string' || oa[0].length > 16))) {
      fails.push('ownedAvatars');
    }
  }
  for (const sf of ['streakFreezes', 'hintTokens', 'tournamentBoosts'] as const) {
    if (sf in data) {
      const v = data[sf];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 999) {
        fails.push(`${sf}(${String(v)})`);
      }
    }
  }
  return fails;
}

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
  'catan',
  'chomp',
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

function sanitizeCoinTransaction(tx: Partial<CoinTransaction>): CoinTransaction {
  const validCategory =
    tx.category === 'challenge' ||
    tx.category === 'badge' ||
    tx.category === 'archive_unlock' ||
    tx.category === 'referral' ||
    tx.category === 'tournament' ||
    tx.category === 'shop_purchase'
      ? tx.category
      : 'challenge';
  return {
    id: String(tx.id || `coin_${Date.now()}`).slice(0, 128),
    type: tx.type === 'debit' ? 'debit' : 'credit',
    amount: Math.max(1, Number(tx.amount) || 1),
    reason: String(tx.reason || 'Coin adjustment').trim().slice(0, 200) || 'Coin adjustment',
    category: validCategory,
    timestamp: Math.max(1, Number(tx.timestamp) || Date.now()),
  };
}

function sanitizeXpTransaction(tx: Partial<XpTransaction>): XpTransaction {
  const validCategory: XpTransaction['category'] =
    tx.category === 'challenge' ||
    tx.category === 'daily_login' ||
    tx.category === 'welcome_bonus' ||
    tx.category === 'match' ||
    tx.category === 'tournament'
      ? tx.category
      : 'challenge';
  return {
    id: String(tx.id || `xp_${Date.now()}`).slice(0, 128),
    amount: Math.max(1, Number(tx.amount) || 1),
    reason: String(tx.reason || 'XP Reward').trim().slice(0, 200) || 'XP Reward',
    category: validCategory,
    timestamp: Math.max(1, Number(tx.timestamp) || Date.now()),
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
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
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
    points: 0,
    coins: 0,
    dailyStreak: 0,
    bestDailyStreak: 0,
    lastChallengeDate: '',
    streakActivityDates: [],
    loginStreak: 0,
    bestLoginStreak: 0,
    lastLoginDate: todayStr,
    totalLoginDays: 0,
    completedChallengeIds: [],
    unlockedChallengeIds: [],
    coinTransactions: [],
    xpTransactions: [],
    unlockedBadges: [],
    globalStats: { ...DEFAULT_STATS },
    stats: sanitizeAllGameStats(),
    recentGames: [],
    ownedThemes: [],
    ownedAvatars: [],
    streakFreezes: 0,
    hintTokens: 0,
    tournamentBoosts: 0,
  };
}

function buildProgressFirestorePayload(uid: string, profile: UserProfile) {
  const unifiedDailyStreak = Math.max(0, Number(profile.dailyStreak) || 0);
  const unifiedBestDailyStreak = Math.max(
    0,
    Number(profile.bestDailyStreak) || 0,
    unifiedDailyStreak
  );
  const payload: Record<string, unknown> = {
    uid,
    username: sanitizeUsername(profile.username, profile.email),
    avatar: sanitizeAvatar(profile.avatar),
    soundEnabled: Boolean(profile.soundEnabled),
    theme: sanitizeTheme(profile.theme),
    aiDifficulty: sanitizeDifficulty(profile.aiDifficulty),
    points: Math.max(0, Number(profile.points) || 0),
    coins: Math.max(0, Number(profile.coins) || 0),
    dailyStreak: unifiedDailyStreak,
    bestDailyStreak: unifiedBestDailyStreak,
    lastChallengeDate: String(profile.lastChallengeDate || '').slice(0, 20),
    streakActivityDates: (profile.streakActivityDates || [])
      .map((d) => String(d).trim().slice(0, 20))
      .filter(Boolean)
      .slice(0, 365),
    loginStreak: unifiedDailyStreak,
    bestLoginStreak: unifiedBestDailyStreak,
    lastLoginDate: String(profile.lastLoginDate || '').slice(0, 20),
    totalLoginDays: Math.max(0, Number(profile.totalLoginDays) || 0),
    completedChallengeIds: (profile.completedChallengeIds || [])
      .slice(0, 500)
      .map((id) => String(id).slice(0, 128)),
    unlockedChallengeIds: (profile.unlockedChallengeIds || [])
      .slice(0, 500)
      .map((id) => String(id).slice(0, 128)),
    coinTransactions: (profile.coinTransactions || [])
      .slice(0, 200)
      .map(sanitizeCoinTransaction),
    xpTransactions: (profile.xpTransactions || [])
      .slice(0, 200)
      .map(sanitizeXpTransaction),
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

  payload.ownedThemes = (profile.ownedThemes || [])
    .filter((t) => VALID_THEMES.includes(t))
    .slice(0, 20);
  payload.ownedAvatars = (profile.ownedAvatars || [])
    .map((a) => String(a).trim().slice(0, 16))
    .filter(Boolean)
    .slice(0, 30);
  payload.streakFreezes = Math.max(0, Math.min(999, Math.round(Number(profile.streakFreezes) || 0)));
  payload.hintTokens = Math.max(0, Math.min(999, Math.round(Number(profile.hintTokens) || 0)));
  payload.tournamentBoosts = Math.max(0, Math.min(999, Math.round(Number(profile.tournamentBoosts) || 0)));

  return payload;
}

function buildLeaderboardPayload(uid: string, profile: UserProfile) {
  const bestDailyStreak = Math.max(
    0,
    Number(profile.bestDailyStreak) || 0,
    Number(profile.dailyStreak) || 0
  );
  return {
    uid,
    username: sanitizeUsername(profile.username, profile.email),
    avatar: sanitizeAvatar(profile.avatar),
    points: Math.max(0, Number(profile.points) || 0),
    gamesPlayed: Math.max(0, Number(profile.globalStats?.gamesPlayed) || 0),
    gamesWon: Math.max(0, Number(profile.globalStats?.gamesWon) || 0),
    bestStreak: bestDailyStreak,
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
    bestDailyStreak: Math.max(
      0,
      Number(data.bestDailyStreak) || 0,
      Number(data.dailyStreak) || 0
    ),
    lastChallengeDate: data.lastChallengeDate || '',
    streakActivityDates: Array.isArray(data.streakActivityDates)
      ? data.streakActivityDates.map((d: unknown) => String(d).slice(0, 20)).slice(0, 365)
      : [],
    loginStreak: data.dailyStreak !== undefined ? Math.max(0, Number(data.dailyStreak) || 0) : 0,
    bestLoginStreak: Math.max(
      0,
      Number(data.bestDailyStreak) || 0,
      Number(data.dailyStreak) || 0
    ),
    lastLoginDate: data.lastLoginDate || '',
    totalLoginDays: Number(data.totalLoginDays) || 0,
    ...(data.lastLoginBonus ? { lastLoginBonus: data.lastLoginBonus } : {}),
    completedChallengeIds: Array.isArray(data.completedChallengeIds)
      ? data.completedChallengeIds
      : [],
    unlockedChallengeIds: Array.isArray(data.unlockedChallengeIds)
      ? data.unlockedChallengeIds
      : [],
    coinTransactions: Array.isArray(data.coinTransactions)
      ? data.coinTransactions.slice(0, 200).map(sanitizeCoinTransaction)
      : [],
    xpTransactions: Array.isArray(data.xpTransactions)
      ? data.xpTransactions.slice(0, 200).map(sanitizeXpTransaction)
      : [],
    unlockedBadges: Array.isArray(data.unlockedBadges) ? data.unlockedBadges : [],
    stats: sanitizeAllGameStats(data.stats),
    globalStats: sanitizeStatsMap(data.globalStats),
    recentGames: Array.isArray(data.recentGames) ? data.recentGames : [],
    ownedThemes: Array.isArray(data.ownedThemes)
      ? data.ownedThemes.filter((t: unknown) => VALID_THEMES.includes(t as ThemeId)).slice(0, 20)
      : [],
    ownedAvatars: Array.isArray(data.ownedAvatars)
      ? data.ownedAvatars.map((a: unknown) => String(a).trim().slice(0, 16)).filter(Boolean).slice(0, 30)
      : [],
    streakFreezes: Math.max(0, Math.min(999, Math.round(Number(data.streakFreezes) || 0))),
    hintTokens: Math.max(0, Math.min(999, Math.round(Number(data.hintTokens) || 0))),
    tournamentBoosts: Math.max(0, Math.min(999, Math.round(Number(data.tournamentBoosts) || 0))),
  };
}

export async function ensureUserDocuments(
  firebaseUser: User,
  options?: { preferredUsername?: string; authProvider?: 'password' | 'google' }
): Promise<{ profile: UserProfile; accountDetails: UserAccountDetails; isNewUser: boolean }> {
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
    const anchorData = anchorSnap.data() as Record<string, any>;
    const anchorKeys = Object.keys(anchorData);
    const anchorNeedsReplace =
      anchorData.uid !== uid ||
      anchorData.role !== 'player' ||
      anchorKeys.some((k) => !['uid', 'role', 'createdAt', 'updatedAt'].includes(k));
    if (anchorNeedsReplace) {
      try {
        await deleteDoc(anchorRef);
        await setDoc(anchorRef, {
          uid,
          role: 'player',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }
    }

    const progressData = progressSnap.data() as Record<string, any>;
    const profile = hydrateProfileFromDoc(
      uid,
      progressData,
      firebaseUser,
      authProvider
    );

    const progressKeys = Object.keys(progressData);
    const hasExtraProgressKeys =
      progressData.uid !== uid || progressKeys.some((k) => !ALLOWED_PROGRESS_KEYS.has(k));
    const missingRequiredProgressKeys = REQUIRED_PROGRESS_KEYS.some(
      (k) => progressData[k] === undefined
    );

    const hasRuleIssues = diagnoseProgressPayloadForRules(uid, progressData).length > 0;

    if (hasExtraProgressKeys) {
      try {
        await deleteDoc(progressRef);
        await setDoc(progressRef, buildProgressFirestorePayload(uid, profile));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/progress/state`);
      }
    } else if (
      missingRequiredProgressKeys ||
      hasRuleIssues ||
      typeof progressData.lastChallengeDate !== 'string' ||
      typeof progressData.bestDailyStreak !== 'number' ||
      !Array.isArray(progressData.streakActivityDates) ||
      !Array.isArray(progressData.unlockedChallengeIds) ||
      !Array.isArray(progressData.coinTransactions) ||
      !Array.isArray(progressData.xpTransactions)
    ) {
      await saveUserProgress(uid, profile);
    }

    const leaderboardNeedsReplace =
      leaderboardSnap.exists() &&
      (() => {
        const lbData = leaderboardSnap.data() as Record<string, any>;
        const lbKeys = Object.keys(lbData);
        return (
          lbData.uid !== uid ||
          lbKeys.some((k) => !ALLOWED_LEADERBOARD_KEYS.has(k)) ||
          REQUIRED_LEADERBOARD_KEYS.some((k) => lbData[k] === undefined)
        );
      })();

    const privateData = privateSnap.data() as Record<string, any>;
    if (
      privateData.emailVerified !== firebaseUser.emailVerified ||
      privateData.email !== (firebaseUser.email || '')
    ) {
      try {
        await updateDoc(privateRef, {
          email: (firebaseUser.email || privateData.email || '').slice(0, 254),
          emailVerified: Boolean(firebaseUser.emailVerified),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/account`);
      }
    }

    if (!leaderboardSnap.exists() || leaderboardNeedsReplace) {
      try {
        if (leaderboardNeedsReplace) {
          await deleteDoc(leaderboardRef);
        }
        await setDoc(leaderboardRef, buildLeaderboardPayload(uid, profile));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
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
      isNewUser: false,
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

  if (!anchorSnap.exists()) {
    try {
      await setDoc(anchorRef, {
        uid,
        role: 'player',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }

  const batch = writeBatch(db);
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
    isNewUser: !progressSnap.exists(),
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

async function ensureUserAnchor(uid: string): Promise<boolean> {
  const anchorRef = doc(db, 'users', uid);
  let anchorSnap;
  try {
    anchorSnap = await getDocFromServer(anchorRef);
  } catch {
    anchorSnap = await getDoc(anchorRef);
  }
  if (!anchorSnap.exists()) {
    await setDoc(anchorRef, {
      uid,
      role: 'player',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  }
  const anchorData = anchorSnap.data() as Record<string, unknown>;
  const anchorKeys = Object.keys(anchorData);
  const anchorNeedsReplace =
    anchorData.uid !== uid ||
    anchorData.role !== 'player' ||
    anchorKeys.some((k) => !['uid', 'role', 'createdAt', 'updatedAt'].includes(k));
  if (anchorNeedsReplace) {
    await deleteDoc(anchorRef);
    await setDoc(anchorRef, {
      uid,
      role: 'player',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  }
  return false;
}

function buildMergedProfileForPreferences(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      'username' | 'avatar' | 'soundEnabled' | 'theme' | 'aiDifficulty' | 'seenGuideIds'
    >
  >,
  existingData: Record<string, unknown> | null,
  fallbackProfile?: UserProfile
): UserProfile {
  const base = fallbackProfile || buildDefaultUserProfile(uid, patch.username || 'Challenger');
  if (!existingData) {
    return {
      ...base,
      ...(patch.username !== undefined ? { username: sanitizeUsername(patch.username, base.email) } : {}),
      ...(patch.avatar !== undefined ? { avatar: sanitizeAvatar(patch.avatar) } : {}),
      ...(patch.soundEnabled !== undefined ? { soundEnabled: Boolean(patch.soundEnabled) } : {}),
      ...(patch.theme !== undefined ? { theme: sanitizeTheme(patch.theme) } : {}),
      ...(patch.aiDifficulty !== undefined ? { aiDifficulty: sanitizeDifficulty(patch.aiDifficulty) } : {}),
      ...(patch.seenGuideIds !== undefined ? { seenGuideIds: patch.seenGuideIds } : {}),
    };
  }

  const rawLastLoginBonus = existingData.lastLoginBonus;
  const resolvedLastLoginBonus =
    rawLastLoginBonus &&
    typeof rawLastLoginBonus === 'object' &&
    Boolean((rawLastLoginBonus as { date?: unknown }).date)
      ? (rawLastLoginBonus as UserProfile['lastLoginBonus'])
      : base.lastLoginBonus;

  return {
    id: uid,
    username: sanitizeUsername(
      (patch.username ?? existingData.username ?? base.username) as string | undefined,
      base.email
    ),
    email: base.email || '',
    role: 'player',
    authProvider: base.authProvider || 'password',
    emailVerified: true,
    avatar: sanitizeAvatar(
      (patch.avatar ?? existingData.avatar ?? base.avatar) as string | undefined
    ),
    soundEnabled:
      patch.soundEnabled !== undefined
        ? Boolean(patch.soundEnabled)
        : existingData.soundEnabled !== undefined
        ? Boolean(existingData.soundEnabled)
        : base.soundEnabled,
    theme: sanitizeTheme(
      (patch.theme ?? existingData.theme ?? base.theme) as ThemeId | undefined
    ),
    aiDifficulty: sanitizeDifficulty(
      (patch.aiDifficulty ?? existingData.aiDifficulty ?? base.aiDifficulty) as
        | AIDifficulty
        | undefined
    ),
    seenGuideIds:
      patch.seenGuideIds !== undefined
        ? patch.seenGuideIds
        : Array.isArray(existingData.seenGuideIds)
        ? existingData.seenGuideIds
        : base.seenGuideIds || [],
    points: Math.max(0, Number(existingData.points ?? base.points) || 0),
    coins: Math.max(0, Number(existingData.coins ?? base.coins) || 0),
    dailyStreak: Math.max(0, Number(existingData.dailyStreak ?? base.dailyStreak) || 0),
    bestDailyStreak: Math.max(
      0,
      Number(existingData.bestDailyStreak ?? base.bestDailyStreak) || 0,
      Number(existingData.dailyStreak ?? base.dailyStreak) || 0
    ),
    lastChallengeDate: String(
      existingData.lastChallengeDate ?? base.lastChallengeDate ?? ''
    ),
    streakActivityDates: Array.isArray(existingData.streakActivityDates)
      ? existingData.streakActivityDates.map((d: unknown) => String(d).slice(0, 20)).slice(0, 365)
      : base.streakActivityDates || [],
    loginStreak: Math.max(0, Number(existingData.dailyStreak ?? base.dailyStreak) || 0),
    bestLoginStreak: Math.max(
      0,
      Number(existingData.bestDailyStreak ?? base.bestDailyStreak) || 0,
      Number(existingData.dailyStreak ?? base.dailyStreak) || 0
    ),
    lastLoginDate: String(existingData.lastLoginDate ?? base.lastLoginDate ?? ''),
    totalLoginDays: Math.max(0, Number(existingData.totalLoginDays ?? base.totalLoginDays) || 0),
    ...(resolvedLastLoginBonus ? { lastLoginBonus: resolvedLastLoginBonus } : {}),
    completedChallengeIds: Array.isArray(existingData.completedChallengeIds)
      ? existingData.completedChallengeIds
      : base.completedChallengeIds || [],
    unlockedChallengeIds: Array.isArray(existingData.unlockedChallengeIds)
      ? existingData.unlockedChallengeIds
      : base.unlockedChallengeIds || [],
    coinTransactions: Array.isArray(existingData.coinTransactions)
      ? existingData.coinTransactions.slice(0, 200).map(sanitizeCoinTransaction)
      : base.coinTransactions || [],
    xpTransactions: Array.isArray(existingData.xpTransactions)
      ? existingData.xpTransactions.slice(0, 200).map(sanitizeXpTransaction)
      : base.xpTransactions || [],
    unlockedBadges: Array.isArray(existingData.unlockedBadges)
      ? (existingData.unlockedBadges as Badge[])
      : base.unlockedBadges || [],
    stats: sanitizeAllGameStats(
      (existingData.stats as Partial<Record<GameId, UserStats>>) ?? base.stats
    ),
    globalStats: sanitizeStatsMap(
      (existingData.globalStats as Partial<UserStats>) ?? base.globalStats
    ),
    recentGames: Array.isArray(existingData.recentGames)
      ? (existingData.recentGames as UserProfile['recentGames'])
      : base.recentGames || [],
    ownedThemes: Array.isArray(existingData.ownedThemes)
      ? (existingData.ownedThemes as ThemeId[])
      : base.ownedThemes || [],
    ownedAvatars: Array.isArray(existingData.ownedAvatars)
      ? (existingData.ownedAvatars as string[])
      : base.ownedAvatars || [],
    streakFreezes: Math.max(0, Math.min(999, Math.round(Number(existingData.streakFreezes ?? base.streakFreezes) || 0))),
    hintTokens: Math.max(0, Math.min(999, Math.round(Number(existingData.hintTokens ?? base.hintTokens) || 0))),
    tournamentBoosts: Math.max(0, Math.min(999, Math.round(Number(existingData.tournamentBoosts ?? base.tournamentBoosts) || 0))),
  };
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
    cleanPatch.username = sanitizeUsername(patch.username, profileForLeaderboard?.email);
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

  // 1. Update progress/state independently so failures report their exact path and self-heal
  try {
    await updateDoc(progressRef, cleanPatch);
  } catch (error) {
    if (isNotFoundError(error) || isPermissionDeniedError(error)) {
      try {
        const anchorRepaired = await ensureUserAnchor(uid);
        let retrySucceeded = false;
        if (anchorRepaired) {
          try {
            await updateDoc(progressRef, cleanPatch);
            retrySucceeded = true;
          } catch (retryError) {
            if (!isNotFoundError(retryError) && !isPermissionDeniedError(retryError)) {
              handleFirestoreError(retryError, OperationType.UPDATE, `users/${uid}/progress/state`);
            }
          }
        }

        if (!retrySucceeded) {
          let existingSnap;
          try {
            existingSnap = await getDocFromServer(progressRef);
          } catch {
            existingSnap = await getDoc(progressRef);
          }
          const existed = existingSnap.exists();
          const existingData = existed ? (existingSnap.data() as Record<string, unknown>) : null;
          const diagFails = existingData ? diagnoseProgressPayloadForRules(uid, existingData) : ['missingDoc'];
          const existingInvalid =
            !existingData ||
            Object.keys(existingData).some((k) => !ALLOWED_PROGRESS_KEYS.has(k)) ||
            REQUIRED_PROGRESS_KEYS.some((k) => existingData[k] === undefined) ||
            diagFails.length > 0;

          const mergedProfile = buildMergedProfileForPreferences(
            uid,
            patch,
            existingData,
            profileForLeaderboard
          );
          const fullPayload = buildProgressFirestorePayload(uid, mergedProfile);

          if (!existed || existingInvalid) {
            if (existed && existingInvalid) {
              await deleteDoc(progressRef);
            }
            await setDoc(progressRef, fullPayload);
          } else {
            let setDocErrorMsg: string | null = null;
            try {
              await setDoc(progressRef, fullPayload);
            } catch (setDocErr) {
              setDocErrorMsg =
                setDocErr instanceof Error ? setDocErr.message : String(setDocErr);
            }

            if (setDocErrorMsg !== null) {
              let updatedAtOnlyErr: string | null = null;
              try {
                await updateDoc(progressRef, { updatedAt: serverTimestamp() });
                updatedAtOnlyErr = 'OK';
              } catch (uErr) {
                updatedAtOnlyErr = `${(uErr as { code?: string })?.code || ''}:${
                  uErr instanceof Error ? uErr.message : String(uErr)
                }`;
              }

              let anchorFromServer: Record<string, unknown> = {};
              try {
                const aSnap = await getDocFromServer(doc(db, 'users', uid));
                const aData = aSnap.exists() ? (aSnap.data() as Record<string, unknown>) : null;
                anchorFromServer = {
                  exists: aSnap.exists(),
                  keys: aData ? Object.keys(aData).sort() : [],
                  uidMatch: aData ? aData.uid === uid : false,
                  role: aData?.role ?? null,
                };
              } catch (aErr) {
                anchorFromServer = {
                  err: aErr instanceof Error ? aErr.message : String(aErr),
                };
              }

              let tokenClaims: Record<string, unknown> = {};
              try {
                const tr = await auth?.currentUser?.getIdTokenResult();
                tokenClaims = {
                  claimEmailVerified: tr?.claims?.email_verified ?? null,
                  claimUid: tr?.claims?.user_id ?? tr?.claims?.sub ?? null,
                  uidMatchesAuth: tr?.claims?.user_id === uid || tr?.claims?.sub === uid,
                  signInProvider: tr?.signInProvider ?? null,
                };
              } catch (tErr) {
                tokenClaims = { err: tErr instanceof Error ? tErr.message : String(tErr) };
              }

              const fullPayloadDiagFails = diagnoseProgressPayloadForRules(uid, {
                ...fullPayload,
                updatedAt: { seconds: 1 },
              });

              const coin0 =
                Array.isArray(existingData.coinTransactions) &&
                existingData.coinTransactions.length > 0 &&
                typeof existingData.coinTransactions[0] === 'object' &&
                existingData.coinTransactions[0] !== null
                  ? (existingData.coinTransactions[0] as Record<string, unknown>)
                  : null;
              const xp0 =
                Array.isArray(existingData.xpTransactions) &&
                existingData.xpTransactions.length > 0 &&
                typeof existingData.xpTransactions[0] === 'object' &&
                existingData.xpTransactions[0] !== null
                  ? (existingData.xpTransactions[0] as Record<string, unknown>)
                  : null;
              const rg0 =
                Array.isArray(existingData.recentGames) &&
                existingData.recentGames.length > 0 &&
                typeof existingData.recentGames[0] === 'object' &&
                existingData.recentGames[0] !== null
                  ? (existingData.recentGames[0] as Record<string, unknown>)
                  : null;
              const b0 =
                Array.isArray(existingData.unlockedBadges) &&
                existingData.unlockedBadges.length > 0 &&
                typeof existingData.unlockedBadges[0] === 'object' &&
                existingData.unlockedBadges[0] !== null
                  ? (existingData.unlockedBadges[0] as Record<string, unknown>)
                  : null;
              const diag = {
                rawUpdateCode: (error as { code?: string })?.code ?? null,
                rawSetDocCode:
                  setDocErrorMsg !== null ? 'see_msg' : null,
                updatedAtOnlyErr,
                anchorRepaired,
                anchorFromServer,
                tokenClaims,
                diagFails,
                fullPayloadDiagFails,
                setDocErrorMsg,
                patchKeys: Object.keys(cleanPatch),
                patchValues: {
                  aiDifficulty: cleanPatch.aiDifficulty,
                  theme: cleanPatch.theme,
                  soundEnabled: cleanPatch.soundEnabled,
                },
                uidMatch: existingData.uid === uid,
                existingTheme: existingData.theme,
                existingDiff: existingData.aiDifficulty,
                usernameLen: typeof existingData.username === 'string' ? existingData.username.length : -1,
                avatarLen: typeof existingData.avatar === 'string' ? existingData.avatar.length : -1,
                statsKeys:
                  existingData.stats && typeof existingData.stats === 'object'
                    ? Object.keys(existingData.stats as Record<string, unknown>).sort()
                    : [],
                globalStats: existingData.globalStats,
                lastLoginBonus: existingData.lastLoginBonus ?? null,
                coinTx0: coin0
                  ? {
                      keys: Object.keys(coin0).sort(),
                      idLen: typeof coin0.id === 'string' ? coin0.id.length : -1,
                      type: coin0.type,
                      category: coin0.category,
                      amount: coin0.amount,
                      ts: coin0.timestamp,
                      reasonLen: typeof coin0.reason === 'string' ? coin0.reason.length : -1,
                    }
                  : null,
                xpTx0: xp0
                  ? {
                      keys: Object.keys(xp0).sort(),
                      idLen: typeof xp0.id === 'string' ? xp0.id.length : -1,
                      category: xp0.category,
                      amount: xp0.amount,
                      ts: xp0.timestamp,
                      reasonLen: typeof xp0.reason === 'string' ? xp0.reason.length : -1,
                    }
                  : null,
                rg0: rg0
                  ? {
                      idType: typeof rg0.id,
                      idLen: typeof rg0.id === 'string' ? rg0.id.length : -1,
                    }
                  : null,
                b0: b0
                  ? {
                      idType: typeof b0.id,
                      idLen: typeof b0.id === 'string' ? b0.id.length : -1,
                    }
                  : null,
                listCounts: {
                  sad: Array.isArray(existingData.streakActivityDates) ? existingData.streakActivityDates.length : -1,
                  comp: Array.isArray(existingData.completedChallengeIds) ? existingData.completedChallengeIds.length : -1,
                  unl: Array.isArray(existingData.unlockedChallengeIds) ? existingData.unlockedChallengeIds.length : -1,
                  seen: Array.isArray(existingData.seenGuideIds) ? existingData.seenGuideIds.length : -1,
                  cTx: Array.isArray(existingData.coinTransactions) ? existingData.coinTransactions.length : -1,
                  xTx: Array.isArray(existingData.xpTransactions) ? existingData.xpTransactions.length : -1,
                  badges: Array.isArray(existingData.unlockedBadges) ? existingData.unlockedBadges.length : -1,
                  rg: Array.isArray(existingData.recentGames) ? existingData.recentGames.length : -1,
                },
                existingKeys: Object.keys(existingData).sort(),
              };
              console.error('Preference update rule diagnostics:', JSON.stringify(diag));
              handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
            }
          }
        }
      } catch (migrationError) {
        const errMsg =
          migrationError instanceof Error ? migrationError.message : String(migrationError);
        if (errMsg.includes('"operationType"')) {
          throw migrationError;
        }
        handleFirestoreError(migrationError, OperationType.UPDATE, `users/${uid}/progress/state`);
      }
    } else {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
    }
  }

  // 2. Sync leaderboard summary independently when username or avatar changes
  if ((patch.username !== undefined || patch.avatar !== undefined) && profileForLeaderboard) {
    const leaderboardRef = doc(db, 'leaderboard', uid);
    const lbProfile: UserProfile = {
      ...profileForLeaderboard,
      ...(patch.username !== undefined
        ? { username: sanitizeUsername(patch.username, profileForLeaderboard.email) }
        : {}),
      ...(patch.avatar !== undefined ? { avatar: sanitizeAvatar(patch.avatar) } : {}),
    };

    try {
      await updateDoc(leaderboardRef, {
        username: sanitizeUsername(lbProfile.username, lbProfile.email),
        avatar: sanitizeAvatar(lbProfile.avatar),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isNotFoundError(error) || isPermissionDeniedError(error)) {
        try {
          if (isPermissionDeniedError(error)) {
            await deleteDoc(leaderboardRef);
          }
          await setDoc(leaderboardRef, buildLeaderboardPayload(uid, lbProfile));
        } catch (migrationError) {
          handleFirestoreError(migrationError, OperationType.WRITE, `leaderboard/${uid}`);
        }
      } else {
        handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
      }
    }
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
    bestDailyStreak: fullPayload.bestDailyStreak,
    lastChallengeDate: fullPayload.lastChallengeDate,
    streakActivityDates: fullPayload.streakActivityDates,
    loginStreak: fullPayload.loginStreak,
    bestLoginStreak: fullPayload.bestLoginStreak,
    lastLoginDate: fullPayload.lastLoginDate,
    totalLoginDays: fullPayload.totalLoginDays,
    completedChallengeIds: fullPayload.completedChallengeIds,
    unlockedChallengeIds: fullPayload.unlockedChallengeIds,
    coinTransactions: fullPayload.coinTransactions,
    xpTransactions: fullPayload.xpTransactions,
    seenGuideIds: fullPayload.seenGuideIds,
    unlockedBadges: fullPayload.unlockedBadges,
    stats: fullPayload.stats,
    globalStats: fullPayload.globalStats,
    recentGames: fullPayload.recentGames,
    ownedThemes: fullPayload.ownedThemes,
    ownedAvatars: fullPayload.ownedAvatars,
    streakFreezes: fullPayload.streakFreezes,
    hintTokens: fullPayload.hintTokens,
    tournamentBoosts: fullPayload.tournamentBoosts,
    updatedAt: serverTimestamp(),
  };
  if (fullPayload.lastLoginBonus) {
    progressUpdate.lastLoginBonus = fullPayload.lastLoginBonus;
  }

  try {
    await updateDoc(progressRef, progressUpdate);
  } catch (error) {
    if (isNotFoundError(error) || isPermissionDeniedError(error)) {
      try {
        const existingSnap = await getDoc(progressRef);
        const existed = existingSnap.exists();
        const existingData = existed ? (existingSnap.data() as Record<string, unknown>) : null;
        const existingInvalid =
          !existingData ||
          Object.keys(existingData).some((k) => !ALLOWED_PROGRESS_KEYS.has(k)) ||
          REQUIRED_PROGRESS_KEYS.some((k) => existingData[k] === undefined) ||
          diagnoseProgressPayloadForRules(uid, existingData).length > 0;
        if (existed && existingInvalid) {
          await deleteDoc(progressRef);
        }
        if (!existed || existingInvalid) {
          await setDoc(progressRef, fullPayload);
        } else {
          handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
        }
      } catch (migrationError) {
        const errMsg = migrationError instanceof Error ? migrationError.message : String(migrationError);
        if (errMsg.includes('"operationType"')) {
          throw migrationError;
        }
        handleFirestoreError(migrationError, OperationType.UPDATE, `users/${uid}/progress/state`);
      }
    } else {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
    }
  }

  try {
    await setDoc(leaderboardRef, buildLeaderboardPayload(uid, profile));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await deleteDoc(leaderboardRef);
        await setDoc(leaderboardRef, buildLeaderboardPayload(uid, profile));
      } catch (migrationError) {
        handleFirestoreError(migrationError, OperationType.WRITE, `leaderboard/${uid}`);
      }
    } else {
      handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
    }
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
    bestDailyStreak: fullPayload.bestDailyStreak,
    lastChallengeDate: fullPayload.lastChallengeDate,
    streakActivityDates: fullPayload.streakActivityDates,
    loginStreak: fullPayload.loginStreak,
    bestLoginStreak: fullPayload.bestLoginStreak,
    lastLoginDate: fullPayload.lastLoginDate,
    totalLoginDays: fullPayload.totalLoginDays,
    completedChallengeIds: fullPayload.completedChallengeIds,
    unlockedChallengeIds: fullPayload.unlockedChallengeIds,
    coinTransactions: fullPayload.coinTransactions,
    xpTransactions: fullPayload.xpTransactions,
    seenGuideIds: fullPayload.seenGuideIds,
    unlockedBadges: fullPayload.unlockedBadges,
    stats: fullPayload.stats,
    globalStats: fullPayload.globalStats,
    recentGames: fullPayload.recentGames,
    ownedThemes: fullPayload.ownedThemes,
    ownedAvatars: fullPayload.ownedAvatars,
    streakFreezes: fullPayload.streakFreezes,
    hintTokens: fullPayload.hintTokens,
    tournamentBoosts: fullPayload.tournamentBoosts,
    updatedAt: serverTimestamp(),
  };
  if (fullPayload.lastLoginBonus) {
    progressUpdate.lastLoginBonus = fullPayload.lastLoginBonus;
  }

  // 1. Write the match document first so match history is preserved independently
  try {
    await setDoc(matchRef, matchPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/matches/${cleanMatchId}`);
  }

  // 2. Update progress/state (creating or migrating cleanly if missing or legacy keys exist)
  try {
    await updateDoc(progressRef, progressUpdate);
  } catch (error) {
    if (isNotFoundError(error) || isPermissionDeniedError(error)) {
      let step = 'check_existing';
      let existed = false;
      let existingKeys = 'none';
      let existingFails = 'none';
      try {
        const existingSnap = await getDoc(progressRef);
        existed = existingSnap.exists();
        const existingData = existed ? (existingSnap.data() as Record<string, unknown>) : null;
        if (existed && existingData) {
          existingKeys = Object.keys(existingData).sort().join(',');
          const ef = diagnoseProgressPayloadForRules(uid, existingData);
          existingFails = ef.join('|') || 'none';
        }
        const existingNeedsRecreate =
          !existed ||
          !existingData ||
          Object.keys(existingData).some((k) => !ALLOWED_PROGRESS_KEYS.has(k)) ||
          REQUIRED_PROGRESS_KEYS.some((k) => existingData[k] === undefined) ||
          existingFails !== 'none';

        if (existed && existingNeedsRecreate) {
          step = 'delete_legacy';
          await deleteDoc(progressRef);
        }
        if (existingNeedsRecreate) {
          step = 'create_full';
          await setDoc(progressRef, fullPayload);
        } else {
          handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
        }
      } catch (migrationError) {
        const errMsg = migrationError instanceof Error ? migrationError.message : String(migrationError);
        if (errMsg.includes('"operationType"')) {
          throw migrationError;
        }
        handleFirestoreError(migrationError, OperationType.UPDATE, `users/${uid}/progress/state`);
      }
    } else {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/progress/state`);
    }
  }

  // 3. Upsert leaderboard summary (migrating cleanly if an older doc lacked uid or had legacy keys)
  try {
    await setDoc(leaderboardRef, buildLeaderboardPayload(uid, updatedProfile));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await deleteDoc(leaderboardRef);
        await setDoc(leaderboardRef, buildLeaderboardPayload(uid, updatedProfile));
      } catch (migrationError) {
        handleFirestoreError(migrationError, OperationType.WRITE, `leaderboard/${uid}`);
      }
    } else {
      handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
    }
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
    const matchesSnap = await getDocs(query(matchesCol, where('uid', '==', uid), limit(450)));
    const batch = writeBatch(db);
    matchesSnap.forEach((d) => batch.delete(d.ref));

    const fullPayload = buildProgressFirestorePayload(uid, freshProfile);
    const resetUpdate: Record<string, unknown> = {
      points: fullPayload.points,
      coins: fullPayload.coins,
      dailyStreak: fullPayload.dailyStreak,
      bestDailyStreak: fullPayload.bestDailyStreak,
      lastChallengeDate: fullPayload.lastChallengeDate,
      streakActivityDates: fullPayload.streakActivityDates,
      loginStreak: fullPayload.loginStreak,
      bestLoginStreak: fullPayload.bestLoginStreak,
      lastLoginDate: fullPayload.lastLoginDate,
      totalLoginDays: fullPayload.totalLoginDays,
      completedChallengeIds: fullPayload.completedChallengeIds,
      unlockedChallengeIds: fullPayload.unlockedChallengeIds,
      coinTransactions: fullPayload.coinTransactions,
      xpTransactions: fullPayload.xpTransactions,
      seenGuideIds: fullPayload.seenGuideIds,
      unlockedBadges: fullPayload.unlockedBadges,
      stats: fullPayload.stats,
      globalStats: fullPayload.globalStats,
      recentGames: fullPayload.recentGames,
      theme: fullPayload.theme,
      soundEnabled: fullPayload.soundEnabled,
      aiDifficulty: fullPayload.aiDifficulty,
      ownedThemes: fullPayload.ownedThemes,
      ownedAvatars: fullPayload.ownedAvatars,
      streakFreezes: fullPayload.streakFreezes,
      hintTokens: fullPayload.hintTokens,
      tournamentBoosts: fullPayload.tournamentBoosts,
      updatedAt: serverTimestamp(),
    };
    if (fullPayload.lastLoginBonus) {
      resetUpdate.lastLoginBonus = fullPayload.lastLoginBonus;
    }

    batch.update(progressRef, resetUpdate);
    batch.set(leaderboardRef, buildLeaderboardPayload(uid, freshProfile));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/progress/state`);
  }
}

export async function fetchUserMatches(uid: string): Promise<MatchHistoryEntry[]> {
  const path = `users/${uid}/matches`;
  const q = query(collection(db, 'users', uid, 'matches'), where('uid', '==', uid), limit(500));
  try {
    const snap = await getDocs(q);
    const matches: MatchHistoryEntry[] = snap.docs.map((d) => {
      const data = d.data();
      const rawResult = data.result;
      const result: MatchHistoryEntry['result'] =
        rawResult === 'win' || rawResult === 'loss' || rawResult === 'draw' ? rawResult : 'draw';
      const difficulty =
        data.difficulty && VALID_DIFFICULTIES.includes(data.difficulty)
          ? (data.difficulty as AIDifficulty)
          : undefined;
      return {
        id: String(data.id || d.id),
        gameId: (ALL_GAME_IDS.includes(data.gameId) ? data.gameId : 'tic-tac-toe') as GameId,
        gameName: String(data.gameName || 'Board Game'),
        date: Number(data.playedAt) || Date.now(),
        result,
        turns: Math.max(0, Number(data.turns) || 0),
        durationSeconds: Math.max(0, Number(data.durationSeconds) || 0),
        ...(difficulty ? { difficulty } : {}),
        ...(Array.isArray(data.moveHistorySummary)
          ? { moveHistorySummary: data.moveHistorySummary.map((line: unknown) => String(line)) }
          : {}),
      };
    });
    return matches.sort((a, b) => b.date - a.date);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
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
