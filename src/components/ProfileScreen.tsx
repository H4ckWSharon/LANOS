"use client";

import React, { useState } from "react";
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
} from "lucide-react";
import type { KnowledgeGapRecord, StudentProfile } from "@/lib/types";
import type { PwaState } from "@/lib/pwa";

interface ProfileScreenProps {
  student: StudentProfile;
  knowledgeGaps: KnowledgeGapRecord[];
  pwa: PwaState;
  onProfileUpdated: (student: StudentProfile) => void;
  onStudyGap: (topic: string, gapId: string) => void;
  onLoggedOut: () => void;
}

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

  const [boardDraft, setBoardDraft] = useState(student.board);
  const [classDraft, setClassDraft] = useState(student.academicLevel);
  const [langDraft, setLangDraft] = useState(student.preferredLanguage);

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

  const shortClass = student.academicLevel.replace(/^Class\s+/i, "");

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
            <p className="text-[13.5px] text-[#7E7E8C] truncate mt-0.5">
              {student.academicLevel} · {student.board}
            </p>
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
              No unresolved knowledge gaps — keep challenging yourself in Think & Exam modes!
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
              setBoardDraft(student.board);
              setClassDraft(student.academicLevel);
              setModal("board");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <GraduationCap className="w-[18px] h-[18px] text-[#C6C6D4]" strokeWidth={1.8} />
              Board &amp; class
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-[#7E7E8C]">
              <span>
                {student.board} · {shortClass}
              </span>
              <ChevronRight className="w-4 h-4 text-[#6B6B79]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLangDraft(student.preferredLanguage);
              setModal("language");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#17171D] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[14px] text-white">
              <Globe className="w-[18px] h-[18px] text-[#C6C6D4]" strokeWidth={1.8} />
              Language
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-[#7E7E8C]">
              <span>{student.preferredLanguage}</span>
              <ChevronRight className="w-4 h-4 text-[#6B6B79]" />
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
              Help, safety &amp; privacy
            </span>
            <ChevronRight className="w-4 h-4 text-[#6B6B79]" />
          </button>
        </div>

        {/* Separate Coral-Red Log Out Card matching Figma 05 · Profile */}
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

        {/* Centered Footer matching Figma 05 · Profile */}
        <p className="mt-auto pt-7 text-center text-[11.5px] text-[#5E5E6C] tracking-wide">
          LANOS · v1.0
        </p>
      </div>

      {/* Interactive Dark Sheet Modal for Preferences & Privacy */}
      {modal && (
        <div className="absolute inset-0 bg-black/75 backdrop-blur-xs z-30 flex items-end p-3">
          <div className="w-full rounded-3xl bg-[#14141A] border border-[#2A2A36] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-white">
                {modal === "board"
                  ? "Board & Academic Level"
                  : modal === "language"
                  ? "Preferred Language"
                  : modal === "install"
                  ? "Install LANOS App"
                  : "Student Safety & Privacy"}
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
                <select
                  value={classDraft}
                  onChange={(e) => setClassDraft(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#0C0C10] border border-[#282834] px-3 text-[13.5px] text-white"
                >
                  {["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12", "Undergraduate"].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
                <select
                  value={boardDraft}
                  onChange={(e) => setBoardDraft(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#0C0C10] border border-[#282834] px-3 text-[13.5px] text-white"
                >
                  {["SCERT Kerala", "CBSE", "ICSE", "IB", "State Board", "General"].map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    updateProfile({ academicLevel: classDraft, board: boardDraft })
                  }
                  className="w-full h-11 rounded-full bg-[#5848FF] text-white font-semibold text-[14px] cursor-pointer"
                >
                  {saving ? "Saving…" : "Save preferences"}
                </button>
              </div>
            )}

            {modal === "language" && (
              <div className="space-y-2">
                {["English", "Malayalam", "Hindi", "Tamil", "Spanish"].map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    disabled={saving}
                    onClick={() => updateProfile({ preferredLanguage: lang })}
                    className={`w-full h-11 px-4 rounded-xl border text-left text-[14px] flex items-center justify-between cursor-pointer ${
                      langDraft === lang
                        ? "bg-[#5848FF]/18 border-[#5848FF] text-white"
                        : "bg-[#0C0C10] border-[#252530] text-[#D4D4E0]"
                    }`}
                  >
                    <span>{lang}</span>
                    {student.preferredLanguage === lang && (
                      <span className="text-[11px] text-[#B3ABFF]">Active</span>
                    )}
                  </button>
                ))}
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
                    Open your browser menu (or click the install icon in the address bar) and select <strong>Install LANOS</strong> or <strong>Add to Home Screen</strong> to use LANOS as a standalone app.
                  </p>
                )}
              </div>
            )}

            {modal === "safety" && (
              <div className="space-y-3 text-[12.5px] text-[#B6B6C6]">
                <div className="rounded-xl bg-[#0C0C10] border border-[#242430] p-3.5 space-y-1.5">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
                    Under-20 Privacy &amp; Child Safety
                  </p>
                  <p className="leading-relaxed">
                    Your learning history, exams, and knowledge gaps are strictly isolated to your account. Age-appropriate AI safety filters are enforced on every prompt.
                  </p>
                  <p className="text-[11.5px] text-[#9A9AA8]">
                    Parental consent status:{" "}
                    <span className="text-[#4ADE80]">
                      {student.parentalConsentVerified ? "Verified" : "Standard"}
                    </span>
                  </p>
                </div>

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
