import React, { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../../contexts/AuthContext';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  LogOut,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Trophy,
  Flame,
  Sparkles,
  Gift,
} from 'lucide-react';
import {
  REFERRED_REWARD_COINS,
  REFERRER_REWARD_COINS,
  captureReferralCodeFromUrl,
  normalizeReferralCode,
  savePendingReferralCode,
  clearPendingReferralCode,
} from '../../services/referralService';

type AuthMode = 'login' | 'signup' | 'forgot';

export const AuthPage: React.FC = () => {
  const {
    authStatus,
    firebaseUser,
    authError,
    isAuthSubmitting,
    clearAuthError,
    signUpWithEmail,
    signInWithEmail,
    signInWithGoogle,
    resendVerificationEmail,
    refreshVerificationStatus,
    sendPasswordReset,
    signOutUser,
  } = useContext(AuthContext);

  const [initialRef] = useState<string>(() => captureReferralCodeFromUrl() || '');
  const [mode, setMode] = useState<AuthMode>(() => (initialRef ? 'signup' : 'login'));
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralInput, setReferralInput] = useState(initialRef);
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();
  };

  const getPasswordStrength = (pwd: string): { label: string; color: string; width: string } => {
    if (!pwd) return { label: '', color: 'bg-slate-800', width: 'w-0' };
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 10) score++;
    if (/[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) score++;
    if (/[^a-zA-Z0-9]/.test(pwd)) score++;

    if (score <= 1) return { label: 'Weak', color: 'bg-rose-500', width: 'w-1/4' };
    if (score === 2) return { label: 'Fair', color: 'bg-amber-400', width: 'w-2/4' };
    if (score === 3) return { label: 'Good', color: 'bg-cyan-400', width: 'w-3/4' };
    return { label: 'Strong', color: 'bg-emerald-400', width: 'w-full' };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      const ok = await sendPasswordReset(trimmedEmail);
      if (ok) {
        setInfoMessage(
          `Password reset link sent to ${trimmedEmail}. Check your inbox and return to sign in.`
        );
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      const trimmedName = username.trim();
      if (trimmedName.length < 2) {
        setLocalError('Please enter a player display name (at least 2 characters).');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      const cleanRef = normalizeReferralCode(referralInput);
      if (referralInput.trim() && (cleanRef.length < 6 || cleanRef.length > 12)) {
        setLocalError('Referral code must be 6 to 12 letters/numbers (or leave it blank).');
        return;
      }
      if (cleanRef) {
        savePendingReferralCode(cleanRef);
      } else {
        clearPendingReferralCode();
      }
      await signUpWithEmail(trimmedEmail, password, trimmedName, cleanRef || undefined);
      return;
    }

    await signInWithEmail(trimmedEmail, password);
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setInfoMessage(null);
    const ok = await resendVerificationEmail();
    if (ok) {
      setInfoMessage('Verification link re-sent! Check your inbox and spam folder.');
      setResendCooldown(30);
    }
  };

  const handleCheckVerified = async () => {
    setInfoMessage(null);
    await refreshVerificationStatus();
  };

  const displayError = localError || authError;

  // Authorization Gate: Signed in via Email/Password, awaiting Email Verification
  if (authStatus === 'unverified' && firebaseUser) {
    return (
      <div className="min-h-screen bg-[#071122] text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-slate-900/95 border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                Account Authorization
              </span>
              <h1 className="text-xl font-extrabold text-white">Verify Your Email</h1>
            </div>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 text-xs text-slate-300 leading-relaxed flex flex-col gap-2">
            <p>
              A verification link was sent to{' '}
              <span className="font-bold text-cyan-300">{firebaseUser.email}</span>.
            </p>
            <p className="text-slate-400">
              To protect your profile, match records, and progress in the database, please click the
              verification link in your email, then press the button below.
            </p>
          </div>

          {displayError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{displayError}</span>
            </div>
          )}

          {infoMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{infoMessage}</span>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={isAuthSubmitting}
              onClick={handleCheckVerified}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 disabled:opacity-50 cursor-pointer transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${isAuthSubmitting ? 'animate-spin' : ''}`} />
              <span>{isAuthSubmitting ? 'Checking...' : "I've Verified — Continue"}</span>
            </button>

            <button
              type="button"
              disabled={isAuthSubmitting || resendCooldown > 0}
              onClick={handleResend}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Mail className="w-4 h-4 text-cyan-400" />
              <span>
                {resendCooldown > 0
                  ? `Resend Available in ${resendCooldown}s`
                  : 'Resend Verification Email'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full py-2 rounded-xl text-slate-400 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out / Use Another Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const strength = getPasswordStrength(password);

  return (
    <div className="min-h-screen bg-[#071122] text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-slate-900/95 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
        {/* Left Feature Showcase */}
        <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 via-[#0c1d38] to-cyan-950/50 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-slate-800">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 flex items-center justify-center font-black text-2xl shadow-lg shadow-cyan-500/20">
                ♟
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight text-white">BoardBeacon</h1>
                <p className="text-[11px] text-cyan-300 font-medium">
                  Classic Strategy & Cloud Profiles
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-extrabold text-white leading-snug">
              Play 9 classic board games with synced cloud progress.
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              Sign in or create an account to save your match replays, achievement badges, daily
              login streaks, custom board skins, and leaderboard ranking across every session.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-200">Synced Match History</div>
                <div className="text-[11px] text-slate-400">
                  Every game result, turn count & replay log stored securely.
                </div>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-200">Streaks, XP & Badges</div>
                <div className="text-[11px] text-slate-400">
                  Daily login rewards and milestone achievements tracked per user.
                </div>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-200">Verified Authorization</div>
                <div className="text-[11px] text-slate-400">
                  Protected user isolation and verified account access control.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-5">
          {/* Login / Sign Up Switcher */}
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-cyan-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-cyan-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-cyan-400" />
                <h2 className="text-lg font-extrabold text-white">Reset Password</h2>
              </div>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                Back to Log In
              </button>
            </div>
          )}

          <div>
            <h2 className="text-xl font-extrabold text-white">
              {mode === 'login'
                ? 'Welcome back, Challenger'
                : mode === 'signup'
                ? 'Create your player account'
                : 'Recover account access'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {mode === 'login'
                ? 'Enter your email and password to load your profile and progress.'
                : mode === 'signup'
                ? 'Register with email and password to save your profile in the cloud.'
                : 'Enter your registered email and we will send a password reset link.'}
            </p>
          </div>

          {displayError && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span className="leading-relaxed">{displayError}</span>
            </div>
          )}

          {infoMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span className="leading-relaxed">{infoMessage}</span>
            </div>
          )}

          {mode !== 'forgot' && referralInput && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-xs flex items-center gap-2.5">
              <Gift className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Invite code <span className="font-mono font-bold text-amber-300">{normalizeReferralCode(referralInput)}</span> applied — new accounts earn <strong>+{REFERRED_REWARD_COINS} Coins</strong> (your friend gets <strong>+{REFERRER_REWARD_COINS} Coins</strong>).
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300">Player Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. GrandmasterAlex"
                    maxLength={32}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-300">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {mode === 'signup' && password.length > 0 && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className={`h-full transition-all ${strength.color} ${strength.width}`} />
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {strength.label}
                    </span>
                  </div>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-300">Confirm Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-300">
                      Referral Code <span className="text-slate-500 font-normal">(optional)</span>
                    </label>
                    <span className="text-[11px] font-medium text-amber-400">
                      +{REFERRED_REWARD_COINS} Coins for you
                    </span>
                  </div>
                  <div className="relative">
                    <Gift className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={referralInput}
                      onChange={(e) => {
                        const next = normalizeReferralCode(e.target.value);
                        setReferralInput(next);
                        if (next.length >= 6) {
                          savePendingReferralCode(next);
                        } else if (!next) {
                          clearPendingReferralCode();
                        }
                      }}
                      placeholder="e.g. BB7K9X2M"
                      maxLength={12}
                      autoCapitalize="characters"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-mono tracking-wider text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={isAuthSubmitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 disabled:opacity-50 cursor-pointer transition-all mt-1"
            >
              <span>
                {isAuthSubmitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Link'}
              </span>
              {!isAuthSubmitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-800" />
                <span className="text-[11px] text-slate-500 font-semibold uppercase">or</span>
                <div className="flex-1 h-px bg-slate-800" />
              </div>

              <button
                type="button"
                disabled={isAuthSubmitting}
                onClick={() => void signInWithGoogle()}
                className="w-full py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
