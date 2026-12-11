"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, WifiOff, Download, RefreshCw, X, ShieldCheck } from "lucide-react";
import { TopNav, type ActiveTab } from "./TopNav";
import { AuthGate, type RegistrationVerificationInfo } from "./AuthGate";
import { ThinkScreen } from "./ThinkScreen";
import { HistoryScreen } from "./HistoryScreen";
import { ExamScreen } from "./ExamScreen";
import { StudyScreen } from "./StudyScreen";
import { ProfileScreen } from "./ProfileScreen";
import { clearSwUserCache, usePwa } from "@/lib/pwa";
import { isRtlLanguage } from "@/lib/languages";
import type {
  ExamSessionPublic,
  HistoryItem,
  KnowledgeGapRecord,
  StudentProfile,
  StudyGuidePublic,
  ThinkSessionPublic,
} from "@/lib/types";

export function LanosApp() {
  const pwa = usePwa();
  const [installDismissed, setInstallDismissed] = useState(false);
  const [booting, setBooting] = useState(true);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [verificationBanner, setVerificationBanner] =
    useState<RegistrationVerificationInfo | null>(null);
  const [knowledgeGaps, setKnowledgeGaps] = useState<KnowledgeGapRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("think");
  const [refreshKey, setRefreshKey] = useState(0);

  // Support PWA Home Screen Shortcuts (/app?tab=think|exam|study|history|profile)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param && ["history", "think", "exam", "study", "profile"].includes(param)) {
      setActiveTab(param as ActiveTab);
    }
  }, []);

  // Active working sessions per page
  const [activeThink, setActiveThink] = useState<ThinkSessionPublic | null>(null);
  const [activeExam, setActiveExam] = useState<ExamSessionPublic | null>(null);
  const [activeStudy, setActiveStudy] = useState<StudyGuidePublic | null>(null);

  // Cross-page navigation payloads (Think <-> Exam <-> Study)
  const [pendingExamTopic, setPendingExamTopic] = useState<string | null>(null);
  const [pendingStudyRequest, setPendingStudyRequest] = useState<{
    topic: string;
    sourceGapId?: string | null;
  } | null>(null);

  const fetchProfileState = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      setStudent(data.student ?? null);
      setKnowledgeGaps(Array.isArray(data.knowledgeGaps) ? data.knowledgeGaps : []);
    } catch {
      setStudent(null);
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    fetchProfileState();
  }, [fetchProfileState]);

  const handleActivityRecorded = useCallback(() => {
    setRefreshKey((k) => k + 1);
    fetchProfileState();
  }, [fetchProfileState]);

  const handleOpenStudyForTopic = useCallback((topic: string, sourceGapId?: string | null) => {
    setActiveStudy(null);
    setPendingStudyRequest({ topic, sourceGapId: sourceGapId ?? null });
    setActiveTab("study");
  }, []);

  const handleOpenExamForTopic = useCallback((topic: string) => {
    setActiveExam(null);
    setPendingExamTopic(topic);
    setActiveTab("exam");
  }, []);

  const handleSelectHistoryItem = useCallback(async (item: HistoryItem) => {
    try {
      if (item.mode === "think") {
        const res = await fetch(`/api/think/${item.id}`);
        const data = await res.json();
        if (res.ok && data.session) {
          setActiveThink(data.session);
          setActiveTab("think");
        }
      } else if (item.mode === "exam") {
        const res = await fetch(`/api/exam/${item.id}`);
        const data = await res.json();
        if (res.ok && data.exam) {
          setActiveExam(data.exam);
          setActiveTab("exam");
        }
      } else if (item.mode === "study") {
        const res = await fetch(`/api/study/${item.id}`);
        const data = await res.json();
        if (res.ok && data.guide) {
          setActiveStudy(data.guide);
          setActiveTab("study");
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  const handleLoggedOut = () => {
    clearSwUserCache();
    setStudent(null);
    setVerificationBanner(null);
    setKnowledgeGaps([]);
    setActiveThink(null);
    setActiveExam(null);
    setActiveStudy(null);
    setActiveTab("think");
  };

  const sampleTextForRtl =
    activeTab === "think"
      ? activeThink?.question
      : activeTab === "exam"
      ? activeExam?.exam_title
      : activeTab === "study"
      ? activeStudy?.title
      : undefined;
  const isRtl = isRtlLanguage(student?.preferredLanguage, sampleTextForRtl);

  return (
    <main className="lanos-outer-stage min-h-[100dvh] w-full bg-[#050507] flex items-center justify-center md:py-5 md:px-4">
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className="lanos-app-frame lanos-safe-shell w-full md:w-[412px] h-[100dvh] md:h-[min(92dvh,860px)] bg-black text-white flex flex-col overflow-hidden md:rounded-[34px] md:border md:border-[#22222B] md:shadow-[0_28px_90px_rgba(0,0,0,0.9)] relative"
      >
        {/* Live PWA Offline / Update / Install Status Strip */}
        {pwa.isOffline && (
          <div className="px-4 py-1.5 bg-[#F59E0B]/15 border-b border-[#F59E0B]/35 text-[11.5px] text-[#FDE68A] flex items-center justify-center gap-1.5 shrink-0">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline mode — cached notes remain viewable</span>
          </div>
        )}

        {pwa.updateReady && (
          <div className="px-4 py-1.5 bg-[#5848FF]/20 border-b border-[#5848FF]/40 text-[11.5px] text-[#D8D3FF] flex items-center justify-between shrink-0">
            <span>New LANOS update ready</span>
            <button
              type="button"
              onClick={pwa.applyUpdate}
              className="inline-flex items-center gap-1 font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh
            </button>
          </div>
        )}

        {verificationBanner && student && (
          <div
            dir="ltr"
            className="px-3.5 py-2 bg-[#5848FF]/18 border-b border-[#5848FF]/40 text-[11.5px] text-[#E3E0FF] flex items-start justify-between gap-2 shrink-0"
          >
            <div className="space-y-1 min-w-0">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#A59BFF] shrink-0" />
                Complete account verification
              </p>
              <div className="flex flex-wrap gap-2">
                {verificationBanner.emailVerifyUrl && (
                  <a
                    href={verificationBanner.emailVerifyUrl}
                    className="underline text-[#B8B0FF] hover:text-white"
                  >
                    Verify Email
                  </a>
                )}
                {verificationBanner.parentalConsentUrl && (
                  <a
                    href={verificationBanner.parentalConsentUrl}
                    className="underline text-emerald-300 hover:text-white"
                  >
                    Open Parent Consent Link
                  </a>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVerificationBanner(null)}
              className="text-[#9E9EB2] hover:text-white cursor-pointer"
              aria-label="Dismiss verification notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!pwa.isStandalone && pwa.canPromptInstall && !installDismissed && student && (
          <div className="px-4 py-1.5 bg-[#12121A] border-b border-[#262634] text-[11.5px] text-[#D4D4E4] flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">Install LANOS for full-screen mobile access</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => pwa.installApp()}
                className="px-2.5 py-0.5 rounded-full bg-[#5848FF] text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Install
              </button>
              <button
                type="button"
                onClick={() => setInstallDismissed(true)}
                aria-label="Dismiss install banner"
                className="text-[#7E7E8C] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {booting ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-black">
            <Loader2 className="w-7 h-7 animate-spin text-[#5848FF]" />
            <span className="text-[12.5px] text-[#7E7E8C] tracking-wide">
              Initializing LANOS…
            </span>
          </div>
        ) : !student ? (
          <AuthGate
            onAuthenticated={(authedStudent, verification) => {
              setStudent(authedStudent);
              if (
                verification &&
                (verification.emailVerifyUrl || verification.parentalConsentUrl)
              ) {
                setVerificationBanner(verification);
              }
              setActiveTab("think");
              fetchProfileState();
            }}
          />
        ) : (
          <>
            <TopNav
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              gapCount={knowledgeGaps.length}
            />

            {activeTab === "think" && (
              <ThinkScreen
                activeSession={activeThink}
                onSessionChange={setActiveThink}
                onOpenStudyForTopic={(topic) => handleOpenStudyForTopic(topic)}
                onOpenExamForTopic={handleOpenExamForTopic}
                onActivityRecorded={handleActivityRecorded}
              />
            )}

            {activeTab === "history" && (
              <HistoryScreen
                refreshKey={refreshKey}
                onSelectHistoryItem={handleSelectHistoryItem}
                onNewThink={() => {
                  setActiveThink(null);
                  setActiveTab("think");
                }}
              />
            )}

            {activeTab === "exam" && (
              <ExamScreen
                activeExam={activeExam}
                onExamChange={setActiveExam}
                pendingTopic={pendingExamTopic}
                onConsumePendingTopic={() => setPendingExamTopic(null)}
                onStudyConceptGap={(concept, gapId) =>
                  handleOpenStudyForTopic(concept, gapId)
                }
                onActivityRecorded={handleActivityRecorded}
              />
            )}

            {activeTab === "study" && (
              <StudyScreen
                activeGuide={activeStudy}
                onGuideChange={setActiveStudy}
                pendingTopic={pendingStudyRequest}
                onConsumePendingTopic={() => setPendingStudyRequest(null)}
                refreshKey={refreshKey}
                onActivityRecorded={handleActivityRecorded}
              />
            )}

            {activeTab === "profile" && (
              <ProfileScreen
                student={student}
                knowledgeGaps={knowledgeGaps}
                pwa={pwa}
                onProfileUpdated={(updated) => setStudent(updated)}
                onStudyGap={(topic, gapId) => handleOpenStudyForTopic(topic, gapId)}
                onLoggedOut={handleLoggedOut}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
