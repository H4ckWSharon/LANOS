"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Loader2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  MailCheck,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { LanosMascotSvg, LanosWordmark } from "./LanosLogo";
import { createClient } from "@/lib/supabase/client";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import { ACADEMIC_LEVEL_OPTIONS, EDUCATION_BOARD_OPTIONS } from "@/lib/pedagogy";
import type { StudentProfile } from "@/lib/types";

interface AuthGateProps {
  initialError?: string | null;
  onAuthenticated: () => void;
}

const AGE_OPTIONS = Array.from({ length: 14 }, (_, i) => i + 6); // 6 to 19

function GoogleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthGate({ initialError = null, onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<"welcome" | "login" | "register" | "forgot" | "verify_pending">(
    "welcome"
  );
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Login / Register state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [age, setAge] = useState<number>(15);
  const [academicLevel, setAcademicLevel] = useState("Class 10 / Klasse 10");
  const [board, setBoard] = useState("CBSE");
  const [preferredLanguage, setPreferredLanguage] = useState("Auto");
  const [customLanguage, setCustomLanguage] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [parentalConsentAccepted, setParentalConsentAccepted] = useState(false);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setError(null);
    setInfoMessage(null);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/auth/callback?next=/app`,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });
      if (oauthErr) {
        throw oauthErr;
      }
      // Browser redirects to Google automatically
    } catch (err) {
      setGoogleLoading(false);
      setError(
        err instanceof Error
          ? err.message
          : "Google sign-in could not be started. Please check Google OAuth configuration."
      );
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMessage(null);
    try {
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInErr) {
        const msg = signInErr.message || "Sign in failed.";
        if (msg.toLowerCase().includes("email not confirmed")) {
          setNeedsVerificationEmail(email.trim().toLowerCase());
          setMode("verify_pending");
          setInfoMessage(
            "Your email address is not verified yet. Check your inbox or click Resend below."
          );
          return;
        }
        throw new Error(msg);
      }

      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError("Password must be at least 8 characters with both letters and numbers.");
      return;
    }

    if (age < 16) {
      if (!parentEmail.trim() || !parentEmail.includes("@")) {
        setError("Students under 16 must enter a parent or guardian email address.");
        return;
      }
      if (!parentalConsentAccepted) {
        setError("Please confirm your parent or guardian is aware of this registration.");
        return;
      }
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const cleanEmail = email.trim().toLowerCase();
      const finalLang =
        preferredLanguage === "__custom__"
          ? customLanguage.trim() || "Auto"
          : preferredLanguage;

      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/app`,
          data: {
            name: name.trim(),
            age,
            academic_level: academicLevel,
            board,
            preferred_language: finalLang,
            parent_email: age < 16 ? parentEmail.trim().toLowerCase() : "",
            onboarding_completed: true,
          },
        },
      });

      if (signUpErr) {
        throw new Error(signUpErr.message);
      }

      // Supabase returns empty identities array when email already exists (anti-enumeration)
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError("An account with this email already exists. Please sign in or use Google.");
        return;
      }

      if (data.session) {
        onAuthenticated();
        return;
      }

      // Email verification required — show dedicated verification screen
      setNeedsVerificationEmail(cleanEmail);
      setResendCooldown(60);
      setMode("verify_pending");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = needsVerificationEmail || email.trim().toLowerCase();
    if (!targetEmail || resendCooldown > 0) return;

    setLoading(true);
    setError(null);
    setInfoMessage(null);
    try {
      const supabase = createClient();
      const { error: resendErr } = await supabase.auth.resend({
        type: "signup",
        email: targetEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/app`,
        },
      });
      if (resendErr) throw new Error(resendErr.message);
      setResendCooldown(60);
      setInfoMessage(`Fresh verification email sent to ${targetEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend verification email.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMessage(null);
    try {
      const supabase = createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            "/verify?type=reset"
          )}`,
        }
      );
      if (resetErr) throw new Error(resetErr.message);
      setInfoMessage(
        "If an account exists for that email, a secure password reset link is on its way."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send reset email.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:grid lg:grid-cols-2 min-h-0 overflow-y-auto lg:overflow-hidden bg-black">
      {/* Desktop Left Showcase Panel (>= lg) */}
      <div className="hidden lg:flex flex-col justify-between p-10 xl:p-14 bg-[#050508] border-r border-[#1B1B24] relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-[#5848FF]/14 blur-[110px]"
        />
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] text-[#9A9AAE] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to LANOS Homepage</span>
          </Link>
          <span className="px-3 py-1 rounded-full bg-[#5848FF]/15 border border-[#5848FF]/30 text-[11px] uppercase tracking-[0.14em] text-[#B8B0FF]">
            All Languages · Ages 6–19
          </span>
        </div>

        <div className="relative z-10 max-w-lg my-auto py-8 space-y-6">
          <div className="flex items-center gap-5">
            <LanosMascotSvg className="w-20 h-28 animate-lanos-breathe shrink-0" />
            <div className="space-y-2">
              <LanosWordmark className="h-[22px]" />
              <p className="text-[12px] uppercase tracking-[0.18em] text-[#8E84FF]">
                AI for Human Intelligence
              </p>
            </div>
          </div>

          <h1 className="text-[34px] xl:text-[40px] font-semibold tracking-tight leading-[1.15] text-white">
            Do not think for the student.{" "}
            <span className="text-[#A59BFF]">Teach the student how to think.</span>
          </h1>

          <p className="text-[15px] text-[#9C9CAE] leading-relaxed">
            Every question becomes a structured 4-option reasoning challenge, adaptive examination,
            or 10-step guided discovery pathway — calibrated precisely to your exact age, school
            class, and preferred language.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl bg-[#0D0D13] border border-[#22222F] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A59BFF]">
                Think
              </p>
              <p className="text-[12px] text-[#C8C8D8] leading-snug">
                4-option challenges with hidden answers &amp; Socratic hints
              </p>
            </div>
            <div className="rounded-2xl bg-[#0D0D13] border border-[#22222F] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A59BFF]">
                Exam
              </p>
              <p className="text-[12px] text-[#C8C8D8] leading-snug">
                10, 15, or 20Q timed tests &amp; gap diagnostics
              </p>
            </div>
            <div className="rounded-2xl bg-[#0D0D13] border border-[#22222F] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A59BFF]">
                Study
              </p>
              <p className="text-[12px] text-[#C8C8D8] leading-snug">
                10-step pathways that build real understanding
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-[12px] text-[#7A7A8E]">
          <ShieldCheck className="w-4 h-4 text-[#5848FF]" />
          <span>Supabase Auth · Row-Level Security · GDPR &amp; Under-16 Minor-Safe</span>
        </div>
      </div>

      {/* Right Auth Column (Full-screen mobile / Centered card on desktop & tablet) */}
      <div className="flex-1 flex flex-col lg:items-center lg:justify-center px-5 py-5 sm:px-8 lg:p-10 overflow-y-auto lanos-scroll bg-black">
        <div className="w-full max-w-[440px] mx-auto flex-1 lg:flex-initial flex flex-col lg:rounded-[28px] lg:bg-[#0A0A0F] lg:border lg:border-[#20202C] lg:p-7 lg:shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
          <div className="flex lg:hidden items-center justify-between mb-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12px] text-[#8A8A9C] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              LANOS Home
            </Link>
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#7E76E8]">
              All Languages · Ages 6–19
            </span>
          </div>

          <div className="flex flex-col items-center mt-2 mb-5 lg:mt-0">
            <LanosMascotSvg className="w-20 h-30 lg:w-14 lg:h-20 animate-lanos-breathe" />
            <div className="mt-3">
              <LanosWordmark className="h-[17px] lg:h-[15px]" />
            </div>
            <p className="mt-2.5 text-[12.5px] text-[#8E8E9E] text-center max-w-[310px] leading-relaxed">
              {mode === "register"
                ? "Create your personal LANOS student profile."
                : mode === "login"
                ? "Sign in to continue your thinking journey."
                : mode === "verify_pending"
                ? "One quick step to activate your account."
                : "AI for Human Intelligence — calibrated to your exact age, class, and language."}
            </p>
          </div>

      {error && (
        <div className="mb-3.5 rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8888]">
          {error}
        </div>
      )}

      {infoMessage && (
        <div className="mb-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/40 px-3.5 py-2.5 text-[12.5px] text-emerald-300 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMessage}</span>
        </div>
      )}

      {mode === "welcome" && (
        <div className="mt-auto space-y-3 pb-2">
          {/* Primary Google OAuth CTA */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="w-full h-12 rounded-full bg-white hover:bg-[#F1F1F5] text-[#0B0B10] font-semibold text-[14.5px] flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#5848FF]" />
            ) : (
              <>
                <GoogleIcon className="w-[18px] h-[18px]" />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-3 py-0.5">
            <span className="flex-1 h-px bg-[#22222C]" />
            <span className="text-[11px] uppercase tracking-[0.12em] text-[#6E6E7D]">or</span>
            <span className="flex-1 h-px bg-[#22222C]" />
          </div>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfoMessage(null);
              setMode("register");
            }}
            className="w-full h-12 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 transition-all cursor-pointer lanos-purple-glow"
          >
            Sign up with Email
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfoMessage(null);
              setMode("login");
            }}
            className="w-full h-11 rounded-full bg-[#131318] border border-[#262630] hover:border-[#404052] text-[13.5px] font-medium text-white transition-colors cursor-pointer"
          >
            Already have an account? Sign in
          </button>

          <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#6F6F7D]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5848FF]" />
            <span>Supabase Auth · Verified Email &amp; GDPR Minor-Safe</span>
          </div>
        </div>
      )}

      {mode === "verify_pending" && (
        <div className="mt-1 rounded-2xl bg-[#111117] border border-[#262636] p-5 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#5848FF]/18 border border-[#5848FF]/40 flex items-center justify-center mx-auto text-[#A89EFF]">
            <MailCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[18px] font-bold text-white">Verify your email</h2>
            <p className="text-[13px] text-[#B4B4C6] leading-relaxed">
              We sent a verification link to{" "}
              <strong className="text-white">{needsVerificationEmail || email}</strong>. Click the
              link in your inbox to activate your LANOS account.
            </p>
            <p className="text-[11.5px] text-[#7D7D8F]">
              Don&apos;t see it? Check your spam or promotions folder.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={loading || resendCooldown > 0}
              onClick={handleResendVerification}
              className="w-full h-11 rounded-full bg-[#191924] border border-[#2E2E40] hover:border-[#5848FF] disabled:opacity-50 text-[13px] font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[#A59BFF]" />
                  {resendCooldown > 0
                    ? `Resend email in ${resendCooldown}s`
                    : "Resend verification email"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setInfoMessage(null);
                setMode("login");
              }}
              className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-[13.5px] font-semibold text-white cursor-pointer"
            >
              I&apos;ve verified — Sign in
            </button>
          </div>
        </div>
      )}

      {mode === "login" && (
        <div className="space-y-3 mt-1">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="w-full h-11 rounded-full bg-white hover:bg-[#F1F1F5] text-[#0B0B10] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#5848FF]" />
            ) : (
              <>
                <GoogleIcon className="w-4 h-4" />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-3">
            <span className="flex-1 h-px bg-[#22222C]" />
            <span className="text-[10.5px] uppercase tracking-[0.12em] text-[#6E6E7D]">
              or email
            </span>
            <span className="flex-1 h-px bg-[#22222C]" />
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div className="space-y-2.5">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Student email"
                className="w-full h-11 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
              />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full h-11 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Sign in to LANOS"}
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfoMessage(null);
                  setMode("welcome");
                }}
                className="text-[12px] text-[#8E8E9E] hover:text-white cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfoMessage(null);
                  setMode("forgot");
                }}
                className="text-[12px] text-[#A59BFF] hover:text-white cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
          </form>
        </div>
      )}

      {mode === "forgot" && (
        <form onSubmit={handleForgotPassword} className="space-y-3 mt-1">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
            <KeyRound className="w-4 h-4 text-[#8F84FF]" />
            Reset your password
          </div>
          <p className="text-[12px] text-[#8E8E9E] leading-relaxed">
            Enter your account email and we will send a secure password reset link via Supabase Auth.
          </p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Student email"
            className="w-full h-11 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Reset Link"}
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfoMessage(null);
              setMode("login");
            }}
            className="w-full py-1.5 text-[12px] text-[#8E8E9E] hover:text-white cursor-pointer"
          >
            ← Back to sign in
          </button>
        </form>
      )}

      {mode === "register" && (
        <div className="space-y-3 pb-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="w-full h-10 rounded-full bg-white hover:bg-[#F1F1F5] text-[#0B0B10] font-semibold text-[13px] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#5848FF]" />
            ) : (
              <>
                <GoogleIcon className="w-4 h-4" />
                <span>Sign up quickly with Google</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-3">
            <span className="flex-1 h-px bg-[#22222C]" />
            <span className="text-[10.5px] uppercase tracking-[0.12em] text-[#6E6E7D]">
              or create with email
            </span>
            <span className="flex-1 h-px bg-[#22222C]" />
          </div>

          <form onSubmit={handleRegister} className="space-y-2.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Student full name"
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
            />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Student email address (verification required)"
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (8+ chars, letters & numbers)"
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
                  Student Age
                </label>
                <select
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white focus:outline-none focus:border-[#5848FF]"
                >
                  {AGE_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      Age {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
                  Class / Grade
                </label>
                <select
                  value={academicLevel}
                  onChange={(e) => setAcademicLevel(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white focus:outline-none focus:border-[#5848FF]"
                >
                  {ACADEMIC_LEVEL_OPTIONS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
                  Curriculum / System
                </label>
                <select
                  value={board}
                  onChange={(e) => setBoard(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white focus:outline-none focus:border-[#5848FF]"
                >
                  {EDUCATION_BOARD_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
                  Language
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white truncate focus:outline-none focus:border-[#5848FF]"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                  <option value="__custom__">Other / Custom Language…</option>
                </select>
              </div>
            </div>

            {preferredLanguage === "__custom__" && (
              <input
                type="text"
                required
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder="Type any language (e.g. Hausa, Sinhala, Nepali, Catalan…)"
                className="w-full h-10 rounded-xl bg-[#121216] border border-[#5848FF]/50 px-3.5 text-[13px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
              />
            )}

            {age < 16 && (
              <div className="rounded-xl bg-[#5848FF]/10 border border-[#5848FF]/35 p-3 space-y-2">
                <p className="text-[11.5px] font-semibold text-[#CFCBFF] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#8F84FF]" />
                  Parent / Guardian Consent (Required Under 16)
                </p>
                <input
                  type="email"
                  required
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  placeholder="Parent or guardian email address"
                  className="w-full h-9 rounded-lg bg-[#0A0A10] border border-[#2E2E42] px-3 text-[12.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
                />
                <label className="flex items-start gap-2 text-[11.5px] text-[#C8C4F2] cursor-pointer leading-snug">
                  <input
                    type="checkbox"
                    checked={parentalConsentAccepted}
                    onChange={(e) => setParentalConsentAccepted(e.target.checked)}
                    className="mt-0.5 accent-[#5848FF]"
                  />
                  <span>
                    My parent/guardian knows I am registering and can approve my account.
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer mt-1"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Create account & verify email"
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode("welcome");
              }}
              className="w-full py-1 text-[12px] text-[#8E8E9E] hover:text-white cursor-pointer"
            >
              ← Back to options
            </button>
          </form>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}

/**
 * 1-step post-Google OAuth calibration screen so LANOS adapts every Think, Exam,
 * and Study response to the student's exact Age (6-19), Class/Grade, Curriculum, and Language.
 */
export function OnboardingCalibration({
  student,
  onCompleted,
}: {
  student: StudentProfile;
  onCompleted: (updated: StudentProfile) => void;
}) {
  const [name, setName] = useState(student.name);
  const [age, setAge] = useState(student.age || 15);
  const [academicLevel, setAcademicLevel] = useState(
    student.academicLevel || "Class 10 / Klasse 10"
  );
  const [board, setBoard] = useState(student.board || "CBSE");
  const [preferredLanguage, setPreferredLanguage] = useState(student.preferredLanguage || "Auto");
  const [customLanguage, setCustomLanguage] = useState("");
  const [parentEmail, setParentEmail] = useState(student.parentEmail || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (age < 16 && (!parentEmail.trim() || !parentEmail.includes("@"))) {
      setError("Students under 16 must add a parent or guardian email address.");
      return;
    }

    setSaving(true);
    try {
      const finalLang =
        preferredLanguage === "__custom__"
          ? customLanguage.trim() || "Auto"
          : preferredLanguage;

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || student.name,
          age,
          academicLevel,
          board,
          preferredLanguage: finalLang,
          parentEmail: age < 16 ? parentEmail.trim().toLowerCase() : "",
          onboardingCompleted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save learning calibration.");
      onCompleted(data.student);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 sm:px-8 overflow-y-auto lanos-scroll bg-black">
      <div className="w-full max-w-[480px] rounded-[28px] bg-[#0A0A0F] border border-[#20202C] p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.8)]">
        <div className="flex flex-col items-center text-center mb-5">
        {student.avatarUrl ? (
          <img
            src={student.avatarUrl}
            alt={student.name}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full border-2 border-[#5848FF] object-cover mb-3"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#5848FF] flex items-center justify-center text-[20px] font-bold text-white mb-3">
            {student.initials}
          </div>
        )}
        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#9E94FF] mb-1">
          <Sparkles className="w-3.5 h-3.5" />
          One-time calibration
        </span>
        <h1 className="text-[20px] font-bold text-white">Welcome, {student.name.split(" ")[0]}!</h1>
        <p className="text-[12.5px] text-[#8E8E9E] mt-1 max-w-[300px] leading-relaxed">
          Tell LANOS your age, class, and language so every thinking challenge, exam, and study
          guide matches your exact level.
        </p>
      </div>

      {error && (
        <div className="mb-3 rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8888]">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="block text-[10.5px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
            Display Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13px] text-white focus:outline-none focus:border-[#5848FF]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10.5px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
              Student Age (6–19)
            </label>
            <select
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              {AGE_OPTIONS.map((a) => (
                <option key={a} value={a}>
                  Age {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
              Class / Grade
            </label>
            <select
              value={academicLevel}
              onChange={(e) => setAcademicLevel(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              {ACADEMIC_LEVEL_OPTIONS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10.5px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
              Curriculum / Board
            </label>
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              {EDUCATION_BOARD_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] uppercase tracking-wider text-[#7A7A8C] mb-1 px-0.5">
              Language
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-2.5 text-[12.5px] text-white truncate focus:outline-none focus:border-[#5848FF]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
              <option value="__custom__">Other / Custom…</option>
            </select>
          </div>
        </div>

        {preferredLanguage === "__custom__" && (
          <input
            type="text"
            required
            value={customLanguage}
            onChange={(e) => setCustomLanguage(e.target.value)}
            placeholder="Type any language…"
            className="w-full h-10 rounded-xl bg-[#121216] border border-[#5848FF]/50 px-3.5 text-[13px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
          />
        )}

        {age < 16 && (
          <div className="rounded-xl bg-[#5848FF]/10 border border-[#5848FF]/35 p-3 space-y-1.5">
            <p className="text-[11.5px] font-semibold text-[#CFCBFF] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#8F84FF]" />
              Parent / Guardian Email (Under 16 Safety)
            </p>
            <input
              type="email"
              required
              value={parentEmail}
              onChange={(e) => setParentEmail(e.target.value)}
              placeholder="Parent or guardian email address"
              className="w-full h-9 rounded-lg bg-[#0A0A10] border border-[#2E2E42] px-3 text-[12.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer mt-2 lanos-purple-glow"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              Start Thinking with LANOS
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>
      </div>
    </div>
  );
}
