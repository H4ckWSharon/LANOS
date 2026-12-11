"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Sparkles,
  Loader2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
} from "lucide-react";
import { LanosMascotSvg, LanosWordmark } from "./LanosLogo";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import { ACADEMIC_LEVEL_OPTIONS, EDUCATION_BOARD_OPTIONS } from "@/lib/pedagogy";
import type { StudentProfile } from "@/lib/types";

export interface RegistrationVerificationInfo {
  emailDelivered: boolean;
  emailVerifyUrl: string | null;
  parentalConsentRequired: boolean;
  parentalConsentDelivered: boolean;
  parentalConsentUrl: string | null;
}

interface AuthGateProps {
  onAuthenticated: (
    student: StudentProfile,
    verification?: RegistrationVerificationInfo | null
  ) => void;
}

const AGE_OPTIONS = Array.from({ length: 14 }, (_, i) => i + 6); // 6 to 19

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<"welcome" | "login" | "register" | "forgot">("welcome");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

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

  const handleDemoLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Demo sign-in failed.");
      onAuthenticated(data.student, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start demo.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed.");
      onAuthenticated(data.student, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const finalLang =
        preferredLanguage === "__custom__"
          ? customLanguage.trim() || "Auto"
          : preferredLanguage;

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          age,
          academicLevel,
          board,
          preferredLanguage: finalLang,
          parentEmail: age < 16 ? parentEmail.trim() : "",
          parentalConsentAccepted: age < 16 ? parentalConsentAccepted : true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed.");
      onAuthenticated(data.student, data.verification ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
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
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to send reset request.");
      setInfoMessage(data.message || "Check your email for password reset instructions.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-5 py-5 overflow-y-auto lanos-scroll bg-black">
      <div className="flex items-center justify-between mb-2">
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

      <div className="flex flex-col items-center mt-2 mb-5">
        <LanosMascotSvg className="w-20 h-30 animate-lanos-breathe" />
        <div className="mt-3">
          <LanosWordmark className="h-[17px]" />
        </div>
        <p className="mt-2.5 text-[12.5px] text-[#8E8E9E] text-center max-w-[295px] leading-relaxed">
          AI for Human Intelligence — calibrated to your exact age, class, and language.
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
          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfoMessage(null);
              setMode("register");
            }}
            className="w-full h-12 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 transition-all cursor-pointer lanos-purple-glow"
          >
            Create Student Account
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setInfoMessage(null);
                setMode("login");
              }}
              className="h-11 rounded-full bg-[#131318] border border-[#262630] hover:border-[#404052] text-[13.5px] font-medium text-white transition-colors cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="h-11 rounded-full bg-[#131318] border border-[#262630] hover:border-[#5848FF] text-[13px] font-medium text-[#C8C3FF] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#8F84FF]" />
                  Try Demo
                </>
              )}
            </button>
          </div>

          <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#6F6F7D]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5848FF]" />
            <span>EU GDPR &amp; minor-safe · Private encrypted profiles</span>
          </div>
        </div>
      )}

      {mode === "login" && (
        <form onSubmit={handleLogin} className="space-y-3 mt-1">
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
      )}

      {mode === "forgot" && (
        <form onSubmit={handleForgotPassword} className="space-y-3 mt-1">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
            <KeyRound className="w-4 h-4 text-[#8F84FF]" />
            Reset your password
          </div>
          <p className="text-[12px] text-[#8E8E9E] leading-relaxed">
            Enter your account email and we will send a secure 1-hour password reset link.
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
        <form onSubmit={handleRegister} className="space-y-2.5 pb-4">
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
            placeholder="Student email address"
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
                  My parent/guardian knows I am registering and will receive a verifiable approval
                  link.
                </span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer mt-1"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create student account"}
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
      )}
    </div>
  );
}
