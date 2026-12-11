"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  GraduationCap,
  Globe,
  Bell,
  HelpCircle,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Download,
  AlertTriangle,
  X,
  Loader2,
  BookOpen,
  Smartphone,
  Laptop,
  Lock,
  CheckCircle2,
  Copy,
  Check,
} from "lucide-react";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import { ACADEMIC_LEVEL_OPTIONS, EDUCATION_BOARD_OPTIONS } from "@/lib/pedagogy";
import type { ActiveSessionInfo, KnowledgeGapRecord, StudentProfile } from "@/lib/types";
import type { PwaState } from "@/lib/pwa";

interface ProfileScreenProps {
  student: StudentProfile;
  knowledgeGaps: KnowledgeGapRecord[];
  pwa: PwaState;
  onProfileUpdated: (student: StudentProfile) => void;
  onStudyGap: (topic: string, gapId: string) => void;
  onLoggedOut: () => void;
}

const AGE_OPTIONS = Array.from({ length: 14 }, (_, i) => i + 6);

export function ProfileScreen({
  student,
  knowledgeGaps,
  pwa,
  onProfileUpdated,
  onStudyGap,
  onLoggedOut,
}: ProfileScreenProps) {
  const [modal, setModal] = useState<"board" | "language" | "safety" | "install" | null>(null);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [ageDraft, setAgeDraft] = useState(student.age);
  const [boardDraft, setBoardDraft] = useState(student.board);
  const [classDraft, setClassDraft] = useState(student.academicLevel);
  const [langSearch, setLangSearch] = useState("");
  const [customLangDraft, setCustomLangDraft] = useState("");

  // Security & Sessions modal state
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<{ label: string; url: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [securityMsg, setSecurityMsg] = useState<string | null>(null);
  const [securityErr, setSecurityErr] = useState<string | null>(null);

  useEffect(() => {
    if (modal !== "safety") return;
    setLoadingSessions(true);
    setSecurityMsg(null);
    setSecurityErr(null);
    fetch("/api/auth/sessions")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.sessions)) setSessions(data.sessions);
      })
      .catch(() => {})
      .finally(() => setLoadingSessions(false));
  }, [modal]);

  const updateProfile = async (patch: Record<string, unknown>) => {
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.student) {
        onProfileUpdated(data.student);
        setModal(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onLoggedOut();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleRequestVerification = async (type: "email" | "consent") => {
    setSaving(true);
    setSecurityMsg(null);
    setSecurityErr(null);
    try {
      const res = await fetch("/api/auth/request-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to generate verification link.");
      if (data.alreadyVerified) {
        setSecurityMsg("Already verified.");
      } else if (data.verifyUrl) {
        setGeneratedLink({
          label: type === "email" ? "Email Verification Link" : "Parent / Guardian Approval Link",
          url: data.verifyUrl,
        });
        setSecurityMsg(
          data.delivered
            ? "Verification email sent! You can also use the link below."
            : "Verification link ready below."
        );
      } else {
        setSecurityMsg("Verification email sent!");
      }
    } catch (err) {
      setSecurityErr(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setSaving(true);
    setSecurityMsg(null);
    try {
      const res = await fetch("/api/auth/sessions", { method: "DELETE" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
        setSecurityMsg(`Signed out ${data.revokedCount ?? 0} other session(s).`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSecurityMsg(null);
    setSecurityErr(null);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Password update failed.");
      setCurrentPassword("");
      setNewPassword("");
      setSecurityMsg(data.message);
    } catch (err) {
      setSecurityErr(err instanceof Error ? err.message : "Password update failed.");
    } finally {
      setSaving(false);
    }
  };

  const filteredLanguages = SUPPORTED_LANGUAGES.filter(
    (l) =>
      !langSearch.trim() ||
      l.label.toLowerCase().includes(langSearch.toLowerCase()) ||
      l.nativeName.toLowerCase().includes(langSearch.toLowerCase())
  );

  const shortClass = (student.academicLevel || "Class 10").split("/")[0].trim();

  return (
    <div className="flex-1 flex flex-col min-h-0 relative bg-black">
      <div className="flex-1 overflow-y-auto lanos-scroll px-4 pt-3 pb-6">
        {/* User Identity Header matching Figma 05 · Profile */}
        <div className="flex items-center gap-4 mb-5">
          <div className="w-[62px] h-[62px] rounded-full bg-[#5848FF] flex items-center justify-center text-[20px] font-bold text-white shrink-0 shadow-[0_0_24px_rgba(88,72,255,0.42)]">
            {student.initials}
          </div>
          <div className="min-w-0">
            <h1 className="text-[20px] font-bold text-white truncate">{student.name}</h1>
            <p className="text-[13px] text-[#7E7E8C] truncate mt-0.5">
              Age {student.age} · {shortClass} · {student.board}
            </p>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span
                className={`text-[10.5px] px-2 py-0.5 rounded-full border ${
                  student.emailVerified
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                }`}
              >
                {student.emailVerified ? "Email Verified" : "Verify Email"}
              </span>
              {student.age < 16 && (
                <span
                  className={`text-[10.5px] px-2 py-0.5 rounded-full border ${
                    student.parentalConsentVerified
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-[#5848FF]/15 border-[#5848FF]/40 text-[#CFCBFF]"
                  }`}
                >
                  {student.parentalConsentVerified ? "Guardian Approved" : "Guardian Pending"}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 3-Column Stat Cards matching Figma 05 · Profile */}
        <div className="grid grid-cols-3 gap-2.5 mb-5">
          <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-3.5">
            <p className="text-[22px] font-bold text-white tabular-nums">{student.streakDays}</p>
            <p className="text-[11.5px] text-[#7E7E8C] mt-0.5">Day streak</p>
          </div>
          <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-3.5">
            <p className="text-[22px] font-bold text-white tabular-nums">{student.testsTaken}</p>
            <p className="text-[11.5px] text-[#7E7E8C] mt-0.5">Tests taken</p>
          </div>
          <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-3.5">
            <p className="text-[22px] font-bold text-white tabular-nums">{student.avgScore}%</p>
            <p className="text-[11.5px] text-[#7E7E8C] mt-0.5">Avg. score</p>
          </div>
        </div>

        {/* Compact Learning Profile / Knowledge Gaps Bridge */}
        <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-3.5 mb-5 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.11em] text-[#7A7A89]">
            <span>Learning Intelligence</span>
            <span className="text-[#A89EFF] capitalize font-semibold">
              {student.difficultyLevel} · {student.retentionScore}% retention
            </span>
          </div>

          {knowledgeGaps.length === 0 ? (
            <p className="text-[12.5px] text-[#8E8E9E]">
              No unresolved knowledge gaps — keep challenging yourself in Think &amp; Exam modes!
            </p>
          ) : (
            <div className="space-y-1.5">
              {knowledgeGaps.slice(0, 2).map((gap) => (
                <button
                  key={gap.id}
                  type="button"
                  onClick={() => onStudyGap(`${gap.topic}: ${gap.concept}`, gap.id)}
                  className="w-full text-left rounded-xl bg-[#0D0D12] border border-[#242430] hover:border-[#5848FF] px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-white truncate flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                      {gap.concept}
                    </p>
                    <p className="text-[11px] text-[#7E7E8C] truncate">
                      {gap.subject} · Mastery {Math.round(gap.masteryScore)}%
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#A89EFF] shrink-0">
                    <BookOpen className="w-3 h-3" />
                    Study
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* PREFERENCES Group matching Figma 05 · Profile */}
        <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[#767685] mb-2.5 px-1">
          PREFERENCES
        </p>

        <div className="rounded-2xl bg-[#121216] border border-[#24242D] divide-y divide-[#202029] overflow-hidden mb-4">
          <button
            type="button"
            onClick={() => {
              setAgeDraft(student.age);
              setBoardDraft(student.board);
              setClassDraft(student.academicLevel);
              setModal("board");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <GraduationCap className="w-[18px] h-[18px] text-[#C6C6D4]" strokeWidth={1.8} />
              Age, class &amp; board
            </span>
            <span className="flex items-center gap-1.5 text-[12.5px] text-[#7E7E8C] max-w-[165px] truncate">
              <span className="truncate">
                Age {student.age} · {shortClass}
              </span>
              <ChevronRight className="w-4 h-4 text-[#6B6B79] shrink-0" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLangSearch("");
              setCustomLangDraft("");
              setModal("language");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <Globe className="w-[18px] h-[18px] text-[#C6C6D4]" strokeWidth={1.8} />
              Language (All)
            </span>
            <span className="flex items-center gap-1.5 text-[12.5px] text-[#7E7E8C] max-w-[165px] truncate">
              <span className="truncate">{student.preferredLanguage}</span>
              <ChevronRight className="w-4 h-4 text-[#6B6B79] shrink-0" />
            </span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              updateProfile({ notificationsEnabled: !student.notificationsEnabled })
            }
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <Bell className="w-[18px] h-[18px] text-[#C6C6D4]" strokeWidth={1.8} />
              Notifications
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-[#7E7E8C]">
              <span>{student.notificationsEnabled ? "On" : "Off"}</span>
              <ChevronRight className="w-4 h-4 text-[#6B6B79]" />
            </span>
          </button>

          <button
            type="button"
            onClick={async () => {
              if (pwa.isStandalone) return;
              const outcome = await pwa.installApp();
              if (outcome === "ios_guide" || outcome === "unavailable") {
                setModal("install");
              }
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <Smartphone className="w-[18px] h-[18px] text-[#A9A0FF]" strokeWidth={1.8} />
              Install LANOS app
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-[#7E7E8C]">
              <span className={pwa.isStandalone ? "text-[#4ADE80]" : "text-[#A9A0FF]"}>
                {pwa.isStandalone ? "Installed" : "PWA"}
              </span>
              {!pwa.isStandalone && <ChevronRight className="w-4 h-4 text-[#6B6B79]" />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setModal("safety")}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <HelpCircle className="w-[18px] h-[18px] text-[#C6C6D4]" strokeWidth={1.8} />
              Security, safety &amp; privacy
            </span>
            <ChevronRight className="w-4 h-4 text-[#6B6B79]" />
          </button>
        </div>

        {/* Separate Coral-Red Log Out Card */}
        <button
          type="button"
          disabled={loggingOut}
          onClick={handleLogout}
          className="w-full rounded-2xl bg-[#121216] border border-[#24242D] hover:border-[#DC4545]/50 px-4 py-3.5 flex items-center gap-3 text-[14px] font-medium text-[#E04C4C] transition-colors cursor-pointer"
        >
          {loggingOut ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin" />
          ) : (
            <LogOut className="w-[18px] h-[18px]" strokeWidth={1.9} />
          )}
          <span>Log out</span>
        </button>

        {/* Footer */}
        <div className="pt-6 text-center text-[11.5px] text-[#5E5E6C] tracking-wide flex items-center justify-center gap-3">
          <span>LANOS · v2.0</span>
          <span>·</span>
          <Link href="/" className="hover:text-[#A9A0FF] transition-colors">
            Homepage
          </Link>
        </div>
      </div>

      {/* Interactive Dark Sheet Modal */}
      {modal && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-xs z-30 flex items-end p-3">
          <div className="w-full max-h-[85%] overflow-y-auto lanos-scroll rounded-3xl bg-[#14141A] border border-[#2A2A36] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-white">
                {modal === "board"
                  ? "Age, Class & Curriculum"
                  : modal === "language"
                  ? "Choose Any Language"
                  : modal === "install"
                  ? "Install LANOS App"
                  : "Security, Minor Safety & Privacy"}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="w-8 h-8 rounded-full bg-[#1E1E28] flex items-center justify-center text-[#9A9AA8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal === "board" && (
              <div className="space-y-3">
                <p className="text-[12px] text-[#9A9AAE]">
                  LANOS calibrates every explanation, hint, and exam question to your exact age and
                  school class.
                </p>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#8A8A9C] mb-1">
                    Student Age (6–19)
                  </label>
                  <select
                    value={ageDraft}
                    onChange={(e) => setAgeDraft(Number(e.target.value))}
                    className="w-full h-11 rounded-xl bg-[#0C0C10] border border-[#282834] px-3 text-[13.5px] text-white"
                  >
                    {AGE_OPTIONS.map((a) => (
                      <option key={a} value={a}>
                        Age {a} years
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#8A8A9C] mb-1">
                    Class / Grade
                  </label>
                  <select
                    value={classDraft}
                    onChange={(e) => setClassDraft(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#0C0C10] border border-[#282834] px-3 text-[13.5px] text-white"
                  >
                    {ACADEMIC_LEVEL_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#8A8A9C] mb-1">
                    Curriculum / School System
                  </label>
                  <select
                    value={boardDraft}
                    onChange={(e) => setBoardDraft(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#0C0C10] border border-[#282834] px-3 text-[13.5px] text-white"
                  >
                    {EDUCATION_BOARD_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    updateProfile({
                      age: ageDraft,
                      academicLevel: classDraft,
                      board: boardDraft,
                    })
                  }
                  className="w-full h-11 rounded-full bg-[#5848FF] text-white font-semibold text-[14px] cursor-pointer"
                >
                  {saving ? "Saving…" : "Save calibration"}
                </button>
              </div>
            )}

            {modal === "language" && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  placeholder="Search 30+ languages (Deutsch, Hindi, Arabic…)"
                  className="w-full h-10 rounded-xl bg-[#0C0C10] border border-[#282834] px-3.5 text-[13px] text-white placeholder-[#747483] outline-none focus:border-[#5848FF]"
                />
                <div className="max-h-[240px] overflow-y-auto lanos-scroll space-y-1.5 pr-1">
                  {filteredLanguages.map((lang) => (
                    <button
                      key={lang.value}
                      type="button"
                      disabled={saving}
                      onClick={() => updateProfile({ preferredLanguage: lang.value })}
                      className={`w-full py-2.5 px-3.5 rounded-xl border text-left text-[13.5px] flex items-center justify-between cursor-pointer ${
                        student.preferredLanguage === lang.value
                          ? "bg-[#5848FF]/18 border-[#5848FF] text-white"
                          : "bg-[#0C0C10] border-[#252530] text-[#D4D4E0]"
                      }`}
                    >
                      <span>{lang.label}</span>
                      {student.preferredLanguage === lang.value && (
                        <span className="text-[11px] text-[#B3ABFF]">Active</span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#242432] flex gap-2">
                  <input
                    type="text"
                    value={customLangDraft}
                    onChange={(e) => setCustomLangDraft(e.target.value)}
                    placeholder="Or type ANY other language…"
                    className="flex-1 h-10 rounded-xl bg-[#0C0C10] border border-[#282834] px-3 text-[12.5px] text-white placeholder-[#747483] outline-none focus:border-[#5848FF]"
                  />
                  <button
                    type="button"
                    disabled={saving || customLangDraft.trim().length < 2}
                    onClick={() => updateProfile({ preferredLanguage: customLangDraft.trim() })}
                    className="px-4 h-10 rounded-xl bg-[#5848FF] disabled:opacity-40 text-white text-[12.5px] font-semibold cursor-pointer"
                  >
                    Set
                  </button>
                </div>
              </div>
            )}

            {modal === "install" && (
              <div className="space-y-3 text-[13px] text-[#C8C8D8] leading-relaxed">
                {pwa.isIosSafari ? (
                  <ol className="space-y-2 list-decimal list-inside">
                    <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> to launch LANOS full-screen like a native app.</li>
                  </ol>
                ) : (
                  <p>
                    Open your browser menu (or click the install icon in the address bar) and
                    select <strong>Install LANOS</strong> or <strong>Add to Home Screen</strong> to
                    use LANOS as a standalone app.
                  </p>
                )}
              </div>
            )}

            {modal === "safety" && (
              <div className="space-y-3.5 text-[12.5px] text-[#B6B6C6]">
                {securityMsg && (
                  <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 px-3 py-2 text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{securityMsg}</span>
                  </div>
                )}
                {securityErr && (
                  <div className="rounded-xl bg-red-500/12 border border-red-500/35 px-3 py-2 text-red-300">
                    {securityErr}
                  </div>
                )}

                {/* Verification & Guardian Consent */}
                <div className="rounded-xl bg-[#0C0C10] border border-[#242430] p-3.5 space-y-2">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
                    Account Verification &amp; Minor Safety
                  </p>
                  <div className="flex items-center justify-between text-[12px]">
                    <span>Email ({student.email})</span>
                    {student.emailVerified ? (
                      <span className="text-emerald-400 font-medium">Verified</span>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRequestVerification("email")}
                        className="text-[#A59BFF] hover:underline cursor-pointer"
                      >
                        Get verify link
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span>Parental consent (Under 16)</span>
                    {student.parentalConsentStatus === "not_required" ? (
                      <span className="text-[#8E8E9E]">Age 16+ (Standard)</span>
                    ) : student.parentalConsentVerified ? (
                      <span className="text-emerald-400 font-medium">Verified</span>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRequestVerification("consent")}
                        className="text-[#A59BFF] hover:underline cursor-pointer"
                      >
                        Get parent link
                      </button>
                    )}
                  </div>

                  {generatedLink && (
                    <div className="mt-2 rounded-lg bg-[#161622] border border-[#5848FF]/40 p-2.5 space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#C8C3FF]">
                        {generatedLink.label}
                      </p>
                      <div className="flex items-center gap-2">
                        <a
                          href={generatedLink.url}
                          className="flex-1 text-[11px] text-[#9A92FF] underline truncate"
                        >
                          {generatedLink.url}
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(generatedLink.url);
                            setCopiedLink(true);
                            setTimeout(() => setCopiedLink(false), 1800);
                          }}
                          className="p-1.5 rounded-lg bg-[#232336] text-white cursor-pointer"
                          aria-label="Copy link"
                        >
                          {copiedLink ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Active Sessions */}
                <div className="rounded-xl bg-[#0C0C10] border border-[#242430] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <Laptop className="w-4 h-4 text-[#8F84FF]" />
                      Active Sessions ({sessions.length})
                    </p>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleRevokeOtherSessions}
                        className="text-[11px] text-[#FF8888] hover:underline cursor-pointer"
                      >
                        Sign out others
                      </button>
                    )}
                  </div>
                  {loadingSessions ? (
                    <p className="text-[11.5px] text-[#7A7A8C]">Loading active devices…</p>
                  ) : (
                    <div className="space-y-1.5 max-h-[110px] overflow-y-auto lanos-scroll">
                      {sessions.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between text-[11.5px] bg-[#14141D] rounded-lg px-2.5 py-1.5"
                        >
                          <span className="truncate max-w-[210px] text-[#D2D2E2]">
                            {s.userAgent}
                          </span>
                          <span className={s.isCurrent ? "text-emerald-400 shrink-0" : "text-[#7A7A8C] shrink-0"}>
                            {s.isCurrent ? "This device" : "Active"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Change Password */}
                {student.email !== "anjali@lanos.edu" && (
                  <form
                    onSubmit={handleChangePassword}
                    className="rounded-xl bg-[#0C0C10] border border-[#242430] p-3.5 space-y-2"
                  >
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#8F84FF]" />
                      Change Password
                    </p>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full h-9 rounded-lg bg-[#14141D] border border-[#282836] px-3 text-[12px] text-white"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (8+ chars, letter + number)"
                      className="w-full h-9 rounded-lg bg-[#14141D] border border-[#282836] px-3 text-[12px] text-white"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full h-9 rounded-full bg-[#242438] hover:bg-[#5848FF] text-white font-medium text-[12px] transition-colors cursor-pointer"
                    >
                      Update Password
                    </button>
                  </form>
                )}

                {/* GDPR Export */}
                <a
                  href="/api/profile/export"
                  download
                  className="w-full h-10 rounded-full bg-[#1C1C26] border border-[#2E2E3E] hover:border-[#5848FF] text-white font-medium text-[13px] flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4 text-[#A9A0FF]" />
                  Export my learning data (GDPR JSON)
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
