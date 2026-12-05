"use client";

import React, { useState } from "react";
import { ShieldCheck, Sparkles, Loader2, ArrowRight } from "lucide-react";
import { LanosMascotSvg, LanosWordmark } from "./LanosLogo";
import type { StudentProfile } from "@/lib/types";

interface AuthGateProps {
  onAuthenticated: (student: StudentProfile) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<"welcome" | "login" | "register">("welcome");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login / Register state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [academicLevel, setAcademicLevel] = useState("Class 10");
  const [board, setBoard] = useState("SCERT Kerala");
  const [ageGroup, setAgeGroup] = useState<"under_13" | "13_to_15" | "16_to_19">("13_to_15");
  const [parentalConsentVerified, setParentalConsentVerified] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState("English");

  const handleDemoLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Demo sign-in failed.");
      onAuthenticated(data.student);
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
      onAuthenticated(data.student);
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
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          academicLevel,
          board,
          ageGroup,
          parentalConsentVerified,
          preferredLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed.");
      onAuthenticated(data.student);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-5 py-7 overflow-y-auto lanos-scroll bg-black">
      <div className="flex flex-col items-center mt-4 mb-6">
        <LanosMascotSvg className="w-24 h-36 animate-lanos-breathe" />
        <div className="mt-4">
          <LanosWordmark className="h-[18px]" />
        </div>
        <p className="mt-3 text-[12.5px] text-[#8E8E9E] text-center max-w-[280px] leading-relaxed">
          AI for Human Intelligence — learn how to think, reason, and discover answers independently.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8888]">
          {error}
        </div>
      )}

      {mode === "welcome" && (
        <div className="mt-auto space-y-3 pb-2">
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="w-full h-12 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 transition-all cursor-pointer lanos-purple-glow"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Continue as Demo Student
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode("login");
              }}
              className="h-11 rounded-full bg-[#131318] border border-[#262630] hover:border-[#404052] text-[13.5px] font-medium text-white transition-colors cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode("register");
              }}
              className="h-11 rounded-full bg-[#131318] border border-[#262630] hover:border-[#404052] text-[13.5px] font-medium text-white transition-colors cursor-pointer"
            >
              Create account
            </button>
          </div>

          <div className="pt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#6F6F7D]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5848FF]" />
            <span>Built for learners under 20 · Private & student-safe</span>
          </div>
        </div>
      )}

      {mode === "login" && (
        <form onSubmit={handleLogin} className="space-y-3 mt-2">
          <div className="space-y-2.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Student email (e.g. anjali@lanos.edu)"
              className="w-full h-11 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
            />
            <input
              type="password"
              required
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

          <button
            type="button"
            onClick={() => setMode("welcome")}
            className="w-full py-2 text-[12.5px] text-[#8E8E9E] hover:text-white cursor-pointer"
          >
            ← Back to options
          </button>
        </form>
      )}

      {mode === "register" && (
        <form onSubmit={handleRegister} className="space-y-2.5 mt-1 pb-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 characters)"
            className="w-full h-10 rounded-xl bg-[#121216] border border-[#262630] px-3.5 text-[13.5px] text-white placeholder-[#747483] focus:outline-none focus:border-[#5848FF]"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={academicLevel}
              onChange={(e) => setAcademicLevel(e.target.value)}
              className="h-10 rounded-xl bg-[#121216] border border-[#262630] px-3 text-[13px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              {["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12", "Undergraduate"].map(
                (lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                )
              )}
            </select>
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value)}
              className="h-10 rounded-xl bg-[#121216] border border-[#262630] px-3 text-[13px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              {["SCERT Kerala", "CBSE", "ICSE", "IB", "State Board", "General"].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value as typeof ageGroup)}
              className="h-10 rounded-xl bg-[#121216] border border-[#262630] px-3 text-[13px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              <option value="under_13">Age under 13</option>
              <option value="13_to_15">Age 13 – 15</option>
              <option value="16_to_19">Age 16 – 19</option>
            </select>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="h-10 rounded-xl bg-[#121216] border border-[#262630] px-3 text-[13px] text-white focus:outline-none focus:border-[#5848FF]"
            >
              {["English", "Malayalam", "Hindi", "Tamil", "Spanish"].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          {ageGroup === "under_13" && (
            <label className="flex items-start gap-2.5 rounded-xl bg-[#5848FF]/10 border border-[#5848FF]/35 p-3 text-[12px] text-[#D0CCF8] cursor-pointer">
              <input
                type="checkbox"
                checked={parentalConsentVerified}
                onChange={(e) => setParentalConsentVerified(e.target.checked)}
                className="mt-0.5 accent-[#5848FF]"
              />
              <span>
                I confirm that a parent or legal guardian has reviewed and approved my LANOS student account (minor privacy protection).
              </span>
            </label>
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
            onClick={() => setMode("welcome")}
            className="w-full py-1.5 text-[12.5px] text-[#8E8E9E] hover:text-white cursor-pointer"
          >
            ← Back to options
          </button>
        </form>
      )}
    </div>
  );
}
