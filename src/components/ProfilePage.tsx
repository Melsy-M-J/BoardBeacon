import React, { useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { ThemeId } from '../types/theme';
import { MatchHistoryEntry } from '../types';
import { fetchUserMatches } from '../services/firestoreService';
import { ArrowLeft, Trophy, Award, Flame, Trash2, Edit2, Check, Sparkles, Palette, CheckCircle2, Calendar, Gift, ShieldCheck, LogOut, Mail, Coins, Target, Copy, Share2, Users, Link2, Swords } from 'lucide-react';
import Badge from './Badge';
import { ALL_BADGES } from '../services/challengeService';
import { TOURNAMENT_BADGE_IDS } from '../services/tournamentService';
import { evaluateAllAchievements, LOGIN_STREAK_BONUSES, getLoginBonusForStreak } from '../services/achievementService';
import { getRankProgress } from '../services/xpService';
import {
  REFERRER_REWARD_COINS,
  REFERRED_REWARD_COINS,
  buildReferralShareUrl,
} from '../services/referralService';
import { PaginationControls } from './PaginationControls';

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
}

const AVATAR_OPTIONS = ['🎲', '♟️', '👑', '🚀', '🔥', '🎯', '🦁', '⭐'];

export const ProfilePage: React.FC<ProfilePageProps> = ({
  onBack,
  onDeleteRequest,
  onOpenCoins,
  onOpenMatches,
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
  } = useContext(AuthContext);
  const { theme, currentTheme, setTheme, availableThemes } = useContext(ThemeContext);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(user.username);
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const [achievementFilter, setAchievementFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [achievementCategory, setAchievementCategory] = useState<'all' | 'Progression' | 'Skill' | 'Mastery'>('all');
  const [matchPage, setMatchPage] = useState(1);
  const [matchPageSize, setMatchPageSize] = useState(5);
  const [cloudMatches, setCloudMatches] = useState<MatchHistoryEntry[] | null>(null);
  const [isLoadingBestMoves, setIsLoadingBestMoves] = useState(false);
  const [bestMovesMode, setBestMovesMode] = useState<'games' | 'challenges'>('games');
  const [hasPickedBestMode, setHasPickedBestMode] = useState(false);

  useEffect(() => {
    let active = true;
    if (!firebaseUser?.uid || !firebaseUser.emailVerified) return;
    setIsLoadingBestMoves(true);
    fetchUserMatches(firebaseUser.uid)
      .then((records) => {
        if (active) setCloudMatches(records);
      })
      .catch(() => {
        // Fallback smoothly to user.recentGames
      })
      .finally(() => {
        if (active) setIsLoadingBestMoves(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, firebaseUser?.emailVerified]);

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

  const loginStreak = user.loginStreak || 1;
  const bestLoginStreak = user.bestLoginStreak || loginStreak;
  const totalLoginDays = user.totalLoginDays || 1;
  const todaysLoginBonus = user.lastLoginBonus?.pointsAwarded ?? getLoginBonusForStreak(loginStreak);
  const nextLoginBonus = getLoginBonusForStreak(loginStreak + 1);

  const handleSelectTheme = (themeId: ThemeId) => {
    setTheme(themeId);
    updateTheme(themeId);
  };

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
    for (const m of user.recentGames || []) {
      mergedMap.set(m.id, m);
    }
    if (cloudMatches) {
      for (const m of cloudMatches) {
        mergedMap.set(m.id, m);
      }
    }

    const pickBetter = (current: MatchHistoryEntry | undefined, candidate: MatchHistoryEntry): MatchHistoryEntry => {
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
      const isDaily = match.gameName.startsWith('Daily:');
      if (isDaily) {
        const key = `${match.gameId}::${match.gameName}`;
        challengeBest.set(key, pickBetter(challengeBest.get(key), match));
      } else {
        lobbyBest.set(match.gameId, pickBetter(lobbyBest.get(match.gameId), match));
      }
    }

    const sortRecords = (arr: MatchHistoryEntry[]) =>
      arr.sort((a, b) => a.turns - b.turns || a.durationSeconds - b.durationSeconds || b.date - a.date);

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
      } catch {
        // Fallback to copy link if user cancels or share unavailable
      }
    }
    await handleCopyText(shareUrl, 'link');
  };

  return (
    <div className="w-full flex flex-col gap-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white flex items-center gap-2 text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lobby</span>
        </button>
        <h1 className="text-lg font-bold text-white">Player Profile & Honors</h1>
      </div>

      {/* Profile Card */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col sm:flex-row items-center sm:items-start gap-6 transition-colors"
      >
        {/* Avatar Selector */}
        <div className="flex flex-col items-center gap-2">
          <div
            style={{
              backgroundColor: 'var(--theme-accent-glow, rgba(6,182,212,0.2))',
              borderColor: 'var(--theme-accent-primary, #06b6d4)',
            }}
            className="w-20 h-20 rounded-2xl border-2 flex items-center justify-center text-4xl shadow-inner"
          >
            {user.avatar || '🎲'}
          </div>
          <div className="flex gap-1.5 flex-wrap justify-center max-w-[140px]">
            {AVATAR_OPTIONS.map((av) => (
              <button
                key={av}
                onClick={() => updateAvatar(av)}
                className={`w-6 h-6 rounded-lg text-xs flex items-center justify-center transition-transform hover:scale-110 ${
                  user.avatar === av ? 'bg-cyan-500/40 ring-1 ring-cyan-400' : 'bg-slate-800'
                }`}
              >
                {av}
              </button>
            ))}
          </div>
        </div>

        {/* User Info */}
        <div className="flex-1 text-center sm:text-left flex flex-col gap-3">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tempName}
                  onChange={(e) => setTempName(e.target.value)}
                  className="bg-slate-800 border border-cyan-500 rounded-lg px-2.5 py-1 text-sm text-white focus:outline-none"
                  autoFocus
                />
                <button
                  onClick={handleSaveName}
                  className="p-1.5 rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-white">{user.username}</h2>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            {(accountDetails?.email || user.email) && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 bg-slate-950/70 border border-slate-800 px-2.5 py-1 rounded-lg">
                <Mail className="w-3 h-3 text-cyan-400" />
                <span>{accountDetails?.email || user.email}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
              <ShieldCheck className="w-3 h-3" />
              <span>Verified {accountDetails?.role || 'Player'}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold border px-2.5 py-1 rounded-lg ${rankProgress.currentTier.badgeBg} ${rankProgress.currentTier.accentText}`}
            >
              <Award className="w-3 h-3" />
              <span>{rankProgress.currentTier.title}</span>
              <span className="opacity-75 font-mono tabular-nums">
                ({rankProgress.tierNumber}/{rankProgress.totalTiers})
              </span>
            </span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Sign Out</span>
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Cloud-synced board game matches, daily challenge victories, and unlocked honors.
          </p>

          {/* Quick Stat Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-2">
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 text-center">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">XP Points</span>
              <span className="text-lg font-bold text-amber-400 font-mono tabular-nums">
                {user.points || 0}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenCoins}
              className="bg-slate-950/70 hover:bg-slate-900 p-2.5 rounded-xl border border-yellow-500/25 hover:border-yellow-400/60 text-center transition-colors cursor-pointer group"
              title="View coin additions and deductions"
            >
              <span className="text-[10px] uppercase font-bold text-slate-500 group-hover:text-yellow-300 block transition-colors">
                Coins
              </span>
              <span className="text-lg font-bold text-yellow-400 font-mono tabular-nums flex items-center justify-center gap-1">
                <Coins className="w-4 h-4" />
                {user.coins ?? 0}
              </span>
            </button>
            <div
              className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 text-center"
              title="Best match win streak (matches Leaderboard)"
            >
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Best Streak</span>
              <span className="text-lg font-bold text-amber-400 font-mono tabular-nums flex items-center justify-center gap-1">
                <Flame className="w-4 h-4" />
                {user.globalStats.bestStreak ?? 0}
              </span>
            </div>
            <div
              className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 text-center"
              title="Consecutive days solving the Daily Challenge"
            >
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Daily Streak</span>
              <span className="text-lg font-bold text-orange-400 font-mono tabular-nums flex items-center justify-center gap-1">
                <Flame className="w-4 h-4 fill-current" />
                {user.dailyStreak ?? 0}d
              </span>
            </div>
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 text-center">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Matches</span>
              <span className="text-lg font-bold text-white font-mono tabular-nums">
                {user.globalStats.gamesPlayed}
              </span>
            </div>
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 text-center">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Victories</span>
              <span className="text-lg font-bold text-emerald-400 font-mono tabular-nums">
                {user.globalStats.gamesWon}
              </span>
            </div>
            <div className="bg-black/30 p-2.5 rounded-xl border border-white/10 text-center col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase font-bold opacity-60 block">Win Rate</span>
              <span className="text-lg font-bold text-[var(--theme-accent-hover)] font-mono tabular-nums">{winRate}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Invite Friends & Referral Rewards */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col gap-5 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--theme-text-primary)]">
                Invite Friends & Earn Coins
              </h3>
              <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                Share your invite link. When a friend creates a verified account, you earn{' '}
                <strong className="text-amber-400">+{REFERRER_REWARD_COINS} Coins</strong> and they get{' '}
                <strong className="text-emerald-400">+{REFERRED_REWARD_COINS} Coins</strong>.
              </p>
            </div>
          </div>

          {onOpenCoins && (
            <button
              type="button"
              onClick={onOpenCoins}
              className="text-xs font-semibold text-amber-400 hover:text-amber-300 underline underline-offset-4 self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              Coin Ledger
            </button>
          )}
        </div>

        {/* Summary Metrics */}
        <div
          style={{
            backgroundColor: 'var(--theme-bg-canvas)',
            borderColor: 'var(--theme-border-hairline)',
          }}
          className="border rounded-2xl p-4 grid grid-cols-3 gap-4 divide-x divide-[var(--theme-border-hairline)]"
        >
          <div className="flex flex-col justify-center">
            <span className="text-[11px] font-medium text-[var(--theme-text-secondary)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              <span>Friends Joined</span>
            </span>
            <span className="text-xl font-bold text-[var(--theme-text-primary)] font-mono tabular-nums mt-0.5">
              {sentReferrals.length}
            </span>
          </div>

          <div className="pl-4 flex flex-col justify-center">
            <span className="text-[11px] font-medium text-[var(--theme-text-secondary)] flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-yellow-400" />
              <span>Coins Earned</span>
            </span>
            <span className="text-xl font-bold text-yellow-400 font-mono tabular-nums mt-0.5">
              +{totalReferralCoins}
            </span>
          </div>

          <div className="pl-4 flex flex-col justify-center">
            <span className="text-[11px] font-medium text-[var(--theme-text-secondary)]">
              Per Invite
            </span>
            <span className="text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 text-[var(--theme-text-primary)]">
              <span className="text-amber-400">+{REFERRER_REWARD_COINS}</span>
              <span className="text-[var(--theme-text-secondary)] font-normal mx-1">/</span>
              <span className="text-emerald-400">+{REFERRED_REWARD_COINS}</span>
            </span>
          </div>
        </div>

        {/* Shareable Code & Invite Link */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div
            style={{
              backgroundColor: 'var(--theme-bg-canvas)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="md:col-span-4 border rounded-2xl p-3 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--theme-text-secondary)] block">
                Your Code
              </span>
              <span className="text-sm font-black font-mono tracking-widest text-[var(--theme-text-primary)] block truncate">
                {referralCode || 'LOADING...'}
              </span>
            </div>
            <button
              type="button"
              disabled={!referralCode}
              onClick={() => void handleCopyText(referralCode, 'code')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              {copiedTarget === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <div
            style={{
              backgroundColor: 'var(--theme-bg-canvas)',
              borderColor: 'var(--theme-border-hairline)',
            }}
            className="md:col-span-8 border rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--theme-text-secondary)] flex items-center gap-1">
                <Link2 className="w-3 h-3" />
                <span>Shareable Invite Link</span>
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
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedTarget === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!shareUrl}
                onClick={() => void handleShareInvite()}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>

        {joinedReferral && (
          <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>
              You joined using invite code <strong className="font-mono">{joinedReferral.code}</strong> and earned <strong>+{joinedReferral.referredCoins} Coins</strong>.
            </span>
          </div>
        )}

        {/* Invited Friends History */}
        {sentReferrals.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">
              Invited Friends ({sentReferrals.length})
            </span>
            <ul
              style={{ borderColor: 'var(--theme-border-hairline)' }}
              className="border rounded-2xl divide-y divide-[var(--theme-border-hairline)] overflow-hidden"
            >
              {sentReferrals.slice(0, 10).map((rec) => (
                <li
                  key={rec.referredUid}
                  style={{ backgroundColor: 'var(--theme-bg-canvas)' }}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--theme-text-primary)] block truncate">
                      {rec.referredName}
                    </span>
                    <span className="text-[11px] text-[var(--theme-text-secondary)] font-mono tabular-nums">
                      Joined {formatRecordDateTime(rec.createdAt)}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-bold font-mono tabular-nums text-emerald-400 block">
                      +{rec.referrerCoins} Coins
                    </span>
                    <span className="text-[10px] text-[var(--theme-text-secondary)]">
                      {rec.referrerClaimed ? 'Awarded' : 'Processing'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-xs text-[var(--theme-text-secondary)]">
            No friends have signed up with your invite yet. Share your link above to earn your first +{REFERRER_REWARD_COINS} Coins.
          </p>
        )}
      </div>

      {/* Board Aesthetic & Game Skins Customizer */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4 transition-colors"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--theme-accent-hover)]" />
              <span>Board Aesthetic & Visual Skins</span>
            </h3>
            <p className="text-xs opacity-70 mt-0.5">
              Select an aesthetic skin to transform your boards, pieces, and game atmosphere.
            </p>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded-xl bg-black/20 font-semibold opacity-90">
            5 Skins Available
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
          {availableThemes.map((t) => {
            const isActive = theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleSelectTheme(t.id)}
                style={{
                  backgroundColor: t.colors.surfaceCard,
                  borderColor: isActive ? t.colors.accentPrimary : t.colors.borderHairline,
                  color: t.colors.textPrimary,
                }}
                className={`p-4 rounded-2xl border text-left flex flex-col justify-between gap-3.5 transition-all relative overflow-hidden group cursor-pointer ${
                  isActive
                    ? 'ring-2 shadow-lg scale-[1.01]'
                    : 'hover:scale-[1.02] hover:border-opacity-100 opacity-90 hover:opacity-100'
                }`}
              >
                {/* Active Selection Indicator */}
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-sm tracking-tight">{t.name}</span>
                  {isActive ? (
                    <span
                      style={{
                        backgroundColor: t.colors.accentPrimary,
                        color: t.category === 'light' ? '#fff' : '#020617',
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <span className="text-[10px] opacity-40 group-hover:opacity-80 transition-opacity">
                      Click to apply
                    </span>
                  )}
                </div>

                {/* Live Micro Board Swatch */}
                <div
                  style={{
                    backgroundColor: t.colors.boardCasing,
                    borderColor: t.colors.boardBorder,
                  }}
                  className="p-2.5 rounded-xl border flex items-center justify-between gap-3 shadow-inner"
                >
                  {/* 3x3 Micro Checkerboard Preview */}
                  <div
                    style={{ backgroundColor: t.colors.gridBg }}
                    className="w-14 h-14 rounded-lg overflow-hidden grid grid-cols-3 grid-rows-3 border border-black/20 shrink-0"
                  >
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
                      const isDark = (Math.floor(i / 3) + (i % 3)) % 2 === 1;
                      const hasPiece1 = i === 4;
                      const hasPiece2 = i === 0;
                      return (
                        <div
                          key={i}
                          style={{
                            backgroundColor: isDark ? t.colors.cellDark : t.colors.cellLight,
                          }}
                          className="aspect-square w-full h-full relative flex items-center justify-center"
                        >
                          {hasPiece1 && (
                            <div
                              style={{
                                backgroundColor: t.preview.p1,
                                borderColor: t.colors.piecePlayerBorder,
                              }}
                              className="w-2.5 h-2.5 rounded-full border shadow-sm"
                            />
                          )}
                          {hasPiece2 && (
                            <div
                              style={{
                                backgroundColor: t.preview.p2,
                                borderColor: t.colors.pieceOpponentBorder,
                              }}
                              className="w-2.5 h-2.5 rounded-full border shadow-sm"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Palette Swatch Dots */}
                  <div className="flex flex-col gap-1 text-[11px] opacity-80 flex-1">
                    <span className="truncate">{t.category === 'light' ? 'Light Mode' : 'Dark Atmosphere'}</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        style={{ backgroundColor: t.colors.bgCanvas }}
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shadow-sm"
                        title="Canvas"
                      />
                      <span
                        style={{ backgroundColor: t.colors.cellDark }}
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shadow-sm"
                        title="Dark Square"
                      />
                      <span
                        style={{ backgroundColor: t.colors.cellLight }}
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shadow-sm"
                        title="Light Square"
                      />
                      <span
                        style={{ backgroundColor: t.colors.accentPrimary }}
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shadow-sm"
                        title="Accent"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-[11px] opacity-70 leading-relaxed">{t.tagline}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Achievement Tracker (Game Milestones) */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
              <Award className="w-4 h-4 text-cyan-400" />
              <span>
                Achievement Tracker ({achievementSummary.unlockedCount} / {achievementSummary.totalCount})
              </span>
            </h3>
            <p className="text-xs opacity-70 mt-0.5">
              Automatically unlocked from your match victories, streaks, and difficulty milestones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
              {(['all', 'Progression', 'Skill', 'Mastery'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setAchievementCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    achievementCategory === cat
                      ? 'bg-slate-800 text-white border border-slate-700'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cat === 'all' ? 'All Categories' : cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
              {(['all', 'unlocked', 'locked'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setAchievementFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-colors whitespace-nowrap ${
                    achievementFilter === tab
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'locked' ? 'In Progress' : tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Overall Achievement Completion Progress Bar */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Overall Mastery Progress</span>
            </span>
            <span className="font-mono font-bold text-cyan-400">
              {achievementSummary.overallPercentage}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${achievementSummary.overallPercentage}%` }}
            />
          </div>
        </div>

        {/* Daily Login Streak & Bonus Points Tracker */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 flex-shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Daily Login Streak
                  </span>
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {loginStreak} {loginStreak === 1 ? 'Day' : 'Days'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Visit daily to grow your streak · Best: <span className="text-slate-200 font-semibold">{bestLoginStreak}d</span> · Total visits: <span className="text-slate-200 font-semibold">{totalLoginDays}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Gift className="w-3.5 h-3.5" />
                <span>+{todaysLoginBonus} XP Claimed Today</span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono hidden md:inline">
                Next: +{nextLoginBonus} XP
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {LOGIN_STREAK_BONUSES.map((bonus, idx) => {
              const dayNum = idx + 1;
              const isCompleted = loginStreak >= dayNum;
              const isCurrentDay =
                loginStreak >= LOGIN_STREAK_BONUSES.length
                  ? dayNum === LOGIN_STREAK_BONUSES.length
                  : loginStreak === dayNum;
              return (
                <div
                  key={dayNum}
                  className={`rounded-xl p-2 border text-center flex flex-col items-center justify-center gap-0.5 transition-all ${
                    isCurrentDay
                      ? 'bg-amber-500/20 border-amber-400/60 shadow-md shadow-amber-500/10'
                      : isCompleted
                      ? 'bg-emerald-500/15 border-emerald-500/40'
                      : 'bg-slate-900/70 border-slate-800/80 opacity-65'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    {dayNum === 7 ? 'Day 7+' : `Day ${dayNum}`}
                  </span>
                  <span
                    className={`text-xs font-extrabold font-mono ${
                      isCurrentDay
                        ? 'text-amber-300'
                        : isCompleted
                        ? 'text-emerald-300'
                        : 'text-slate-300'
                    }`}
                  >
                    +{bonus}
                  </span>
                  <span className="text-[9px] font-semibold">
                    {isCurrentDay ? (
                      <span className="text-amber-300">Today</span>
                    ) : isCompleted ? (
                      <span className="text-emerald-400">Claimed</span>
                    ) : (
                      <span className="text-slate-500">XP</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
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

        {filteredAchievements.length === 0 && (
          <div className="text-center py-6 text-slate-500 text-xs">
            {achievementFilter === 'unlocked'
              ? `No ${achievementCategory === 'all' ? '' : `${achievementCategory.toLowerCase()} `}achievements unlocked yet. Play matches to unlock honors!`
              : `All ${achievementCategory === 'all' ? '' : `${achievementCategory.toLowerCase()} `}achievements unlocked!`}
          </div>
        )}
      </div>

      {/* Tournament Badges Showcase */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4 transition-colors"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
            <Swords className="w-4 h-4 text-[var(--theme-accent-hover)]" />
            <span>Tournament Badges ({tournamentBadgesUnlockedCount} / {tournamentBadges.length})</span>
          </h3>
          <span className="text-xs opacity-70">Earned in Daily Tournament brackets · +20 Coins each</span>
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

      {/* Daily Challenge Badges Collection Showcase */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4 transition-colors"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Daily Challenge Badges ({challengeBadgesUnlockedCount} / {dailyChallengeBadges.length})</span>
          </h3>
          <span className="text-xs opacity-70">Each newly unlocked badge awards +20 Coins</span>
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

      {/* Least Moves Taken to Complete (Personal Bests) */}
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-6 shadow-xl flex flex-col gap-4 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--theme-accent-hover)]" />
              <span>Least Moves to Complete</span>
            </h3>
            <p className="text-xs opacity-70 mt-0.5">
              Fewest moves taken to win each completed game, recorded with date and time.
            </p>
          </div>

          <div
            style={{
              backgroundColor: 'var(--theme-bg-canvas, #071122)',
              borderColor: 'var(--theme-border-hairline, #1e293b)',
            }}
            className="flex items-center gap-1 p-1 rounded-xl border self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => {
                setHasPickedBestMode(true);
                setBestMovesMode('games');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bestMovesMode === 'games'
                  ? currentTheme.category === 'light'
                    ? 'bg-[var(--theme-accent-primary)] text-white'
                    : 'bg-[var(--theme-accent-primary)] text-slate-950'
                  : 'opacity-70 hover:opacity-100'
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
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bestMovesMode === 'challenges'
                  ? currentTheme.category === 'light'
                    ? 'bg-[var(--theme-accent-primary)] text-white'
                    : 'bg-[var(--theme-accent-primary)] text-slate-950'
                  : 'opacity-70 hover:opacity-100'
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
                style={{
                  backgroundColor: 'var(--theme-bg-canvas, #071122)',
                  borderColor: 'var(--theme-border-hairline, #1e293b)',
                }}
                className="p-4 rounded-2xl border flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-bold block truncate">
                    {record.gameName}
                  </span>
                  <div className="text-xs opacity-75 font-mono tabular-nums mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span>{formatRecordDateTime(record.date)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRecordDuration(record.durationSeconds)}</span>
                    {record.difficulty && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans">{record.difficulty}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-xl font-extrabold text-[var(--theme-accent-hover)] font-mono tabular-nums block leading-none">
                    {record.turns}
                  </span>
                  <span className="text-[11px] opacity-70 block mt-1">
                    {record.turns === 1 ? 'move' : 'moves'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-6 text-xs opacity-65">
            {isLoadingBestMoves
              ? 'Loading your completed game records...'
              : bestMovesMode === 'games'
              ? 'No completed lobby game wins recorded yet. Win a game in the lobby to set your least-moves record.'
              : 'No completed daily challenge wins recorded yet. Solve a daily challenge to log your fewest moves.'}
          </div>
        )}
      </div>

      {/* Recent Matches */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col gap-4 overflow-hidden">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Recorded Match History (
            {Math.max(user.globalStats?.gamesPlayed || 0, recentGames.length)})
          </h3>
          {onOpenMatches && (
            <button
              type="button"
              onClick={onOpenMatches}
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
            >
              View All Matches
            </button>
          )}
        </div>

        {recentGames.length > 0 ? (
          <>
          <div className="flex flex-col gap-2">
            {paginatedRecentGames.map((match) => (
              <div
                key={match.id}
                className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between flex-wrap gap-2 text-xs"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      match.result === 'win'
                        ? 'bg-emerald-400'
                        : match.result === 'loss'
                        ? 'bg-rose-400'
                        : 'bg-slate-400'
                    }`}
                  />
                  <div>
                    <span className="font-semibold text-white block">{match.gameName}</span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(match.date).toLocaleDateString()} · {match.turns} total moves · {match.durationSeconds}s
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                      match.result === 'win'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : match.result === 'loss'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {match.result}
                  </span>
                </div>
              </div>
            ))}
            {onOpenMatches &&
              (user.globalStats?.gamesPlayed || 0) > recentGames.length && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={onOpenMatches}
                    className="text-xs text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    Showing latest {recentGames.length} of {user.globalStats.gamesPlayed} recorded matches · View all
                  </button>
                </div>
              )}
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
          <div className="text-center py-8 text-slate-500 text-xs">
            No matches recorded yet. Play any game in the lobby to log moves and review matches!
          </div>
        )}
      </div>

      {/* Danger Zone */}
      <div className="bg-rose-950/20 border border-rose-900/40 rounded-3xl p-5 flex items-center justify-between">
        <div>
          <h4 className="text-xs font-bold text-rose-300">Reset Player Data</h4>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Erase all match statistics, points, badges, and recorded history.
          </p>
        </div>
        <button
          onClick={onDeleteRequest}
          className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Reset Data</span>
        </button>
      </div>
    </div>
  );
};

export default ProfilePage;
