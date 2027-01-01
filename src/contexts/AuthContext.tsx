import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import {
  UserProfile,
  UserAccountDetails,
  GameId,
  UserStats,
  DailyChallenge,
  Badge,
  ThemeId,
  AIDifficulty,
  CoinTransaction,
  XpTransaction,
  ReferralRecord,
  ActiveTournamentMatch,
  TournamentMatchOutcome,
  TournamentEntryDoc,
} from '../types';
import {
  ALL_BADGES,
  ARCHIVE_UNLOCK_COST,
  BADGE_EARNED_COINS,
  CHALLENGE_COMPLETION_COINS,
  evaluateChallengeMilestoneBadges,
  getTodayDateString,
} from '../services/challengeService';
import { evaluateAllAchievements, getLoginBonusForStreak } from '../services/achievementService';
import {
  DEFAULT_STATS,
  buildDefaultUserProfile,
  ensureUserDocuments,
  subscribeToUserProgress,
  updateUserPreferences,
  saveUserProgress,
  recordMatchToDatabase,
  resetUserProgressInDatabase,
} from '../services/firestoreService';
import {
  REFERRER_REWARD_COINS,
  REFERRED_REWARD_COINS,
  captureReferralCodeFromUrl,
  clearPendingReferralCode,
  ensureReferralCodeForUser,
  fetchMyJoinedReferral,
  markReferralClaimedByReferrer,
  redeemReferralCode,
  savePendingReferralCode,
  subscribeToSentReferrals,
  syncReferralCodeOwnerName,
} from '../services/referralService';
import {
  evaluateTournamentBadges,
  findActiveUserMatch,
  getRoundLabel,
  getTournamentChampionshipCount,
  parseBracketJson,
  resolveBracketMatch,
  saveTournamentEntry,
} from '../services/tournamentService';
import {
  SHOP_AVATARS,
  SHOP_CONSUMABLES,
  SHOP_THEMES,
  isAvatarUnlocked,
  isThemeUnlocked,
} from '../services/shopService';
import { THEMES } from '../types/theme';

export type AuthStatus = 'loading' | 'unauthenticated' | 'unverified' | 'authorized';

function getYesterdayDateString(): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(
    yesterday.getDate()
  ).padStart(2, '0')}`;
}

function getTwoDaysAgoDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 2);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function normalizeBrokenDailyStreak(profile: UserProfile): {
  updatedProfile: UserProfile;
  changed: boolean;
  usedFreeze?: boolean;
} {
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();
  const twoDaysAgo = getTwoDaysAgoDateString();
  const hasCompletedAny = (profile.completedChallengeIds?.length || 0) > 0;
  const lastDate = profile.lastChallengeDate || '';

  const isLegacyUnplayedStreak = !lastDate && !hasCompletedAny && (profile.dailyStreak || 0) > 0;
  const isMissedDayStreak =
    Boolean(lastDate) && lastDate !== today && lastDate !== yesterday && (profile.dailyStreak || 0) > 0;

  if (isMissedDayStreak && lastDate === twoDaysAgo && (profile.streakFreezes || 0) > 0) {
    return {
      updatedProfile: {
        ...profile,
        streakFreezes: Math.max(0, (profile.streakFreezes || 0) - 1),
        lastChallengeDate: yesterday,
      },
      changed: true,
      usedFreeze: true,
    };
  }

  if (isLegacyUnplayedStreak || isMissedDayStreak) {
    const nextBestDailyStreak = Math.max(profile.bestDailyStreak || 0, profile.dailyStreak || 0);
    return {
      updatedProfile: {
        ...profile,
        bestDailyStreak: nextBestDailyStreak,
        dailyStreak: 0,
        loginStreak: 0,
        bestLoginStreak: nextBestDailyStreak,
      },
      changed: true,
    };
  }

  return { updatedProfile: profile, changed: false };
}

function buildCoinTransaction(params: {
  id?: string;
  type: 'credit' | 'debit';
  amount: number;
  reason: string;
  category: CoinTransaction['category'];
  timestamp?: number;
}): CoinTransaction {
  return {
    id: (params.id || `coin_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 128),
    type: params.type,
    amount: Math.max(1, Math.round(params.amount)),
    reason: params.reason.slice(0, 200),
    category: params.category,
    timestamp: params.timestamp ?? Date.now(),
  };
}

function appendCoinTransactions(
  existing: CoinTransaction[] | undefined,
  entries: CoinTransaction[]
): CoinTransaction[] {
  return [...entries, ...(existing || [])].slice(0, 200);
}

