import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Users,
} from 'lucide-react';
import GmailLogo from './GmailLogo.jsx';
import { loginWithEmail, getGoogleOAuthRedirectUrl } from '../services/api.js';

export default function GoogleConnectModal({
  isOpen,
  initialError,
  t,
  onClose,
  onAuthSuccess,
}) {
  const [view, setView] = useState('choose'); // 'choose' | 'email'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(initialError || null);

  useEffect(() => {
    if (isOpen) {
      setView('choose');
      setError(initialError || null);
    }
  }, [isOpen, initialError]);

  if (!isOpen) return null;

  // Redirect directly to Google's OAuth 2.0 account chooser
  const handleGoogleRedirect = () => {
    window.location.href = getGoogleOAuthRedirectUrl();
  };

  // Sign in with Gmail + Password
  const handleEmailSignIn = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);

    try {
      const payload = await loginWithEmail({
        email: email.trim(),
        password,
        rememberMe,
      });
      onAuthSuccess(payload);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="animate-fade-in fixed inset-0 bg-claude-obsidian/50 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* NoteGPT-Style 2-View Sign In Card (No Sign Up Link) */}
      <div className="animate-scale-in relative z-10 w-full max-w-[460px] rounded-3xl border border-claude-border bg-white px-7 py-9 shadow-2xl dark:border-claude-darkBorder dark:bg-claude-surface sm:px-10 sm:py-10">
        {/* Back Arrow (Email View Only) */}
        {view === 'email' && (
          <button
            type="button"
            onClick={() => {
              setView('choose');
              setError(null);
            }}
            aria-label="Back"
            className="absolute left-4 top-4 rounded-xl p-2 text-claude-muted transition hover:bg-claude-sand hover:text-claude-ink dark:text-claude-darkMuted dark:hover:bg-claude-elevated dark:hover:text-claude-cream"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}

        {/* Top-Right Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 rounded-xl p-2 text-claude-muted transition hover:bg-claude-sand hover:text-claude-ink dark:text-claude-darkMuted dark:hover:bg-claude-elevated dark:hover:text-claude-cream"
        >
          <X className="h-5 w-5" />
        </button>

        {view === 'choose' ? (
          /* VIEW 1: Continue with Google + OR + Sign in with Email */
          <div className="animate-fade-in">
            <div className="flex flex-col items-center text-center">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-claude-terracotta text-white shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </div>
                <span className="text-2xl font-semibold tracking-tight text-claude-terracotta">
                  VidDoc Roadmap
                </span>
              </div>

              <p className="mt-4 text-base text-claude-subtext dark:text-claude-darkMuted">
                <span className="font-semibold text-claude-ink dark:text-claude-cream">
                  {t.signInPrefix}
                </span>{' '}
                {t.signInSubtitle}
              </p>
            </div>

            {error && (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.08] px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Blue Continue with Google Redirect Button */}
            <button
              type="button"
              onClick={handleGoogleRedirect}
              className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-[#3385FF] px-5 py-3.5 text-[15px] font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#2274F0] hover:shadow-md active:translate-y-0"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-sm">
                <GmailLogo className="h-4 w-4" />
              </span>
              <span>{t.continueWithGoogle}</span>
            </button>

            {/* OR Divider */}
            <div className="my-6 flex items-center gap-4">
              <div className="h-px flex-1 bg-claude-border dark:bg-claude-darkBorder" />
              <span className="text-xs font-medium text-claude-muted dark:text-claude-darkMuted">
                {t.orLabel}
              </span>
              <div className="h-px flex-1 bg-claude-border dark:bg-claude-darkBorder" />
            </div>

            {/* Outlined Sign in with Email Button */}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView('email');
              }}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-claude-border bg-white px-5 py-3.5 text-[15px] font-medium text-claude-ink shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-claude-ink/30 hover:bg-claude-cream/60 dark:border-claude-darkBorder dark:bg-claude-elevated dark:text-claude-cream dark:hover:bg-claude-obsidian"
            >
              <Mail className="h-5 w-5 text-claude-subtext dark:text-claude-darkMuted" />
              <span>{t.signInWithEmail}</span>
            </button>
          </div>
        ) : (
          /* VIEW 2: Sign In with Email (Gmail + Password + Remember me + Black Google Button) */
          <div className="animate-fade-in">
            <h2 className="text-center text-2xl font-semibold tracking-tight text-claude-ink dark:text-claude-cream">
              {t.signInWithEmailTitle}
            </h2>

            {error && (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.08] px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleEmailSignIn} className="mt-6 space-y-4">
              {/* Gmail Input */}
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
                <input
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.enterGmailPlaceholder}
                  className="w-full rounded-xl border border-claude-border bg-white py-3 pl-10 pr-4 text-[16px] text-claude-ink placeholder-claude-muted outline-none transition focus:border-[#3385FF] focus:ring-2 focus:ring-[#3385FF]/20 dark:border-claude-darkBorder dark:bg-claude-obsidian/70 dark:text-claude-cream dark:placeholder-claude-darkMuted sm:text-sm"
                />
              </div>

              {/* Password Input */}
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.enterPasswordPlaceholder}
                  className="w-full rounded-xl border border-claude-border bg-white py-3 pl-10 pr-10 text-[16px] text-claude-ink placeholder-claude-muted outline-none transition focus:border-[#3385FF] focus:ring-2 focus:ring-[#3385FF]/20 dark:border-claude-darkBorder dark:bg-claude-obsidian/70 dark:text-claude-cream dark:placeholder-claude-darkMuted sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-claude-muted hover:text-claude-ink dark:text-claude-darkMuted dark:hover:text-claude-cream"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {/* Remember Me Row */}
              <div className="flex items-center justify-between pt-0.5 text-sm">
                <label className="inline-flex cursor-pointer items-center gap-2 text-claude-ink dark:text-claude-cream">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-claude-border accent-[#3385FF]"
                  />
                  <span className="text-xs font-medium sm:text-sm">{t.rememberMe}</span>
                </label>
              </div>

              {/* Blue Sign In Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || !email.trim() || !password}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F94FF] px-5 py-3 text-[15px] font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#3385FF] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t.signingIn}</span>
                  </>
                ) : (
                  <span>{t.signInPrefix}</span>
                )}
              </button>
            </form>

            {/* OR Divider */}
            <div className="my-5 flex items-center gap-4">
              <div className="h-px flex-1 bg-claude-border dark:bg-claude-darkBorder" />
              <span className="text-xs font-medium text-claude-muted dark:text-claude-darkMuted">
                {t.orLabel}
              </span>
              <div className="h-px flex-1 bg-claude-border dark:bg-claude-darkBorder" />
            </div>

            {/* Black Continue with Google Redirect Button */}
            <button
              type="button"
              onClick={handleGoogleRedirect}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#0F0F0F] px-5 py-3 text-[15px] font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#222222] hover:shadow-md active:translate-y-0 dark:border dark:border-claude-darkBorder"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                <GmailLogo className="h-3.5 w-3.5" />
              </span>
              <span>{t.continueWithGoogle}</span>
            </button>

            {/* Bottom Trust Bar */}
            <div className="mt-6 flex items-center justify-center gap-5 text-xs text-claude-muted dark:text-claude-darkMuted">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                {t.secure}
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5 text-[#3385FF]" />
                {t.privateLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-purple-500" />
                {t.trusted}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
