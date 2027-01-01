import React, { useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { ThemeId } from '../types/theme';
import { MatchHistoryEntry } from '../types';
import { fetchUserMatches } from '../services/firestoreService';
import {
  ArrowLeft,
  Trophy,
  Award,
  Flame,
  Trash2,
  Edit2,
  Check,
  Sparkles,
  Palette,
  CheckCircle2,
  Calendar,
  Gift,
  ShieldCheck,
  LogOut,
  Mail,
  Coins,
  Target,
  Copy,
  Share2,
  Users,
  Link2,
  Swords,
  Lock,
  ShoppingBag,
  BarChart3,
  User as UserIcon,
  Settings,
  Lightbulb,
  Snowflake,
  Zap,
} from 'lucide-react';
import Badge from './Badge';
import { ALL_BADGES } from '../services/challengeService';
import { TOURNAMENT_BADGE_IDS } from '../services/tournamentService';
import {
  evaluateAllAchievements,
  LOGIN_STREAK_BONUSES,
  getLoginBonusForStreak,
} from '../services/achievementService';
import { getRankProgress } from '../services/xpService';
import {
  REFERRER_REWARD_COINS,
  REFERRED_REWARD_COINS,
  buildReferralShareUrl,
} from '../services/referralService';
import {
  FREE_AVATARS,
  SHOP_AVATARS,
  SHOP_CONSUMABLES,
  SHOP_THEMES,
  isAvatarUnlocked,
  isThemeUnlocked,
} from '../services/shopService';
import { PaginationControls } from './PaginationControls';

type ProfileTab = 'profile' | 'stats' | 'badges' | 'settings';

function formatRecordDateTime(timestamp: number): string {
  try {
    const d = new Date(timestamp);
    const datePart = d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const timePart = d.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${datePart} · ${timePart}`;
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

function formatRecordDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

interface ProfilePageProps {
  onBack: () => void;
  onDeleteRequest: () => void;
  onOpenCoins?: () => void;
  onOpenMatches?: () => void;
  initialTab?: ProfileTab;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  onBack,
  onDeleteRequest,
  onOpenCoins,
  onOpenMatches,
  initialTab = 'profile',
}) => {
  const {
    user,
    firebaseUser,
    accountDetails,
    updateUsername,
    updateAvatar,
    updateTheme,
    signOutUser,
    referralCode,
    sentReferrals,
    joinedReferral,
    purchaseShopTheme,
    purchaseShopAvatar,
    purchaseShopConsumable,
  } = useContext(AuthContext);
  const { theme, currentTheme, setTheme, availableThemes } = useContext(ThemeContext);

  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(user.username);
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const [achievementFilter, setAchievementFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [achievementCategory, setAchievementCategory] = useState<
    'all' | 'Progression' | 'Skill' | 'Mastery'
  >('all');
  const [matchPage, setMatchPage] = useState(1);
  const [matchPageSize, setMatchPageSize] = useState(5);
  const [cloudMatches, setCloudMatches] = useState<MatchHistoryEntry[] | null>(null);
  const [isLoadingBestMoves, setIsLoadingBestMoves] = useState(false);
  const [bestMovesMode, setBestMovesMode] = useState<'games' | 'challenges'>('games');
  const [hasPickedBestMode, setHasPickedBestMode] = useState(false);
  const [shopFeedback, setShopFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    if (!firebaseUser?.uid || !firebaseUser.emailVerified) return;
    setIsLoadingBestMoves(true);
    fetchUserMatches(firebaseUser.uid)
      .then((records) => {
        if (active) setCloudMatches(records);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingBestMoves(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, firebaseUser?.emailVerified]);

  const showShopMessage = (type: 'ok' | 'err', text: string) => {
    setShopFeedback({ type, text });
    window.setTimeout(() => {
      setShopFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  };

  const handleSelectTheme = (themeId: ThemeId) => {
    if (!isThemeUnlocked(user, themeId)) {
      const item = SHOP_THEMES.find((t) => t.id === themeId);
      if (item) {
        const res = purchaseShopTheme(themeId);
        if (!res.success) {
          showShopMessage('err', res.error || 'Not enough coins to unlock this theme.');
          return;
        }
        showShopMessage('ok', `Unlocked and applied theme!`);
      } else {
        return;
      }
    }
    setTheme(themeId);
    updateTheme(themeId);
  };

  const handleBuyAvatar = (emoji: string, name: string) => {
    if (isAvatarUnlocked(user, emoji)) {
      updateAvatar(emoji);
      showShopMessage('ok', `Equipped ${name} ${emoji}`);
      return;
    }
    const res = purchaseShopAvatar(emoji);
    if (!res.success) {
      showShopMessage('err', res.error || 'Not enough coins.');
      return;
    }
    updateAvatar(emoji);
    showShopMessage('ok', `Unlocked and equipped ${name} ${emoji}!`);
  };

  const handleBuyConsumable = (
    id: 'streak_freeze' | 'hint_token' | 'tournament_boost',
    name: string
  ) => {
    const res = purchaseShopConsumable(id);
    if (!res.success) {
      showShopMessage('err', res.error || 'Not enough coins.');
      return;
    }
    showShopMessage('ok', `Added ${name} to your inventory!`);
  };

  const achievementSummary = evaluateAllAchievements(user);
  const filteredAchievements = achievementSummary.evaluations.filter((ev) => {
    if (achievementCategory !== 'all' && ev.achievement.category !== achievementCategory) {
      return false;
    }
    if (achievementFilter === 'unlocked') return ev.isUnlocked;
    if (achievementFilter === 'locked') return !ev.isUnlocked;
    return true;
  });

  const tournamentBadgeIdSet = new Set<string>(TOURNAMENT_BADGE_IDS);
  const tournamentBadges = ALL_BADGES.filter((b) => tournamentBadgeIdSet.has(b.id));
  const dailyChallengeBadges = ALL_BADGES.filter((b) => !tournamentBadgeIdSet.has(b.id));
  const tournamentBadgesUnlockedCount = tournamentBadges.filter((b) =>
    user.unlockedBadges?.some((u) => u.id === b.id)
  ).length;
  const challengeBadgesUnlockedCount = dailyChallengeBadges.filter((b) =>
    user.unlockedBadges?.some((u) => u.id === b.id)
  ).length;

  const unlockedAvatarList = useMemo(
    () => Array.from(new Set([...FREE_AVATARS, ...(user.ownedAvatars || [])])),
    [user.ownedAvatars]
  );

  const dailyStreak = Math.max(0, user.dailyStreak ?? 0);
  const bestDailyStreak = Math.max(user.bestDailyStreak ?? 0, dailyStreak);
  const totalLoginDays = user.totalLoginDays || 1;
  const todaysLoginBonus =
    user.lastLoginBonus?.pointsAwarded ?? getLoginBonusForStreak(Math.max(1, dailyStreak));
  const nextLoginBonus = getLoginBonusForStreak(Math.max(1, dailyStreak) + 1);

  const handleSaveName = () => {
    if (tempName.trim()) {
      updateUsername(tempName.trim());
    }
    setIsEditingName(false);
  };

  const winRate =
    user.globalStats.gamesPlayed > 0
      ? Math.round((user.globalStats.gamesWon / user.globalStats.gamesPlayed) * 100)
      : 0;

  const recentGames = user.recentGames || [];
  const totalMatchPages = Math.max(1, Math.ceil(recentGames.length / matchPageSize));
  const safeMatchPage = Math.min(matchPage, totalMatchPages);
  const paginatedRecentGames = recentGames.slice(
    (safeMatchPage - 1) * matchPageSize,
    safeMatchPage * matchPageSize
  );

  const { lobbyLeastMoves, challengeLeastMoves } = useMemo(() => {
    const mergedMap = new Map<string, MatchHistoryEntry>();
    for (const m of user.recentGames || []) mergedMap.set(m.id, m);
    if (cloudMatches) {
      for (const m of cloudMatches) mergedMap.set(m.id, m);
    }

    const pickBetter = (
      current: MatchHistoryEntry | undefined,
      candidate: MatchHistoryEntry
    ): MatchHistoryEntry => {
      if (!current) return candidate;
      if (candidate.turns !== current.turns) {
        return candidate.turns < current.turns ? candidate : current;
      }
      if (candidate.durationSeconds !== current.durationSeconds) {
        return candidate.durationSeconds < current.durationSeconds ? candidate : current;
      }
      return candidate.date > current.date ? candidate : current;
    };

    const lobbyBest = new Map<string, MatchHistoryEntry>();
    const challengeBest = new Map<string, MatchHistoryEntry>();

    for (const match of mergedMap.values()) {
      if (match.result !== 'win' || !match.turns || match.turns <= 0) continue;
      if (match.gameName.startsWith('Daily:')) {
        const key = `${match.gameId}::${match.gameName}`;
        challengeBest.set(key, pickBetter(challengeBest.get(key), match));
      } else {
        lobbyBest.set(match.gameId, pickBetter(lobbyBest.get(match.gameId), match));
      }
    }

    const sortRecords = (arr: MatchHistoryEntry[]) =>
      arr.sort(
        (a, b) => a.turns - b.turns || a.durationSeconds - b.durationSeconds || b.date - a.date
      );

    return {
      lobbyLeastMoves: sortRecords(Array.from(lobbyBest.values())),
      challengeLeastMoves: sortRecords(Array.from(challengeBest.values())),
    };
  }, [user.recentGames, cloudMatches]);

  useEffect(() => {
    if (!hasPickedBestMode && lobbyLeastMoves.length === 0 && challengeLeastMoves.length > 0) {
      setBestMovesMode('challenges');
    }
  }, [hasPickedBestMode, lobbyLeastMoves.length, challengeLeastMoves.length]);

  const activeLeastMoves = bestMovesMode === 'games' ? lobbyLeastMoves : challengeLeastMoves;
  const rankProgress = getRankProgress(user.points || 0);
  const shareUrl = referralCode ? buildReferralShareUrl(referralCode) : '';
  const totalReferralCoins = sentReferrals.reduce(
    (acc, r) => acc + (r.referrerCoins || REFERRER_REWARD_COINS),
    0
  );

  const handleCopyText = async (text: string, target: 'code' | 'link') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedTarget(target);
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === target ? null : prev));
    }, 2200);
  };

  const handleShareInvite = async () => {
    if (!shareUrl || !referralCode) return;
    const shareData = {
      title: 'Join me on BoardBeacon',
      text: `Play classic board games on BoardBeacon! Use my invite code ${referralCode} when you sign up to get +${REFERRED_REWARD_COINS} bonus coins.`,
      url: shareUrl,
    };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch {}
    }
    await handleCopyText(shareUrl, 'link');
  };

  const tabs: Array<{
    id: ProfileTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'profile', label: 'Profile', icon: UserIcon },
    { id: 'stats', label: 'Stats', icon: BarChart3 },
    { id: 'badges', label: 'Badges', icon: Award },
    { id: 'settings', label: 'Settings & Shop', icon: Settings },
  ];

  const getConsumableIcon = (id: 'streak_freeze' | 'hint_token' | 'tournament_boost') => {
    if (id === 'streak_freeze') return Snowflake;
    if (id === 'hint_token') return Lightbulb;
    return Zap;
  };

  const getConsumableCount = (id: 'streak_freeze' | 'hint_token' | 'tournament_boost') => {
    if (id === 'streak_freeze') return user.streakFreezes || 0;
    if (id === 'hint_token') return user.hintTokens || 0;
    return user.tournamentBoosts || 0;
  };

  return (
    <div className="w-full flex flex-col gap-5 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          style={{
            backgroundColor: 'var(--theme-surface-card)',
            borderColor: 'var(--theme-border-hairline)',
            color: 'var(--theme-text-primary)',
          }}
          className="px-3.5 py-2 rounded-xl border hover:opacity-90 flex items-center gap-2 text-xs font-semibold transition-opacity cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lobby</span>
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="px-3 py-1.5 rounded-xl border hover:border-yellow-400/60 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            title="Open Coin Shop"
          >
            <Coins className="w-3.5 h-3.5 text-yellow-400" />
            <span className="font-mono tabular-nums text-yellow-400">{user.coins ?? 0}</span>
            <span className="text-[var(--theme-text-secondary)]">coins</span>
          </button>
          <h1 className="text-lg font-bold text-[var(--theme-text-primary)] hidden sm:block">
            Player Profile
          </h1>
        </div>
      </div>

      {/* Clean Tab Navigation */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card)',
          borderColor: 'var(--theme-border-hairline)',
        }}
        className="flex items-center gap-1 p-1.5 rounded-2xl border overflow-x-auto"
        role="tablist"
        aria-label="Profile sections"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              style={
                isActive
                  ? {
                      backgroundColor: 'var(--theme-accent-primary)',
                      color: currentTheme.category === 'light' ? '#ffffff' : '#020617',
                    }
                  : undefined
              }
              className={`flex-1 min-w-fit px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'shadow-sm'
                  : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] hover:bg-[var(--theme-bg-canvas)]/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Shop Feedback Toast */}
      {shopFeedback && (
        <div
          className={`px-4 py-2.5 rounded-2xl border text-xs font-semibold ${
            shopFeedback.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}
        >
          {shopFeedback.text}
        </div>
      )}

      {/* TAB 1: PROFILE */}
      {activeTab === 'profile' && (
        <div className="flex flex-col gap-6">
          {/* Player Identity Card */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col sm:flex-row items-center sm:items-start gap-6"
          >
            {/* Avatar Quick Switcher */}
            <div className="flex flex-col items-center gap-2.5">
              <div
                style={{
                  backgroundColor: 'var(--theme-accent-glow)',
                  borderColor: 'var(--theme-accent-primary)',
                }}
                className="w-20 h-20 rounded-2xl border-2 flex items-center justify-center text-4xl shadow-inner"
              >
                {user.avatar || '🎲'}
              </div>
              <div className="flex gap-1.5 flex-wrap justify-center max-w-[160px]">
                {unlockedAvatarList.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => updateAvatar(av)}
                    className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                      user.avatar === av
                        ? 'bg-[var(--theme-accent-primary)]/30 ring-1 ring-[var(--theme-accent-primary)]'
                        : 'bg-[var(--theme-bg-canvas)] border border-[var(--theme-border-hairline)]'
                    }`}
                  >
                    {av}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-[11px] font-semibold text-[var(--theme-accent-primary)] hover:underline cursor-pointer"
              >
                Unlock more avatars
              </button>
            </div>

            {/* User Details & Quick Stats */}
            <div className="flex-1 text-center sm:text-left flex flex-col gap-3 min-w-0">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                {isEditingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tempName}
                      onChange={(e) => setTempName(e.target.value)}
                      className="bg-[var(--theme-bg-canvas)] border border-[var(--theme-accent-primary)] rounded-lg px-2.5 py-1 text-sm text-[var(--theme-text-primary)] focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      style={{
                        backgroundColor: 'var(--theme-accent-primary)',
                        color: currentTheme.category === 'light' ? '#fff' : '#020617',
                      }}
                      className="p-1.5 rounded-lg cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold text-[var(--theme-text-primary)] truncate">
                      {user.username}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setTempName(user.username);
                        setIsEditingName(true);
                      }}
                      className="p-1 rounded-lg text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)] cursor-pointer"
                      aria-label="Edit username"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-xs text-[var(--theme-text-secondary)]">
                {(accountDetails?.email || user.email) && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                    <span>{accountDetails?.email || user.email}</span>
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified {accountDetails?.role || 'Player'}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className={`inline-flex items-center gap-1 font-semibold ${rankProgress.currentTier.accentText}`}>
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {rankProgress.currentTier.title} ({rankProgress.tierNumber}/{rankProgress.totalTiers})
                  </span>
                </span>
              </div>

              {/* Quick Stat Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-2">
                <div className="bg-[var(--theme-bg-canvas)]/70 p-2.5 rounded-xl border border-[var(--theme-border-hairline)] text-center">
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    XP Points
                  </span>
                  <span className="text-lg font-bold text-amber-400 font-mono tabular-nums">
                    {user.points || 0}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenCoins}
                  className="bg-[var(--theme-bg-canvas)]/70 hover:bg-[var(--theme-bg-canvas)] p-2.5 rounded-xl border border-[var(--theme-border-hairline)] hover:border-yellow-400/60 text-center transition-colors cursor-pointer"
                  title="View coin additions and deductions"
                >
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    Coins
                  </span>
                  <span className="text-lg font-bold text-yellow-400 font-mono tabular-nums flex items-center justify-center gap-1">
                    <Coins className="w-4 h-4" />
                    {user.coins ?? 0}
                  </span>
                </button>
                <div
                  className="bg-[var(--theme-bg-canvas)]/70 p-2.5 rounded-xl border border-[var(--theme-border-hairline)] text-center"
                  title="Best daily win streak (matches Leaderboard)"
                >
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    Best Streak
                  </span>
                  <span className="text-lg font-bold text-amber-400 font-mono tabular-nums flex items-center justify-center gap-1">
                    <Flame className="w-4 h-4" />
                    {bestDailyStreak}d
                  </span>
                </div>
                <div
                  className="bg-[var(--theme-bg-canvas)]/70 p-2.5 rounded-xl border border-[var(--theme-border-hairline)] text-center"
                  title="Consecutive days winning at least 1 game (Lobby, Daily Challenge, or Tournament)"
                >
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    Daily Streak
                  </span>
                  <span className="text-lg font-bold text-orange-400 font-mono tabular-nums flex items-center justify-center gap-1">
                    <Flame className="w-4 h-4 fill-current" />
                    {dailyStreak}d
                  </span>
                </div>
                <div className="bg-[var(--theme-bg-canvas)]/70 p-2.5 rounded-xl border border-[var(--theme-border-hairline)] text-center">
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    Matches
                  </span>
                  <span className="text-lg font-bold text-[var(--theme-text-primary)] font-mono tabular-nums">
                    {user.globalStats.gamesPlayed}
                  </span>
                </div>
                <div className="bg-[var(--theme-bg-canvas)]/70 p-2.5 rounded-xl border border-[var(--theme-border-hairline)] text-center">
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    Victories
                  </span>
                  <span className="text-lg font-bold text-emerald-400 font-mono tabular-nums">
                    {user.globalStats.gamesWon}
                  </span>
                </div>
                <div className="bg-[var(--theme-bg-canvas)]/70 p-2.5 rounded-xl border border-[var(--theme-border-hairline)] text-center col-span-2 sm:col-span-1">
                  <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                    Win Rate
                  </span>
                  <span className="text-lg font-bold text-[var(--theme-accent-primary)] font-mono tabular-nums">
                    {winRate}%
                  </span>
                </div>
              </div>

              {/* Active Power-Up Inventory Row */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 pt-1 text-xs text-[var(--theme-text-secondary)]">
                <span>
                  Streak Freezes:{' '}
                  <strong className="font-mono tabular-nums text-[var(--theme-text-primary)]">
                    {user.streakFreezes || 0}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Hint Tokens:{' '}
                  <strong className="font-mono tabular-nums text-[var(--theme-text-primary)]">
                    {user.hintTokens || 0}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Tournament Boosts:{' '}
                  <strong className="font-mono tabular-nums text-[var(--theme-text-primary)]">
                    {user.tournamentBoosts || 0}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Daily Login Streak Tracker */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[var(--theme-text-primary)]">
                      Daily Streak · {dailyStreak} {dailyStreak === 1 ? 'Day' : 'Days'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                    Best: <span className="font-semibold text-[var(--theme-text-primary)]">{bestDailyStreak}d</span> · Total visits:{' '}
                    <span className="font-semibold text-[var(--theme-text-primary)]">{totalLoginDays}</span>
                  </p>
                </div>
              </div>
              <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5" />
                <span>+{todaysLoginBonus} XP Claimed Today · Next +{nextLoginBonus} XP</span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {LOGIN_STREAK_BONUSES.map((bonus, idx) => {
                const dayNum = idx + 1;
                const isCompleted = dailyStreak >= dayNum;
                const isCurrentDay =
                  dailyStreak >= LOGIN_STREAK_BONUSES.length
                    ? dayNum === LOGIN_STREAK_BONUSES.length
                    : dailyStreak === dayNum;
                return (
                  <div
                    key={dayNum}
                    className={`rounded-xl p-2 border text-center flex flex-col items-center justify-center gap-0.5 ${
                      isCurrentDay
                        ? 'bg-amber-500/15 border-amber-400/60'
                        : isCompleted
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : 'bg-[var(--theme-bg-canvas)]/60 border-[var(--theme-border-hairline)] opacity-65'
                    }`}
                  >
                    <span className="text-[10px] font-bold text-[var(--theme-text-secondary)]">
                      {dayNum === 7 ? 'Day 7+' : `Day ${dayNum}`}
                    </span>
                    <span
                      className={`text-xs font-extrabold font-mono tabular-nums ${
                        isCurrentDay
                          ? 'text-amber-400'
                          : isCompleted
                          ? 'text-emerald-400'
                          : 'text-[var(--theme-text-primary)]'
                      }`}
                    >
                      +{bonus}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Invite Friends & Referral Rewards */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--theme-text-primary)]">
                    Invite Friends &amp; Earn Coins
                  </h3>
                  <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                    You earn <strong className="text-amber-400">+{REFERRER_REWARD_COINS} Coins</strong> and your friend gets{' '}
                    <strong className="text-emerald-400">+{REFERRED_REWARD_COINS} Coins</strong> when they verify.
                  </p>
                </div>
              </div>
              {onOpenCoins && (
                <button
                  type="button"
                  onClick={onOpenCoins}
                  className="text-xs font-semibold text-amber-400 hover:underline self-start sm:self-auto cursor-pointer"
                >
                  Coin Ledger
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 py-3 border-y border-[var(--theme-border-hairline)] text-xs">
              <div>
                <span className="text-[var(--theme-text-secondary)] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                  <span>Friends Joined</span>
                </span>
                <span className="text-xl font-bold text-[var(--theme-text-primary)] font-mono tabular-nums">
                  {sentReferrals.length}
                </span>
              </div>
              <div>
                <span className="text-[var(--theme-text-secondary)] flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-yellow-400" />
                  <span>Coins Earned</span>
                </span>
                <span className="text-xl font-bold text-yellow-400 font-mono tabular-nums">
                  +{totalReferralCoins}
                </span>
              </div>
              <div>
                <span className="text-[var(--theme-text-secondary)] block">Per Invite</span>
                <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-[var(--theme-text-primary)]">
                  +{REFERRER_REWARD_COINS} / +{REFERRED_REWARD_COINS}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)] rounded-2xl p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--theme-text-secondary)] block">Your Code</span>
                  <span className="text-sm font-black font-mono tracking-widest text-[var(--theme-text-primary)] block truncate">
                    {referralCode || 'LOADING...'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!referralCode}
                  onClick={() => void handleCopyText(referralCode, 'code')}
                  className="px-3 py-1.5 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-xs font-semibold text-[var(--theme-text-primary)] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedTarget === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTarget === 'code' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="md:col-span-8 border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)] rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] text-[var(--theme-text-secondary)] flex items-center gap-1">
                    <Link2 className="w-3 h-3" />
                    <span>Invite Link</span>
                  </span>
                  <span className="text-xs font-mono text-[var(--theme-text-primary)] block truncate mt-0.5">
                    {shareUrl || 'Generating invite link...'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!shareUrl}
                    onClick={() => void handleCopyText(shareUrl, 'link')}
                    className="px-3 py-1.5 rounded-xl bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-xs font-semibold text-[var(--theme-text-primary)] cursor-pointer"
                  >
                    {copiedTarget === 'link' ? 'Copied' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    disabled={!shareUrl}
                    onClick={() => void handleShareInvite()}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>

            {joinedReferral && (
              <div className="text-xs text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  You joined using code <strong className="font-mono">{joinedReferral.code}</strong> and earned +{joinedReferral.referredCoins} Coins.
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STATS */}
      {activeTab === 'stats' && (
        <div className="flex flex-col gap-6">
          {/* Least Moves Personal Bests */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
                  <Target className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                  <span>Least Moves to Complete</span>
                </h3>
                <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                  Fewest moves taken to win each completed game, recorded with date and time.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)] self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setHasPickedBestMode(true);
                    setBestMovesMode('games');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    bestMovesMode === 'games'
                      ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                      : 'text-[var(--theme-text-secondary)]'
                  }`}
                >
                  Lobby Games ({lobbyLeastMoves.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasPickedBestMode(true);
                    setBestMovesMode('challenges');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    bestMovesMode === 'challenges'
                      ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                      : 'text-[var(--theme-text-secondary)]'
                  }`}
                >
                  Daily Challenges ({challengeLeastMoves.length})
                </button>
              </div>
            </div>

            {activeLeastMoves.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeLeastMoves.map((record) => (
                  <div
                    key={record.id}
                    className="p-4 rounded-2xl border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)] flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-bold text-[var(--theme-text-primary)] block truncate">
                        {record.gameName}
                      </span>
                      <div className="text-xs text-[var(--theme-text-secondary)] font-mono tabular-nums mt-1">
                        {formatRecordDateTime(record.date)} · {formatRecordDuration(record.durationSeconds)}
                        {record.difficulty ? ` · ${record.difficulty}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xl font-extrabold text-[var(--theme-accent-primary)] font-mono tabular-nums block leading-none">
                        {record.turns}
                      </span>
                      <span className="text-[11px] text-[var(--theme-text-secondary)] block mt-1">
                        {record.turns === 1 ? 'move' : 'moves'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-xs text-[var(--theme-text-secondary)]">
                {isLoadingBestMoves ? 'Loading records...' : 'No completed wins recorded yet.'}
              </div>
            )}
          </div>

          {/* Recorded Match History */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-base font-bold text-[var(--theme-text-primary)]">
                Recorded Match History ({Math.max(user.globalStats?.gamesPlayed || 0, recentGames.length)})
              </h3>
              {onOpenMatches && (
                <button
                  type="button"
                  onClick={onOpenMatches}
                  className="text-xs font-semibold text-[var(--theme-accent-primary)] hover:underline cursor-pointer"
                >
                  View All Matches
                </button>
              )}
            </div>

            {recentGames.length > 0 ? (
              <>
                <div className="divide-y divide-[var(--theme-border-hairline)]">
                  {paginatedRecentGames.map((match) => (
                    <div
                      key={match.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--theme-text-primary)] block truncate">
                          {match.gameName}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[var(--theme-text-secondary)]">
                          {new Date(match.date).toLocaleDateString()} · {match.turns} moves · {match.durationSeconds}s
                        </span>
                      </div>
                      <span
                        className={`font-bold uppercase text-xs shrink-0 ${
                          match.result === 'win'
                            ? 'text-emerald-400'
                            : match.result === 'loss'
                            ? 'text-rose-400'
                            : 'text-[var(--theme-text-secondary)]'
                        }`}
                      >
                        {match.result}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="-mx-6 -mb-6 mt-2">
                  <PaginationControls
                    currentPage={safeMatchPage}
                    pageSize={matchPageSize}
                    totalItems={recentGames.length}
                    onPageChange={setMatchPage}
                    onPageSizeChange={(size) => {
                      setMatchPageSize(size);
                      setMatchPage(1);
                    }}
                    itemLabel="matches"
                    selectId="profile-matches-page-size-select"
                  />
                </div>
              </>
            ) : (
              <p className="text-center py-8 text-xs text-[var(--theme-text-secondary)]">
                No matches recorded yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BADGES */}
      {activeTab === 'badges' && (
        <div className="flex flex-col gap-6">
          {/* Tournament Badges */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
                <Swords className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                <span>
                  Tournament Badges ({tournamentBadgesUnlockedCount} / {tournamentBadges.length})
                </span>
              </h3>
              <span className="text-xs text-[var(--theme-text-secondary)]">
                Earned in Daily Tournament brackets · +20 Coins each
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {tournamentBadges.map((b) => {
                const unlockedInstance = user.unlockedBadges?.find((x) => x.id === b.id);
                return (
                  <Badge
                    key={b.id}
                    badge={unlockedInstance || b}
                    isUnlocked={Boolean(unlockedInstance)}
                    size="md"
                  />
                );
              })}
            </div>
          </div>

          {/* Daily Challenge Badges */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>
                  Daily Challenge Badges ({challengeBadgesUnlockedCount} / {dailyChallengeBadges.length})
                </span>
              </h3>
              <span className="text-xs text-[var(--theme-text-secondary)]">
                Each newly unlocked badge awards +20 Coins
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {dailyChallengeBadges.map((b) => {
                const unlockedInstance = user.unlockedBadges?.find((x) => x.id === b.id);
                return (
                  <Badge
                    key={b.id}
                    badge={unlockedInstance || b}
                    isUnlocked={Boolean(unlockedInstance)}
                    size="md"
                  />
                );
              })}
            </div>
          </div>

          {/* Achievement Tracker */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                  <span>
                    Achievement Tracker ({achievementSummary.unlockedCount} / {achievementSummary.totalCount})
                  </span>
                </h3>
                <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                  Overall mastery: <strong className="font-mono tabular-nums">{achievementSummary.overallPercentage}%</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-[var(--theme-bg-canvas)] p-1 rounded-xl border border-[var(--theme-border-hairline)]">
                  {(['all', 'Progression', 'Skill', 'Mastery'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAchievementCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        achievementCategory === cat
                          ? 'bg-[var(--theme-surface-card)] text-[var(--theme-text-primary)]'
                          : 'text-[var(--theme-text-secondary)]'
                      }`}
                    >
                      {cat === 'all' ? 'All' : cat}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 bg-[var(--theme-bg-canvas)] p-1 rounded-xl border border-[var(--theme-border-hairline)]">
                  {(['all', 'unlocked', 'locked'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setAchievementFilter(f)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer whitespace-nowrap ${
                        achievementFilter === f
                          ? 'bg-[var(--theme-accent-primary)] text-slate-950'
                          : 'text-[var(--theme-text-secondary)]'
                      }`}
                    >
                      {f === 'locked' ? 'In Progress' : f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-[var(--theme-bg-canvas)] overflow-hidden border border-[var(--theme-border-hairline)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${achievementSummary.overallPercentage}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {filteredAchievements.map((ev) => (
                <Badge
                  key={ev.achievement.id}
                  badge={ev.badge}
                  isUnlocked={ev.isUnlocked}
                  size="md"
                  progress={{
                    current: ev.current,
                    max: ev.max,
                    percentage: ev.percentage,
                    label: ev.achievement.conditionText,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS & COIN SHOP */}
      {activeTab === 'settings' && (
        <div className="flex flex-col gap-6">
          {/* Coin Shop: Power-Ups & Boosts */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-5"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-yellow-400" />
                  <span>Coin Shop · Power-Ups &amp; Tokens</span>
                </h3>
                <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                  Spend coins on streak protection, friend match hints, and tournament coin boosts.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-yellow-400 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" />
                {user.coins ?? 0} available
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {SHOP_CONSUMABLES.map((item) => {
                const Icon = getConsumableIcon(item.id);
                const owned = getConsumableCount(item.id);
                const canAfford = (user.coins ?? 0) >= item.cost;
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/70 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[var(--theme-accent-primary)]/15 text-[var(--theme-accent-primary)] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[var(--theme-text-primary)]">
                            {item.name}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[var(--theme-text-secondary)]">
                            {item.quantity > 1 ? `Pack of ${item.quantity}` : 'Single'} · Owned: {owned}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--theme-text-secondary)] leading-relaxed">
                      {item.description}
                    </p>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => handleBuyConsumable(item.id, item.name)}
                      className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity cursor-pointer ${
                        canAfford
                          ? 'bg-yellow-400 text-slate-950 hover:opacity-90'
                          : 'bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] text-[var(--theme-text-secondary)] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>Buy · {item.cost}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Coin Shop: Exclusive Avatars */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div>
              <h3 className="text-base font-bold text-[var(--theme-text-primary)]">
                Exclusive Avatars
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                All 8 starter avatars remain free. Unlock new exclusive avatars below with coins.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SHOP_AVATARS.map((av) => {
                const owned = isAvatarUnlocked(user, av.emoji);
                const equipped = user.avatar === av.emoji;
                return (
                  <button
                    key={av.emoji}
                    type="button"
                    onClick={() => handleBuyAvatar(av.emoji, av.name)}
                    className={`p-3.5 rounded-2xl border text-center flex flex-col items-center gap-2 transition-colors cursor-pointer ${
                      equipped
                        ? 'border-[var(--theme-accent-primary)] bg-[var(--theme-accent-primary)]/12'
                        : 'border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/70 hover:border-[var(--theme-accent-primary)]/50'
                    }`}
                  >
                    <span className="text-3xl leading-none">{av.emoji}</span>
                    <span className="text-xs font-bold text-[var(--theme-text-primary)] truncate w-full">
                      {av.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--theme-text-secondary)] flex items-center gap-1">
                      {equipped ? (
                        <span className="text-[var(--theme-accent-primary)] font-sans font-semibold">Equipped</span>
                      ) : owned ? (
                        <span className="text-emerald-400 font-sans font-semibold">Tap to Equip</span>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-yellow-400" />
                          <span className="text-yellow-400">{av.cost} coins</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Board Aesthetic & Visual Skins (5 Free + 3 Coin-Unlockable) */}
          <div
            style={{
              backgroundColor: 'var(--theme-surface-card)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--theme-text-primary)] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[var(--theme-accent-primary)]" />
                  <span>Board Aesthetic &amp; Visual Skins</span>
                </h3>
                <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                  The original 5 themes are free forever. Unlock 3 premium skins with coins.
                </p>
              </div>
              <span className="text-xs font-mono text-[var(--theme-text-secondary)]">
                {availableThemes.length} Skins
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
              {availableThemes.map((t) => {
                const isActive = theme === t.id;
                const unlocked = isThemeUnlocked(user, t.id);
                const shopItem = SHOP_THEMES.find((x) => x.id === t.id);

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTheme(t.id)}
                    style={{
                      backgroundColor: t.colors.surfaceCard,
                      borderColor: isActive ? t.colors.accentPrimary : t.colors.borderHairline,
                      color: t.colors.textPrimary,
                    }}
                    className={`p-4 rounded-2xl border text-left flex flex-col justify-between gap-3 transition-all cursor-pointer ${
                      isActive ? 'ring-2 shadow-lg' : 'opacity-95 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="font-bold text-sm truncate">{t.name}</span>
                      {isActive ? (
                        <span className="text-[11px] font-bold flex items-center gap-1 text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
                        </span>
                      ) : unlocked ? (
                        <span className="text-[11px] opacity-70 shrink-0">
                          {shopItem ? 'Owned' : 'Free'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono tabular-nums font-bold text-yellow-400 flex items-center gap-1 shrink-0">
                          <Lock className="w-3 h-3" /> {shopItem?.cost}
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        backgroundColor: t.colors.boardCasing,
                        borderColor: t.colors.boardBorder,
                      }}
                      className="p-2.5 rounded-xl border flex items-center justify-between gap-3"
                    >
                      <div
                        style={{ backgroundColor: t.colors.gridBg }}
                        className="w-12 h-12 rounded-lg overflow-hidden grid grid-cols-3 grid-rows-3 border border-black/20 shrink-0"
                      >
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
                          const isDark = (Math.floor(i / 3) + (i % 3)) % 2 === 1;
                          return (
                            <div
                              key={i}
                              style={{
                                backgroundColor: isDark ? t.colors.cellDark : t.colors.cellLight,
                              }}
                              className="aspect-square flex items-center justify-center"
                            >
                              {i === 4 && (
                                <div
                                  style={{ backgroundColor: t.preview.p1 }}
                                  className="w-2.5 h-2.5 rounded-full"
                                />
                              )}
                              {i === 0 && (
                                <div
                                  style={{ backgroundColor: t.preview.p2 }}
                                  className="w-2.5 h-2.5 rounded-full"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <span className="text-[11px] opacity-80 flex-1">
                        {t.category === 'light' ? 'Light Mode' : 'Dark Atmosphere'}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-75 leading-relaxed">{t.tagline}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Controls & Danger Zone */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              style={{
                backgroundColor: 'var(--theme-surface-card)',
                borderColor: 'var(--theme-border-hairline)',
              }}
              className="border rounded-2xl p-5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-[var(--theme-text-primary)]">Account Session</h4>
                <p className="text-[11px] text-[var(--theme-text-secondary)] truncate mt-0.5">
                  {accountDetails?.email || user.email || user.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-hairline)] text-xs font-semibold text-[var(--theme-text-primary)] hover:bg-[var(--theme-bg-canvas)] flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            <div className="bg-rose-950/20 border border-rose-900/40 rounded-2xl p-5 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-rose-300">Reset Player Data</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Erase stats, points, badges, and recorded match history.
                </p>
              </div>
              <button
                type="button"
                onClick={onDeleteRequest}
                className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset Data</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfilePage;