function buildXpTransaction(params: {
  amount: number;
  reason: string;
  category: XpTransaction['category'];
  timestamp?: number;
}): XpTransaction {
  return {
    id: `xp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    amount: Math.max(1, Math.round(params.amount)),
    reason: params.reason.slice(0, 200),
    category: params.category,
    timestamp: params.timestamp ?? Date.now(),
  };
}

function appendXpTransactions(
  existing: XpTransaction[] | undefined,
  entries: XpTransaction[]
): XpTransaction[] {
  return [...entries, ...(existing || [])].slice(0, 200);
}

function applyDailyLoginCheck(
  profile: UserProfile,
  isNewUser = false
): {
  updatedProfile: UserProfile;
  changed: boolean;
} {
  if (isNewUser) {
    return { updatedProfile: profile, changed: false };
  }
  const today = getTodayDateString();
  if (profile.lastLoginDate === today) {
    return { updatedProfile: profile, changed: false };
  }

  const unifiedStreak = Math.max(0, profile.dailyStreak || 0);
  const unifiedBestStreak = Math.max(profile.bestDailyStreak || 0, unifiedStreak);
  const bonusDay = Math.max(1, unifiedStreak);
  const bonusAwarded = getLoginBonusForStreak(bonusDay);

  const loginXpEntry = buildXpTransaction({
    amount: bonusAwarded,
    reason: `Daily Login Bonus (Streak Day ${bonusDay})`,
    category: 'daily_login',
    timestamp: Date.now(),
  });

  const updated: UserProfile = {
    ...profile,
    points: (profile.points || 0) + bonusAwarded,
    xpTransactions: appendXpTransactions(profile.xpTransactions, [loginXpEntry]),
    dailyStreak: unifiedStreak,
    bestDailyStreak: unifiedBestStreak,
    loginStreak: unifiedStreak,
    bestLoginStreak: unifiedBestStreak,
    lastLoginDate: today,
    totalLoginDays: (profile.totalLoginDays || 0) + 1,
    lastLoginBonus: {
      date: today,
      pointsAwarded: bonusAwarded,
      streakDay: bonusDay,
    },
  };

  const { newBadgesToUnlock } = evaluateAllAchievements(updated);
  if (newBadgesToUnlock.length > 0) {
    const now = Date.now();
    const badgeTransactions = newBadgesToUnlock.map((badge, idx) =>
      buildCoinTransaction({
        type: 'credit',
        amount: BADGE_EARNED_COINS,
        reason: `Earned Badge: ${badge.name}`,
        category: 'badge',
        timestamp: now + idx,
      })
    );
    updated.unlockedBadges = [...(updated.unlockedBadges || []), ...newBadgesToUnlock];
    updated.coins = (updated.coins || 0) + newBadgesToUnlock.length * BADGE_EARNED_COINS;
    updated.coinTransactions = appendCoinTransactions(updated.coinTransactions, badgeTransactions);
  }

  return { updatedProfile: updated, changed: true };
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completion.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable the Email/Password provider in Firebase Console → Authentication → Sign-in method, or use Google Sign-In.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

interface AuthContextType {
  user: UserProfile;
  firebaseUser: User | null;
  accountDetails: UserAccountDetails | null;
  authStatus: AuthStatus;
  authError: string | null;
  isAuthSubmitting: boolean;
  clearAuthError: () => void;
  isAuthModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  signUpWithEmail: (
    email: string,
    password: string,
    username: string,
    referralCode?: string
  ) => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updateUsername: (name: string) => void;
  updateAvatar: (avatar: string) => void;
  updateTheme: (theme: ThemeId) => void;
  updateAiDifficulty: (difficulty: AIDifficulty) => void;
  markGuideSeen: (gameId: string) => void;
  toggleSound: () => void;
  deleteAccount: () => void;
  recordMatchResult: (params: {
    gameId: GameId;
    gameName: string;
    result: 'win' | 'loss' | 'draw';
    turns: number;
    durationSeconds: number;
    difficulty?: AIDifficulty;
    moveHistorySummary?: string[];
  }) => void;
  completeDailyChallenge: (
    challenge: DailyChallenge,
    options?: { skipSave?: boolean }
  ) => {
    pointsAwarded: number;
    coinsAwarded: number;
    newBadges: Badge[];
    newStreak: number;
  };
  unlockArchiveChallenge: (
    challengeId: string,
    cost?: number,
    metadata?: { title?: string; date?: string }
  ) => { success: boolean; error?: string };
  referralCode: string;
  sentReferrals: ReferralRecord[];
  joinedReferral: ReferralRecord | null;
  referralNotice: string | null;
  clearReferralNotice: () => void;
  activeTournamentMatch: ActiveTournamentMatch | null;
  startTournamentMatch: (
    match: ActiveTournamentMatch,
    entrySnapshot: Omit<TournamentEntryDoc, 'uid' | 'createdAt' | 'updatedAt'>
  ) => void;
  clearActiveTournamentMatch: () => void;
  lastTournamentOutcome: TournamentMatchOutcome | null;
  clearLastTournamentOutcome: () => void;
  awardTournamentEntryBadge: () => { newBadges: Badge[]; coinsAwarded: number };
  purchaseShopTheme: (themeId: ThemeId) => { success: boolean; error?: string };
  purchaseShopAvatar: (avatar: string) => { success: boolean; error?: string };
  purchaseShopConsumable: (
    itemId: 'streak_freeze' | 'hint_token' | 'tournament_boost'
  ) => { success: boolean; error?: string };
  consumeHintToken: () => boolean;
  consumeTournamentBoost: () => boolean;
}

const initialProfile: UserProfile = buildDefaultUserProfile('guest', 'Challenger', '', 'password');

export const AuthContext = createContext<AuthContextType>({
  user: initialProfile,
  firebaseUser: null,
  accountDetails: null,
  authStatus: 'loading',
  authError: null,
  isAuthSubmitting: false,
  clearAuthError: () => {},
  isAuthModalOpen: false,
  setAuthModalOpen: () => {},
  signUpWithEmail: async () => false,
  signInWithEmail: async () => false,
  signInWithGoogle: async () => false,
  resendVerificationEmail: async () => false,
  refreshVerificationStatus: async () => false,
  sendPasswordReset: async () => false,
  signOutUser: async () => {},
  updateUsername: () => {},
  updateAvatar: () => {},
  updateTheme: () => {},
  updateAiDifficulty: () => {},
  markGuideSeen: () => {},
  toggleSound: () => {},
  deleteAccount: () => {},
  recordMatchResult: () => {},
  completeDailyChallenge: () => ({
    pointsAwarded: 0,
    coinsAwarded: 0,
    newBadges: [],
    newStreak: 0,
  }),
  unlockArchiveChallenge: () => ({ success: false }),
  referralCode: '',
  sentReferrals: [],
  joinedReferral: null,
  referralNotice: null,
  clearReferralNotice: () => {},
  activeTournamentMatch: null,
  startTournamentMatch: () => {},
  clearActiveTournamentMatch: () => {},
  lastTournamentOutcome: null,
  clearLastTournamentOutcome: () => {},
  awardTournamentEntryBadge: () => ({ newBadges: [], coinsAwarded: 0 }),
  purchaseShopTheme: () => ({ success: false }),
  purchaseShopAvatar: () => ({ success: false }),
  purchaseShopConsumable: () => ({ success: false }),
  consumeHintToken: () => false,
  consumeTournamentBoost: () => false,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile>(initialProfile);
  const userRef = useRef<UserProfile>(user);
  userRef.current = user;

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accountDetails, setAccountDetails] = useState<UserAccountDetails | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [isAuthModalOpen, setAuthModalOpen] = useState(false);
  const [referralCode, setReferralCode] = useState<string>('');
  const [sentReferrals, setSentReferrals] = useState<ReferralRecord[]>([]);
  const [joinedReferral, setJoinedReferral] = useState<ReferralRecord | null>(null);
  const [referralNotice, setReferralNotice] = useState<string | null>(null);
  const [activeTournamentMatch, setActiveTournamentMatch] =
    useState<ActiveTournamentMatch | null>(null);
  const [lastTournamentOutcome, setLastTournamentOutcome] =
    useState<TournamentMatchOutcome | null>(null);

  const referralCodeRef = useRef<string>('');
  referralCodeRef.current = referralCode;
  const activeTournamentMatchRef = useRef<ActiveTournamentMatch | null>(null);
  activeTournamentMatchRef.current = activeTournamentMatch;
  const activeTournamentEntryRef = useRef<Omit<
    TournamentEntryDoc,
    'uid' | 'createdAt' | 'updatedAt'
  > | null>(null);
  const claimingReferralIdsRef = useRef<Set<string>>(new Set());
  const pendingUsernameRef = useRef<string | undefined>(undefined);
  const unsubscribeProgressRef = useRef<(() => void) | null>(null);
  const unsubscribeReferralsRef = useRef<(() => void) | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearReferralNotice = useCallback(() => setReferralNotice(null), []);
  const clearLastTournamentOutcome = useCallback(() => setLastTournamentOutcome(null), []);

  const startTournamentMatch = useCallback(
    (
      match: ActiveTournamentMatch,
      entrySnapshot: Omit<TournamentEntryDoc, 'uid' | 'createdAt' | 'updatedAt'>
    ) => {
      activeTournamentMatchRef.current = match;
      activeTournamentEntryRef.current = entrySnapshot;
      setActiveTournamentMatch(match);
      setLastTournamentOutcome(null);
    },
    []
  );

  const clearActiveTournamentMatch = useCallback(() => {
    activeTournamentMatchRef.current = null;
    activeTournamentEntryRef.current = null;
    setActiveTournamentMatch(null);
  }, []);

  const awardTournamentEntryBadge = useCallback(() => {
    const prev = userRef.current;
    const newBadges = evaluateTournamentBadges({
      existingBadges: prev.unlockedBadges || [],
      enteredTournament: true,
      reachedFinal: false,
      wonTournament: false,
      wonEightPlayer: false,
      totalChampionshipsWon: getTournamentChampionshipCount(prev),
    });
    if (newBadges.length === 0) {
      return { newBadges: [], coinsAwarded: 0 };
    }
    const now = Date.now();
    const coinsAwarded = newBadges.length * BADGE_EARNED_COINS;
    const badgeTransactions = newBadges.map((badge, idx) =>
      buildCoinTransaction({
        type: 'credit',
        amount: BADGE_EARNED_COINS,
        reason: `Earned Badge: ${badge.name}`,
        category: 'badge',
        timestamp: now + idx,
      })
    );
    const updatedUser: UserProfile = {
      ...prev,
      coins: (prev.coins || 0) + coinsAwarded,
      unlockedBadges: [...(prev.unlockedBadges || []), ...newBadges],
      coinTransactions: appendCoinTransactions(prev.coinTransactions, badgeTransactions),
    };
    userRef.current = updatedUser;
    setUser(updatedUser);
    if (firebaseUser?.uid && firebaseUser.emailVerified) {
      void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
        console.error('Failed to save tournament entry badge:', err);
      });
    }
    return { newBadges, coinsAwarded };
  }, [firebaseUser]);

  // Capture ?ref=CODE from URL immediately even before sign-in
  useEffect(() => {
    captureReferralCodeFromUrl();
  }, []);

  const hydrateAuthorizedUser = useCallback(async (fbUser: User) => {
    const providerId = fbUser.providerData?.[0]?.providerId;
    const authProvider: 'password' | 'google' =
      providerId === 'google.com' ? 'google' : 'password';

    const {
      profile,
      accountDetails: details,
      isNewUser,
    } = await ensureUserDocuments(fbUser, {
      preferredUsername: pendingUsernameRef.current || fbUser.displayName || undefined,
      authProvider,
    });
    pendingUsernameRef.current = undefined;

    const streakCheck = normalizeBrokenDailyStreak(profile);
    const { updatedProfile, changed: loginChanged } = applyDailyLoginCheck(
      streakCheck.updatedProfile,
      isNewUser
    );
    const achCheck = evaluateAllAchievements(updatedProfile);
    const existingIds = new Set<string>(
      (updatedProfile.unlockedBadges || []).map((b) => b.id)
    );
    achCheck.newBadgesToUnlock.forEach((b) => existingIds.add(b.id));

    const milestoneBadges = evaluateChallengeMilestoneBadges({
      completedCount: updatedProfile.completedChallengeIds?.length || 0,
      dailyStreak: updatedProfile.dailyStreak || 0,
      bestDailyStreak: updatedProfile.bestDailyStreak || 0,
      points: updatedProfile.points || 0,
      existingBadgeIds: existingIds,
    });
    const combinedNewBadges = [...achCheck.newBadgesToUnlock, ...milestoneBadges];

    let finalProfile = updatedProfile;
    let shouldSave = streakCheck.changed || loginChanged;
    if (streakCheck.usedFreeze) {
      setReferralNotice(
        `Streak Freeze used! Your ${updatedProfile.dailyStreak}-day Daily Challenge streak was protected.`
      );
    }

    if (combinedNewBadges.length > 0) {
      const now = Date.now();
      const badgeTransactions = combinedNewBadges.map((badge, idx) =>
        buildCoinTransaction({
          type: 'credit',
          amount: BADGE_EARNED_COINS,
          reason: `Earned Badge: ${badge.name}`,
          category: 'badge',
          timestamp: now + idx,
        })
      );
      finalProfile = {
        ...updatedProfile,
        coins: (updatedProfile.coins || 0) + combinedNewBadges.length * BADGE_EARNED_COINS,
        coinTransactions: appendCoinTransactions(updatedProfile.coinTransactions, badgeTransactions),
        unlockedBadges: [...updatedProfile.unlockedBadges, ...combinedNewBadges],
      };
      shouldSave = true;
    }

    // Redeem pending referral code for brand-new verified accounts (+50 Coins new user / +100 Coins referrer)
    let resolvedJoinedRef: ReferralRecord | null = null;
    const pendingRef = captureReferralCodeFromUrl();
    if (pendingRef) {
      try {
        const res = await redeemReferralCode({
          newUserUid: fbUser.uid,
          newUserName: finalProfile.username,
          rawCode: pendingRef,
          isNewAccount: isNewUser,
        });
        if (res.status === 'redeemed' && res.code) {
          const refTxId = `coin_ref_joined_${fbUser.uid}`;
          const alreadyHasTx = (finalProfile.coinTransactions || []).some((t) => t.id === refTxId);
          if (!alreadyHasTx) {
            const joinedTx = buildCoinTransaction({
              id: refTxId,
              type: 'credit',
              amount: REFERRED_REWARD_COINS,
              reason: `Referral Sign-Up Bonus (Invited by ${res.referrerName || 'Friend'} · Code: ${res.code})`,
              category: 'referral',
              timestamp: Date.now(),
            });
            finalProfile = {
              ...finalProfile,
              coins: (finalProfile.coins || 0) + REFERRED_REWARD_COINS,
              coinTransactions: appendCoinTransactions(finalProfile.coinTransactions, [joinedTx]),
            };
            shouldSave = true;
          }
          setReferralNotice(
            `Welcome bonus! You earned +${REFERRED_REWARD_COINS} Coins from ${res.referrerName || 'your friend'}'s invite.`
          );
          clearPendingReferralCode();
        } else if (res.status === 'self_referral') {
          setReferralNotice('You cannot use your own referral code.');
          clearPendingReferralCode();
        } else if (res.status === 'invalid_code' && isNewUser) {
          setReferralNotice(`Referral code "${pendingRef}" was not found, so no bonus was applied.`);
          clearPendingReferralCode();
        } else {
          // already_redeemed or not_new_user — clear silently
          clearPendingReferralCode();
        }
      } catch (err) {
        console.error('Failed to redeem referral code:', err);
      }
    }

    if (shouldSave) {
      await saveUserProgress(fbUser.uid, finalProfile);
    }

    userRef.current = finalProfile;
    setUser(finalProfile);
    setAccountDetails(details);
    setAuthStatus('authorized');

    // Load or create user's own shareable referral code & any joined referral record
    void ensureReferralCodeForUser(fbUser.uid, finalProfile.username)
      .then((code) => {
        setReferralCode(code);
      })
      .catch((err) => {
        console.error('Failed to ensure referral code:', err);
      });

    void fetchMyJoinedReferral(fbUser.uid)
      .then((rec) => {
        resolvedJoinedRef = rec;
        setJoinedReferral(resolvedJoinedRef);
      })
      .catch(() => {});

    if (unsubscribeProgressRef.current) {
      unsubscribeProgressRef.current();
    }
    unsubscribeProgressRef.current = subscribeToUserProgress(fbUser, authProvider, (liveProfile) => {
      userRef.current = liveProfile;
      setUser(liveProfile);
    });

    if (unsubscribeReferralsRef.current) {
      unsubscribeReferralsRef.current();
    }
    unsubscribeReferralsRef.current = subscribeToSentReferrals(fbUser.uid, (records) => {
      setSentReferrals(records);

      // Automatically claim any unclaimed +100 Coin rewards for friends who created accounts
      const unclaimed = records.filter(
        (r) => !r.referrerClaimed && !claimingReferralIdsRef.current.has(r.referredUid)
      );
      if (unclaimed.length === 0) return;

      void (async () => {
        const newlyClaimed: ReferralRecord[] = [];
        for (const rec of unclaimed) {
          claimingReferralIdsRef.current.add(rec.referredUid);
          try {
            await markReferralClaimedByReferrer(rec.referredUid);
            newlyClaimed.push(rec);
          } catch (err) {
            claimingReferralIdsRef.current.delete(rec.referredUid);
            console.error('Failed to claim referral reward:', err);
          }
        }

        if (newlyClaimed.length === 0) return;

        const prev = userRef.current;
        const existingTxIds = new Set((prev.coinTransactions || []).map((t) => t.id));
        const now = Date.now();
        const freshTxs: CoinTransaction[] = [];
        let bonusTotal = 0;

        newlyClaimed.forEach((rec, idx) => {
          const txId = `coin_ref_${rec.referredUid}`;
          if (existingTxIds.has(txId)) return;
          freshTxs.push(
            buildCoinTransaction({
              id: txId,
              type: 'credit',
              amount: REFERRER_REWARD_COINS,
              reason: `Referral Bonus: ${rec.referredName} joined using your invite`,
              category: 'referral',
              timestamp: now + idx,
            })
          );
          bonusTotal += REFERRER_REWARD_COINS;
        });

        if (bonusTotal > 0) {
          const updated: UserProfile = {
            ...prev,
            coins: (prev.coins || 0) + bonusTotal,
            coinTransactions: appendCoinTransactions(prev.coinTransactions, freshTxs),
          };
          userRef.current = updated;
          setUser(updated);
          try {
            await saveUserProgress(fbUser.uid, updated);
          } catch (err) {
            console.error('Failed to persist referral reward coins:', err);
          }
          setReferralNotice(
            newlyClaimed.length === 1
              ? `${newlyClaimed[0].referredName} joined with your invite! You earned +${REFERRER_REWARD_COINS} Coins.`
              : `${newlyClaimed.length} friends joined with your invite! You earned +${bonusTotal} Coins.`
          );
        }
      })();
    });
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setFirebaseUser(null);
      setAccountDetails(null);
      userRef.current = initialProfile;
      setUser(initialProfile);
      setAuthError(
        'Firebase configuration is missing. Add VITE_FIREBASE_* environment variables or restore firebase-applet-config.json to sign in.'
      );
      setAuthStatus('unauthenticated');
      return;
    }

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubscribeProgressRef.current) {
        unsubscribeProgressRef.current();
        unsubscribeProgressRef.current = null;
      }
      if (unsubscribeReferralsRef.current) {
        unsubscribeReferralsRef.current();
        unsubscribeReferralsRef.current = null;
      }

      if (!fbUser) {
        setFirebaseUser(null);
        setAccountDetails(null);
        setReferralCode('');
        setSentReferrals([]);
        setJoinedReferral(null);
        claimingReferralIdsRef.current.clear();
        userRef.current = initialProfile;
        setUser(initialProfile);
        setAuthStatus('unauthenticated');
        return;
      }

      setFirebaseUser(fbUser);

      if (!fbUser.emailVerified) {
        setAccountDetails({
          uid: fbUser.uid,
          email: fbUser.email || '',
          role: 'player',
          authProvider: fbUser.providerData?.[0]?.providerId === 'google.com' ? 'google' : 'password',
          emailVerified: false,
        });
        setAuthStatus('unverified');
        return;
      }

      try {
        await hydrateAuthorizedUser(fbUser);
      } catch (err) {
        console.error('Failed to initialize user database profile:', err);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to load your player profile from the database.'
        );
        setAuthStatus('unauthenticated');
      }
    });

    return () => {
      unsubAuth();
      if (unsubscribeProgressRef.current) {
        unsubscribeProgressRef.current();
      }
      if (unsubscribeReferralsRef.current) {
        unsubscribeReferralsRef.current();
      }
    };
  }, [hydrateAuthorizedUser]);

  // Day rollover check while authorized
  useEffect(() => {
    const checkDayRollover = () => {
      if (authStatus !== 'authorized' || !firebaseUser?.uid) return;
      const streakCheck = normalizeBrokenDailyStreak(userRef.current);
      const { updatedProfile, changed: loginChanged } = applyDailyLoginCheck(
        streakCheck.updatedProfile
      );
      if (streakCheck.changed || loginChanged) {
        userRef.current = updatedProfile;
        setUser(updatedProfile);
        void saveUserProgress(firebaseUser.uid, updatedProfile).catch((err) => {
          console.error('Failed to save daily rollover progress:', err);
        });
      }
    };
    window.addEventListener('focus', checkDayRollover);
    return () => window.removeEventListener('focus', checkDayRollover);
  }, [authStatus, firebaseUser?.uid]);

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      username: string,
      referralCodeInput?: string
    ): Promise<boolean> => {
      if (!isFirebaseConfigured || !auth) {
        setAuthError(
          'Firebase configuration is missing. Add VITE_FIREBASE_* environment variables or restore firebase-applet-config.json.'
        );
        return false;
      }
      setAuthError(null);
      setIsAuthSubmitting(true);
      try {
        const cleanName = username.trim().slice(0, 32) || 'Challenger';
        pendingUsernameRef.current = cleanName;
        if (referralCodeInput && referralCodeInput.trim()) {
          savePendingReferralCode(referralCodeInput.trim());
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateFirebaseProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user);
        setFirebaseUser(cred.user);
        setAuthStatus(cred.user.emailVerified ? 'authorized' : 'unverified');
        return true;
      } catch (err) {
        pendingUsernameRef.current = undefined;
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setIsAuthSubmitting(false);
      }
    },
    []
  );

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        'Firebase configuration is missing. Add VITE_FIREBASE_* environment variables or restore firebase-applet-config.json.'
      );
      return false;
    }
    setAuthError(null);
    setIsAuthSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!cred.user.emailVerified) {
        setFirebaseUser(cred.user);
        setAuthStatus('unverified');
      }
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        'Firebase configuration is missing. Add VITE_FIREBASE_* environment variables or restore firebase-applet-config.json.'
      );
      return false;
    }
    setAuthError(null);
    setIsAuthSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth?.currentUser) return false;
    setAuthError(null);
    setIsAuthSubmitting(true);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth?.currentUser) return false;
    setAuthError(null);
    setIsAuthSubmitting(true);
    try {
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed.emailVerified) {
        await refreshed.getIdToken(true);
        setFirebaseUser(refreshed);
        await hydrateAuthorizedUser(refreshed);
        return true;
      }
      setAuthError(
        'Email is not verified yet. Please click the verification link in your inbox, then try again.'
      );
      return false;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  }, [hydrateAuthorizedUser]);

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        'Firebase configuration is missing. Add VITE_FIREBASE_* environment variables or restore firebase-applet-config.json.'
      );
      return false;
    }
    setAuthError(null);
    setIsAuthSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setIsAuthSubmitting(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    if (unsubscribeProgressRef.current) {
      unsubscribeProgressRef.current();
      unsubscribeProgressRef.current = null;
    }
    if (unsubscribeReferralsRef.current) {
      unsubscribeReferralsRef.current();
      unsubscribeReferralsRef.current = null;
    }
    activeTournamentMatchRef.current = null;
    activeTournamentEntryRef.current = null;
    setActiveTournamentMatch(null);
    setLastTournamentOutcome(null);
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
  }, []);

  const updateUsername = useCallback(
    (username: string) => {
      const clean = username.trim().slice(0, 32);
      if (!clean) return;
      const next = { ...userRef.current, username: clean };
      userRef.current = next;
      setUser(next);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void updateFirebaseProfile(firebaseUser, { displayName: clean }).catch(() => {});
        void updateUserPreferences(firebaseUser.uid, { username: clean }, next).catch((err) =>
          console.error('Failed to sync username preference:', err)
        );
        if (referralCodeRef.current) {
          void syncReferralCodeOwnerName(firebaseUser.uid, referralCodeRef.current, clean);
        }
      }
    },
    [firebaseUser]
  );

  const updateAvatar = useCallback(
    (avatar: string) => {
      const next = { ...userRef.current, avatar };
      userRef.current = next;
      setUser(next);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void updateUserPreferences(firebaseUser.uid, { avatar }, next).catch((err) =>
          console.error('Failed to sync avatar preference:', err)
        );
      }
    },
    [firebaseUser]
  );

  const updateTheme = useCallback(
    (theme: ThemeId) => {
      const next = { ...userRef.current, theme };
      userRef.current = next;
      setUser(next);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void updateUserPreferences(firebaseUser.uid, { theme }, next).catch((err) =>
          console.error('Failed to sync theme preference:', err)
        );
      }
    },
    [firebaseUser]
  );

  const updateAiDifficulty = useCallback(
    (aiDifficulty: AIDifficulty) => {
      const next = { ...userRef.current, aiDifficulty };
      userRef.current = next;
      setUser(next);
      try {
        localStorage.setItem('boardbeacon_ai_difficulty', aiDifficulty);
      } catch {}
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void updateUserPreferences(firebaseUser.uid, { aiDifficulty }, next).catch((err) =>
          console.error('Failed to sync AI difficulty preference:', err)
        );
      }
    },
    [firebaseUser]
  );

  const markGuideSeen = useCallback(
    (gameId: string) => {
      const current = userRef.current.seenGuideIds || [];
      if (current.includes(gameId)) return;
      const updatedGuides = [...current, gameId];
      const next = { ...userRef.current, seenGuideIds: updatedGuides };
      userRef.current = next;
      setUser(next);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void updateUserPreferences(firebaseUser.uid, { seenGuideIds: updatedGuides }, next).catch(
          (err) => console.error('Failed to sync seen guides preference:', err)
        );
      }
    },
    [firebaseUser]
  );

  const toggleSound = useCallback(() => {
    const soundEnabled = !userRef.current.soundEnabled;
    const next = { ...userRef.current, soundEnabled };
    userRef.current = next;
    setUser(next);
    if (firebaseUser?.uid && firebaseUser.emailVerified) {
      void updateUserPreferences(firebaseUser.uid, { soundEnabled }, next).catch((err) =>
        console.error('Failed to sync sound preference:', err)
      );
    }
  }, [firebaseUser]);

  const deleteAccount = useCallback(() => {
    const current = userRef.current;
    const fresh = buildDefaultUserProfile(
      current.id,
      current.username,
      current.email,
      current.authProvider || 'password'
    );
    const { updatedProfile } = applyDailyLoginCheck(fresh);
    userRef.current = updatedProfile;
    setUser(updatedProfile);
    if (firebaseUser?.uid && firebaseUser.emailVerified) {
      void resetUserProgressInDatabase(firebaseUser.uid, updatedProfile);
    }
  }, [firebaseUser]);

  const recordMatchResult = useCallback(
    ({
      gameId,
      gameName,
      result,
      turns,
      durationSeconds,
      difficulty,
      moveHistorySummary,
    }: {
      gameId: GameId;
      gameName: string;
      result: 'win' | 'loss' | 'draw';
      turns: number;
      durationSeconds: number;
      difficulty?: AIDifficulty;
      moveHistorySummary?: string[];
    }) => {
      const prev = userRef.current;
      const gameStats = prev.stats[gameId] || { ...DEFAULT_STATS };
      const gStats = prev.globalStats || { ...DEFAULT_STATS };

      const won = result === 'win';
      const lost = result === 'loss';
      const drawn = result === 'draw';

      const newGameStats: UserStats = {
        gamesPlayed: gameStats.gamesPlayed + 1,
        gamesWon: gameStats.gamesWon + (won ? 1 : 0),
        gamesLost: gameStats.gamesLost + (lost ? 1 : 0),
        gamesDrawn: gameStats.gamesDrawn + (drawn ? 1 : 0),
        winStreak: won ? gameStats.winStreak + 1 : 0,
        bestStreak: won
          ? Math.max(gameStats.bestStreak, gameStats.winStreak + 1)
          : gameStats.bestStreak,
      };

      const newGlobalStats: UserStats = {
        gamesPlayed: gStats.gamesPlayed + 1,
        gamesWon: gStats.gamesWon + (won ? 1 : 0),
        gamesLost: gStats.gamesLost + (lost ? 1 : 0),
        gamesDrawn: gStats.gamesDrawn + (drawn ? 1 : 0),
        winStreak: won ? gStats.winStreak + 1 : 0,
        bestStreak: won
          ? Math.max(gStats.bestStreak, gStats.winStreak + 1)
          : gStats.bestStreak,
      };

      let nextDailyStreak = Math.max(0, prev.dailyStreak || 0);
      let nextBestDailyStreak = Math.max(prev.bestDailyStreak || 0, nextDailyStreak);
      let nextLastChallengeDate = prev.lastChallengeDate || '';
      let nextStreakDates = prev.streakActivityDates || [];
      let didExtendDailyStreak = false;

      if (won) {
        const today = getTodayDateString();
        const yesterday = getYesterdayDateString();
        if (prev.lastChallengeDate !== today) {
          nextDailyStreak = prev.lastChallengeDate === yesterday ? nextDailyStreak + 1 : 1;
          nextBestDailyStreak = Math.max(nextBestDailyStreak, nextDailyStreak);
          nextLastChallengeDate = today;
          nextStreakDates = Array.from(new Set([today, ...nextStreakDates]))
            .sort((a, b) => b.localeCompare(a))
            .slice(0, 365);
          didExtendDailyStreak = true;
        }
      }

      const newRecentGame = {
        id: `match_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        gameId,
        gameName,
        date: Date.now(),
        result,
        turns,
        durationSeconds,
        ...(difficulty ? { difficulty } : {}),
        ...(moveHistorySummary ? { moveHistorySummary } : {}),
      };

      const updatedUser: UserProfile = {
        ...prev,
        dailyStreak: nextDailyStreak,
        bestDailyStreak: nextBestDailyStreak,
        loginStreak: nextDailyStreak,
        bestLoginStreak: nextBestDailyStreak,
        lastChallengeDate: nextLastChallengeDate,
        streakActivityDates: nextStreakDates,
        globalStats: newGlobalStats,
        stats: {
          ...prev.stats,
          [gameId]: newGameStats,
        },
        recentGames: [newRecentGame, ...prev.recentGames.slice(0, 19)],
      };

      const { newBadgesToUnlock } = evaluateAllAchievements(updatedUser);
      const existingBadgeIds = new Set<string>(
        (updatedUser.unlockedBadges || []).map((b) => b.id)
      );
      newBadgesToUnlock.forEach((b) => existingBadgeIds.add(b.id));
      const streakMilestoneBadges = didExtendDailyStreak
        ? evaluateChallengeMilestoneBadges({
            completedCount: updatedUser.completedChallengeIds?.length || 0,
            dailyStreak: nextDailyStreak,
            bestDailyStreak: nextBestDailyStreak,
            points: updatedUser.points || 0,
            existingBadgeIds,
          })
        : [];
      const combinedNewBadges = [...newBadgesToUnlock, ...streakMilestoneBadges];

      if (combinedNewBadges.length > 0) {
        const now = Date.now();
        const badgeTransactions = combinedNewBadges.map((badge, idx) =>
          buildCoinTransaction({
            type: 'credit',
            amount: BADGE_EARNED_COINS,
            reason: `Earned Badge: ${badge.name}`,
            category: 'badge',
            timestamp: now + idx,
          })
        );
        updatedUser.unlockedBadges = [...updatedUser.unlockedBadges, ...combinedNewBadges];
        updatedUser.coins =
          (updatedUser.coins || 0) + combinedNewBadges.length * BADGE_EARNED_COINS;
        updatedUser.coinTransactions = appendCoinTransactions(
          updatedUser.coinTransactions,
          badgeTransactions
        );
      }

      // If this match is part of an active Daily Tournament bracket, resolve & reward it automatically
      const activeTour = activeTournamentMatchRef.current;
      const entrySnap = activeTournamentEntryRef.current;
      if (activeTour && entrySnap && activeTour.tournament.gameId === gameId) {
        const bracket = parseBracketJson(entrySnap.bracketJson);
        if (bracket) {
          const resolution = resolveBracketMatch({
            bracket,
            tournament: activeTour.tournament,
            matchId: activeTour.matchId,
            userResult: result,
            turns,
            durationSeconds,
          });

          const totalChamps =
            getTournamentChampionshipCount(updatedUser) + (resolution.isChampion ? 1 : 0);
          const tourBadges = evaluateTournamentBadges({
            existingBadges: updatedUser.unlockedBadges || [],
            enteredTournament: true,
            reachedFinal: resolution.reachedFinal,
            wonTournament: resolution.isChampion,
            wonEightPlayer:
              resolution.isChampion && activeTour.tournament.bracketSize === 8,
            totalChampionshipsWon: totalChamps,
          });

          const now = Date.now();
          const newCoinTxs: CoinTransaction[] = [];
          const newXpTxs: XpTransaction[] = [];
          const boostApplied = Boolean(
            activeTour.boosted &&
              result === 'win' &&
              resolution.coinsAwarded > 0 &&
              (updatedUser.tournamentBoosts || 0) > 0
          );
          const boostedBonusCoins = boostApplied
            ? Math.round(resolution.coinsAwarded * 0.5)
            : 0;
          const matchCoinsAwarded = resolution.coinsAwarded + boostedBonusCoins;
          let totalCoinsAdded = matchCoinsAwarded;

          if (boostApplied) {
            updatedUser.tournamentBoosts = Math.max(
              0,
              (updatedUser.tournamentBoosts || 0) - 1
            );
          }

          if (matchCoinsAwarded > 0) {
            newCoinTxs.push(
              buildCoinTransaction({
                type: 'credit',
                amount: matchCoinsAwarded,
                reason: resolution.isChampion
                  ? `Tournament Champion: ${activeTour.tournament.title} (${activeTour.roundLabel})${boostApplied ? ' · Boosted +50%' : ''}`
                  : `Tournament Win: ${activeTour.tournament.title} (${activeTour.roundLabel})${boostApplied ? ' · Boosted +50%' : ''}`,
                category: 'tournament',
                timestamp: now,
              })
            );
          }

          if (tourBadges.length > 0) {
            const badgeBonus = tourBadges.length * BADGE_EARNED_COINS;
            totalCoinsAdded += badgeBonus;
            tourBadges.forEach((badge, idx) => {
              newCoinTxs.push(
                buildCoinTransaction({
                  type: 'credit',
                  amount: BADGE_EARNED_COINS,
                  reason: `Earned Badge: ${badge.name}`,
                  category: 'badge',
                  timestamp: now + idx + 1,
                })
              );
            });
            updatedUser.unlockedBadges = [...(updatedUser.unlockedBadges || []), ...tourBadges];
          }

          if (resolution.xpAwarded > 0) {
            newXpTxs.push(
              buildXpTransaction({
                amount: resolution.xpAwarded,
                reason: resolution.isChampion
                  ? `Tournament Champion: ${activeTour.tournament.title}`
                  : `Tournament ${result === 'win' ? 'Win' : result === 'draw' ? 'Draw' : 'Participation'}: ${activeTour.tournament.title} (${activeTour.roundLabel})`,
                category: 'tournament',
                timestamp: now,
              })
            );
          }

          if (totalCoinsAdded > 0) {
            updatedUser.coins = (updatedUser.coins || 0) + totalCoinsAdded;
            updatedUser.coinTransactions = appendCoinTransactions(
              updatedUser.coinTransactions,
              newCoinTxs
            );
          }

          if (resolution.xpAwarded > 0) {
            updatedUser.points = (updatedUser.points || 0) + resolution.xpAwarded;
            updatedUser.xpTransactions = appendXpTransactions(
              updatedUser.xpTransactions,
              newXpTxs
            );
          }

          const updatedEntry: Omit<TournamentEntryDoc, 'uid' | 'createdAt' | 'updatedAt'> = {
            ...entrySnap,
            roundReached: Math.max(entrySnap.roundReached, resolution.roundReached),
            wins: Math.min(3, entrySnap.wins + resolution.winsDelta),
            losses: Math.min(1, entrySnap.losses + resolution.lossesDelta),
            draws: entrySnap.draws + resolution.drawsDelta,
            score: Math.min(10000, entrySnap.score + resolution.scoreDelta),
            status: resolution.status,
            bracketJson: JSON.stringify(resolution.updatedBracket),
          };

          const nextBracketMatch =
            !resolution.isChampion && (result === 'win' || result === 'draw')
              ? findActiveUserMatch(resolution.updatedBracket)
              : null;
          const nextOpponent =
            nextBracketMatch && nextBracketMatch.playerA && nextBracketMatch.playerB
              ? nextBracketMatch.playerA.isUser
                ? nextBracketMatch.playerB
                : nextBracketMatch.playerA
              : null;
          const nextMatch: ActiveTournamentMatch | null =
            nextBracketMatch && nextOpponent
              ? {
                  tournament: activeTour.tournament,
                  mode: activeTour.mode,
                  matchId: nextBracketMatch.id,
                  round: nextBracketMatch.round,
                  roundLabel: getRoundLabel(
                    nextBracketMatch.round,
                    resolution.updatedBracket.totalRounds
                  ),
                  opponent: nextOpponent,
                  difficulty: nextBracketMatch.difficulty,
                  boosted: false,
                }
              : null;

          activeTournamentMatchRef.current = null;
          activeTournamentEntryRef.current = null;
          setActiveTournamentMatch(null);
          setLastTournamentOutcome({
            gameId: activeTour.tournament.gameId,
            tournamentTitle: activeTour.tournament.title,
            roundLabel: activeTour.roundLabel,
            opponentName: activeTour.opponent.name,
            result,
            coinsAwarded: totalCoinsAdded,
            xpAwarded: resolution.xpAwarded,
            newBadges: tourBadges,
            tournamentStatus: resolution.status,
            nextRoundLabel: resolution.nextRoundLabel,
            isChampion: resolution.isChampion,
            nextMatch,
            updatedEntry: nextMatch ? updatedEntry : null,
          });

          if (firebaseUser?.uid && firebaseUser.emailVerified) {
            void saveTournamentEntry(firebaseUser.uid, updatedEntry).catch((err) => {
              console.error('Failed to persist tournament match update:', err);
            });
          }
        }
      }

      userRef.current = updatedUser;
      setUser(updatedUser);

      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void recordMatchToDatabase(firebaseUser.uid, newRecentGame, updatedUser).catch((err) => {
          console.error('Failed to record match to Firestore:', err);
        });
      }
    },
    [firebaseUser]
  );

  const completeDailyChallenge = useCallback(
    (challenge: DailyChallenge, options?: { skipSave?: boolean }) => {
      const prev = userRef.current;
      const today = getTodayDateString();
      const pointsToAward = challenge.points || 100;
      const newlyEarnedBadges: Badge[] = [];

      if (prev.completedChallengeIds.includes(challenge.id)) {
        return {
          pointsAwarded: 0,
          coinsAwarded: 0,
          newBadges: [],
          newStreak: prev.dailyStreak ?? 0,
        };
      }

      const isTodayChallenge = challenge.date === today;
      let newStreak = prev.dailyStreak ?? 0;
      let nextLastChallengeDate = prev.lastChallengeDate || '';

      if (isTodayChallenge) {
        if (!prev.lastChallengeDate) {
          newStreak = 1;
        } else if (prev.lastChallengeDate === today) {
          newStreak = prev.dailyStreak ?? 0;
        } else {
          const yStr = getYesterdayDateString();
          newStreak = prev.lastChallengeDate === yStr ? (prev.dailyStreak || 0) + 1 : 1;
        }
        nextLastChallengeDate = today;
      }

      const updatedPoints = (prev.points || 0) + pointsToAward;
      const currentBadges = [...(prev.unlockedBadges || [])];
      const existingIds = new Set<string>(currentBadges.map((b) => b.id));
      const nextCompletedCount = prev.completedChallengeIds.length + 1;
      const nextBestDailyStreak = Math.max(prev.bestDailyStreak || 0, prev.dailyStreak || 0, newStreak);

      const grantChallengeBadge = (badgeId: string) => {
        if (existingIds.has(badgeId)) return;
        const def = ALL_BADGES.find((x) => x.id === badgeId);
        if (!def) return;
        const unlocked = { ...def, unlockedAt: Date.now() };
        currentBadges.push(unlocked);
        newlyEarnedBadges.push(unlocked);
        existingIds.add(badgeId);
      };

      if (challenge.badgeReward && !existingIds.has(challenge.badgeReward.id)) {
        const b = { ...challenge.badgeReward, unlockedAt: Date.now() };
        currentBadges.push(b);
        newlyEarnedBadges.push(b);
        existingIds.add(b.id);
      }

      if (!isTodayChallenge) {
        grantChallengeBadge('archive_scholar');
      }
      if (challenge.difficulty === 'Hard') {
        grantChallengeBadge('hard_puzzle_victor');
      }
      if (challenge.gameId === 'sudoku') {
        grantChallengeBadge('sudoku_savant');
      }

      const milestoneBadges = evaluateChallengeMilestoneBadges({
        completedCount: nextCompletedCount,
        dailyStreak: newStreak,
        bestDailyStreak: nextBestDailyStreak,
        points: updatedPoints,
        existingBadgeIds: existingIds,
      });
      for (const b of milestoneBadges) {
        currentBadges.push(b);
        newlyEarnedBadges.push(b);
      }

      const coinsAwarded =
        CHALLENGE_COMPLETION_COINS + newlyEarnedBadges.length * BADGE_EARNED_COINS;
      const now = Date.now();
      const newTransactions: CoinTransaction[] = [
        buildCoinTransaction({
          type: 'credit',
          amount: CHALLENGE_COMPLETION_COINS,
          reason: isTodayChallenge
            ? `Completed Today's Daily Challenge: ${challenge.title}`
            : `Completed Previous-Day Puzzle (${challenge.date}): ${challenge.title}`,
          category: 'challenge',
          timestamp: now,
        }),
        ...newlyEarnedBadges.map((badge, idx) =>
          buildCoinTransaction({
            type: 'credit',
            amount: BADGE_EARNED_COINS,
            reason: `Earned Badge: ${badge.name}`,
            category: 'badge',
            timestamp: now + idx + 1,
          })
        ),
      ];

      const newXpEntry = buildXpTransaction({
        amount: pointsToAward,
        reason: isTodayChallenge
          ? `Completed Today's Daily Challenge: ${challenge.title}`
          : `Completed Previous-Day Puzzle (${challenge.date}): ${challenge.title}`,
        category: 'challenge',
        timestamp: now,
      });

      const nextStreakDates = isTodayChallenge
        ? Array.from(new Set([today, ...(prev.streakActivityDates || [])]))
            .sort((a, b) => b.localeCompare(a))
            .slice(0, 365)
        : prev.streakActivityDates || [];

      const updatedUser: UserProfile = {
        ...prev,
        points: updatedPoints,
        coins: (prev.coins || 0) + coinsAwarded,
        dailyStreak: newStreak,
        bestDailyStreak: nextBestDailyStreak,
        loginStreak: newStreak,
        bestLoginStreak: nextBestDailyStreak,
        lastChallengeDate: nextLastChallengeDate,
        streakActivityDates: nextStreakDates,
        completedChallengeIds: [...prev.completedChallengeIds, challenge.id],
        coinTransactions: appendCoinTransactions(prev.coinTransactions, newTransactions),
        xpTransactions: appendXpTransactions(prev.xpTransactions, [newXpEntry]),
        unlockedBadges: currentBadges,
      };

      userRef.current = updatedUser;
      setUser(updatedUser);

      if (!options?.skipSave && firebaseUser?.uid && firebaseUser.emailVerified) {
        void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
          console.error('Failed to save daily challenge progress:', err);
        });
      }

      return {
        pointsAwarded: pointsToAward,
        coinsAwarded,
        newBadges: newlyEarnedBadges,
        newStreak,
      };
    },
    [firebaseUser]
  );

  const unlockArchiveChallenge = useCallback(
    (
      challengeId: string,
      cost: number = ARCHIVE_UNLOCK_COST,
      metadata?: { title?: string; date?: string }
    ) => {
      const prev = userRef.current;
      if (
        prev.completedChallengeIds.includes(challengeId) ||
        (prev.unlockedChallengeIds || []).includes(challengeId)
      ) {
        return { success: true };
      }

      const currentCoins = prev.coins || 0;
      if (currentCoins < cost) {
        return {
          success: false,
          error: `You need ${cost} Coins to unlock this past puzzle. You currently have ${currentCoins} Coins.`,
        };
      }

      const reasonTitle = metadata?.title
        ? `Unlocked Previous-Day Puzzle: ${metadata.title}${metadata.date ? ` (${metadata.date})` : ''}`
        : `Unlocked Previous-Day Puzzle (${challengeId})`;

      const debitTx = buildCoinTransaction({
        type: 'debit',
        amount: cost,
        reason: reasonTitle,
        category: 'archive_unlock',
        timestamp: Date.now(),
      });

      const updatedUser: UserProfile = {
        ...prev,
        coins: currentCoins - cost,
        unlockedChallengeIds: [...(prev.unlockedChallengeIds || []), challengeId],
        coinTransactions: appendCoinTransactions(prev.coinTransactions, [debitTx]),
      };

      userRef.current = updatedUser;
      setUser(updatedUser);

      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
          console.error('Failed to save archive unlock:', err);
        });
      }

      return { success: true };
    },
    [firebaseUser]
  );

  const purchaseShopTheme = useCallback(
    (themeId: ThemeId): { success: boolean; error?: string } => {
      const prev = userRef.current;
      if (isThemeUnlocked(prev, themeId)) return { success: true };
      const item = SHOP_THEMES.find((t) => t.id === themeId);
      if (!item) return { success: false, error: 'Theme not available in shop.' };
      const currentCoins = prev.coins || 0;
      if (currentCoins < item.cost) {
        return {
          success: false,
          error: `You need ${item.cost} coins to unlock ${THEMES[themeId].name}.`,
        };
      }
      const debitTx = buildCoinTransaction({
        type: 'debit',
        amount: item.cost,
        reason: `Unlocked Board Theme: ${THEMES[themeId].name}`,
        category: 'shop_purchase',
        timestamp: Date.now(),
      });
      const updatedUser: UserProfile = {
        ...prev,
        coins: currentCoins - item.cost,
        ownedThemes: Array.from(new Set([...(prev.ownedThemes || []), themeId])),
        coinTransactions: appendCoinTransactions(prev.coinTransactions, [debitTx]),
      };
      userRef.current = updatedUser;
      setUser(updatedUser);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
          console.error('Failed to save theme purchase:', err);
        });
      }
      return { success: true };
    },
    [firebaseUser]
  );

  const purchaseShopAvatar = useCallback(
    (avatar: string): { success: boolean; error?: string } => {
      const prev = userRef.current;
      if (isAvatarUnlocked(prev, avatar)) return { success: true };
      const item = SHOP_AVATARS.find((a) => a.emoji === avatar);
      if (!item) return { success: false, error: 'Avatar not available in shop.' };
      const currentCoins = prev.coins || 0;
      if (currentCoins < item.cost) {
        return {
          success: false,
          error: `You need ${item.cost} coins to unlock ${item.name}.`,
        };
      }
      const debitTx = buildCoinTransaction({
        type: 'debit',
        amount: item.cost,
        reason: `Unlocked Avatar: ${item.name} (${item.emoji})`,
        category: 'shop_purchase',
        timestamp: Date.now(),
      });
      const updatedUser: UserProfile = {
        ...prev,
        coins: currentCoins - item.cost,
        ownedAvatars: Array.from(new Set([...(prev.ownedAvatars || []), avatar])),
        coinTransactions: appendCoinTransactions(prev.coinTransactions, [debitTx]),
      };
      userRef.current = updatedUser;
      setUser(updatedUser);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
          console.error('Failed to save avatar purchase:', err);
        });
      }
      return { success: true };
    },
    [firebaseUser]
  );

  const purchaseShopConsumable = useCallback(
    (
      itemId: 'streak_freeze' | 'hint_token' | 'tournament_boost'
    ): { success: boolean; error?: string } => {
      const prev = userRef.current;
      const item = SHOP_CONSUMABLES.find((c) => c.id === itemId);
      if (!item) return { success: false, error: 'Item not available in shop.' };
      const currentCoins = prev.coins || 0;
      if (currentCoins < item.cost) {
        return {
          success: false,
          error: `You need ${item.cost} coins to buy ${item.name}.`,
        };
      }
      const debitTx = buildCoinTransaction({
        type: 'debit',
        amount: item.cost,
        reason: `Bought ${item.quantity > 1 ? `${item.quantity}× ` : ''}${item.name}`,
        category: 'shop_purchase',
        timestamp: Date.now(),
      });
      const updatedUser: UserProfile = {
        ...prev,
        coins: currentCoins - item.cost,
        coinTransactions: appendCoinTransactions(prev.coinTransactions, [debitTx]),
        ...(itemId === 'streak_freeze'
          ? { streakFreezes: Math.min(999, (prev.streakFreezes || 0) + item.quantity) }
          : itemId === 'hint_token'
          ? { hintTokens: Math.min(999, (prev.hintTokens || 0) + item.quantity) }
          : { tournamentBoosts: Math.min(999, (prev.tournamentBoosts || 0) + item.quantity) }),
      };
      userRef.current = updatedUser;
      setUser(updatedUser);
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
          console.error('Failed to save consumable purchase:', err);
        });
      }
      return { success: true };
    },
    [firebaseUser]
  );

  const consumeHintToken = useCallback((): boolean => {
    const prev = userRef.current;
    const count = prev.hintTokens || 0;
    if (count <= 0) return false;
    const updatedUser: UserProfile = {
      ...prev,
      hintTokens: count - 1,
    };
    userRef.current = updatedUser;
    setUser(updatedUser);
    if (firebaseUser?.uid && firebaseUser.emailVerified) {
      void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
        console.error('Failed to consume hint token:', err);
      });
    }
    return true;
  }, [firebaseUser]);

  const consumeTournamentBoost = useCallback((): boolean => {
    const prev = userRef.current;
    const count = prev.tournamentBoosts || 0;
    if (count <= 0) return false;
    const updatedUser: UserProfile = {
      ...prev,
      tournamentBoosts: count - 1,
    };
    userRef.current = updatedUser;
    setUser(updatedUser);
    if (firebaseUser?.uid && firebaseUser.emailVerified) {
      void saveUserProgress(firebaseUser.uid, updatedUser).catch((err) => {
        console.error('Failed to consume tournament boost:', err);
      });
    }
    return true;
  }, [firebaseUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        accountDetails,
        authStatus,
        authError,
        isAuthSubmitting,
        clearAuthError,
        isAuthModalOpen,
        setAuthModalOpen,
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        resendVerificationEmail,
        refreshVerificationStatus,
        sendPasswordReset,
        signOutUser,
        updateUsername,
        updateAvatar,
        updateTheme,
        updateAiDifficulty,
        markGuideSeen,
        toggleSound,
        deleteAccount,
        recordMatchResult,
        completeDailyChallenge,
        unlockArchiveChallenge,
        referralCode,
        sentReferrals,
        joinedReferral,
        referralNotice,
        clearReferralNotice,
        activeTournamentMatch,
        startTournamentMatch,
        clearActiveTournamentMatch,
        lastTournamentOutcome,
        clearLastTournamentOutcome,
        awardTournamentEntryBadge,
        purchaseShopTheme,
        purchaseShopAvatar,
        purchaseShopConsumable,
        consumeHintToken,
        consumeTournamentBoost,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
