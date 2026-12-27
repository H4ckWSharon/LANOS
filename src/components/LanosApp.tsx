"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, WifiOff, Download, RefreshCw, X, CheckCircle2 } from "lucide-react";
import { DesktopSidebar, TopNav, type ActiveTab } from "./TopNav";
import { AuthGate, OnboardingCalibration } from "./AuthGate";
import { ThinkScreen } from "./ThinkScreen";
import { HistoryScreen } from "./HistoryScreen";
import { ExamScreen } from "./ExamScreen";
import { StudyScreen } from "./StudyScreen";
import { ProfileScreen } from "./ProfileScreen";
import { createClient } from "@/lib/supabase/client";
import { clearSwUserCache, usePwa } from "@/lib/pwa";
import { isRtlLanguage } from "@/lib/languages";
import type {
  ExamSessionPublic,
  HistoryItem,
  KnowledgeGapRecord,
  LearningMode,
  StudentProfile,
  StudyGuidePublic,
  ThinkSessionPublic,
} from "@/lib/types";

export function LanosApp() {
  const pwa = usePwa();
  const [installDismissed, setInstallDismissed] = useState(false);
  const [booting, setBooting] = useState(true);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifiedToast, setVerifiedToast] = useState(false);
  const [knowledgeGaps, setKnowledgeGaps] = useState<KnowledgeGapRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("think");
  const [refreshKey, setRefreshKey] = useState(0);

  // Active working sessions per page
  const [activeThink, setActiveThink] = useState<ThinkSessionPublic | null>(null);
  const [isTempThinkMode, setIsTempThinkMode] = useState(false);
  const [activeExam, setActiveExam] = useState<ExamSessionPublic | null>(null);
  const [activeStudy, setActiveStudy] = useState<StudyGuidePublic | null>(null);

  // Cross-page navigation payloads (Think <-> Exam <-> Study)
  const [pendingExamTopic, setPendingExamTopic] = useState<string | null>(null);
  const [pendingStudyRequest, setPendingStudyRequest] = useState<{
    topic: string;
    sourceGapId?: string | null;
  } | null>(null);

  // Read URL params (?tab=..., ?auth_error=..., ?verified=1) on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const tabParam = url.searchParams.get("tab");
    const errParam = url.searchParams.get("auth_error");
    const verifiedParam = url.searchParams.get("verified");

    if (tabParam && ["history", "think", "exam", "study", "profile"].includes(tabParam)) {
      setActiveTab(tabParam as ActiveTab);
    }
    if (errParam) {
      setAuthError(errParam);
      url.searchParams.delete("auth_error");
      window.history.replaceState({}, "", url.toString());
    }
    if (verifiedParam === "1") {
      setVerifiedToast(true);
      url.searchParams.delete("verified");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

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

    // Keep client synchronized with Supabase Auth events (OAuth, email confirm, signout)
    try {
      const supabase = createClient();
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
          fetchProfileState();
        } else if (event === "SIGNED_OUT") {
          setStudent(null);
          setKnowledgeGaps([]);
          setActiveThink(null);
          setActiveExam(null);
          setActiveStudy(null);
        }
      });
      return () => subscription.unsubscribe();
    } catch {
      return undefined;
    }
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
          setIsTempThinkMode(false);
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

  const handleHistoryItemDeleted = useCallback(
    (
      deleted:
        | { mode: LearningMode; id: string }
        | { clearAll: true; mode: "all" | LearningMode }
    ) => {
      if ("clearAll" in deleted) {
        if (deleted.mode === "all" || deleted.mode === "think") {
          setActiveThink((curr) => (curr && !curr.isTemporary ? null : curr));
        }
        if (deleted.mode === "all" || deleted.mode === "exam") {
          setActiveExam(null);
        }
        if (deleted.mode === "all" || deleted.mode === "study") {
          setActiveStudy(null);
        }
      } else {
        if (deleted.mode === "think") {
          setActiveThink((curr) => (curr?.id === deleted.id ? null : curr));
        } else if (deleted.mode === "exam") {
          setActiveExam((curr) => (curr?.id === deleted.id ? null : curr));
        } else if (deleted.mode === "study") {
          setActiveStudy((curr) => (curr?.id === deleted.id ? null : curr));
        }
      }
      setRefreshKey((k) => k + 1);
      fetchProfileState();
    },
    [fetchProfileState]
  );

  const handleLoggedOut = () => {
    clearSwUserCache();
    setStudent(null);
    setKnowledgeGaps([]);
    setActiveThink(null);
    setIsTempThinkMode(false);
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
    <main
      dir={isRtl ? "rtl" : "ltr"}
      className="lanos-safe-shell h-[100dvh] w-full bg-black text-white flex flex-col overflow-hidden relative"
    >
      {/* Live PWA Offline / Update / Install Status Strip (Full-Width Responsive) */}
      {pwa.isOffline && (
        <div className="px-4 py-1.5 bg-[#F59E0B]/15 border-b border-[#F59E0B]/35 text-[12px] text-[#FDE68A] flex items-center justify-center gap-1.5 shrink-0">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline mode — cached notes remain viewable</span>
        </div>
      )}

      {pwa.updateReady && (
        <div className="px-4 py-1.5 bg-[#5848FF]/20 border-b border-[#5848FF]/40 text-[12px] text-[#D8D3FF] flex items-center justify-center gap-4 shrink-0">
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

      {verifiedToast && student && (
        <div
          dir="ltr"
          className="px-4 py-2 bg-emerald-500/15 border-b border-emerald-500/35 text-[12px] text-emerald-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span className="inline-flex items-center gap-1.5 font-medium mx-auto">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Email verified — welcome to LANOS!
          </span>
          <button
            type="button"
            onClick={() => setVerifiedToast(false)}
            className="text-emerald-300 hover:text-white cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!pwa.isStandalone && pwa.canPromptInstall && !installDismissed && student && (
        <div className="px-4 py-1.5 bg-[#12121A] border-b border-[#262634] text-[12px] text-[#D4D4E4] flex items-center justify-center gap-3 shrink-0">
          <span className="truncate">Install LANOS for quick desktop &amp; mobile access</span>
          <div className="flex items-center gap-2 shrink-0">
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
          <span className="text-[13px] text-[#7E7E8C] tracking-wide">Initializing LANOS…</span>
        </div>
      ) : !student ? (
        <AuthGate
          initialError={authError}
          onAuthenticated={() => {
            setAuthError(null);
            setActiveTab("think");
            fetchProfileState();
          }}
        />
      ) : !student.onboardingCompleted ? (
        <OnboardingCalibration
          student={student}
          onCompleted={(updated) => {
            setStudent(updated);
            setActiveTab("think");
          }}
        />
      ) : (
        /* Responsive App Shell: Desktop Sidebar + Main Content | Mobile/Tablet TopNav + Content */
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-black">
          <DesktopSidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            gapCount={knowledgeGaps.length}
            student={student}
            isTempThinkMode={isTempThinkMode}
            onNewThink={() => {
              setIsTempThinkMode(false);
              setActiveThink(null);
              setActiveTab("think");
            }}
            onToggleTempThink={() => {
              const next = activeTab === "think" ? !isTempThinkMode : true;
              setIsTempThinkMode(next);
              if (activeThink && Boolean(activeThink.isTemporary) !== next) {
                setActiveThink(null);
              }
              setActiveTab("think");
            }}
          />

          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-black relative">
            <TopNav
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              gapCount={knowledgeGaps.length}
              student={student}
            />

            {activeTab === "think" && (
              <ThinkScreen
                activeSession={activeThink}
                onSessionChange={setActiveThink}
                isTemporaryMode={isTempThinkMode}
                onToggleTemporaryMode={setIsTempThinkMode}
                onOpenStudyForTopic={(topic) => handleOpenStudyForTopic(topic)}
                onOpenExamForTopic={handleOpenExamForTopic}
                onActivityRecorded={handleActivityRecorded}
              />
            )}

            {activeTab === "history" && (
              <HistoryScreen
                refreshKey={refreshKey}
                onSelectHistoryItem={handleSelectHistoryItem}
                onItemDeleted={handleHistoryItemDeleted}
                onNewThink={() => {
                  setIsTempThinkMode(false);
                  setActiveThink(null);
                  setActiveTab("think");
                }}
                onNewTempThink={() => {
                  setIsTempThinkMode(true);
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
                onGuideDeleted={() => {
                  setRefreshKey((k) => k + 1);
                  fetchProfileState();
                }}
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
          </div>
        </div>
      )}
    </main>
  );
}
