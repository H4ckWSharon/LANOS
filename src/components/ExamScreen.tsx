"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  BookOpen,
  Grid,
  Loader2,
  ChevronDown,
  ChevronUp,
  Send,
  Sparkles,
} from "lucide-react";
import { ChatBar } from "./ChatBar";
import type { ExamSessionPublic, OptionId } from "@/lib/types";

interface ExamScreenProps {
  activeExam: ExamSessionPublic | null;
  onExamChange: (exam: ExamSessionPublic | null) => void;
  pendingTopic?: string | null;
  onConsumePendingTopic?: () => void;
  onStudyConceptGap: (concept: string, gapId?: string | null) => void;
  onActivityRecorded: () => void;
}

const OPTION_KEYS: OptionId[] = ["A", "B", "C", "D"];

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ExamScreen({
  activeExam,
  onExamChange,
  pendingTopic,
  onConsumePendingTopic,
  onStudyConceptGap,
  onActivityRecorded,
}: ExamScreenProps) {
  const [topicInput, setTopicInput] = useState("");
  const [questionCount, setQuestionCount] = useState<10 | 15 | 20>(10);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionId>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(900);
  const [showNavGrid, setShowNavGrid] = useState(false);
  const [showQuestionReview, setShowQuestionReview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load latest active exam on first mount if none selected
  useEffect(() => {
    if (activeExam || pendingTopic) return;
    setLoadingInitial(true);
    fetch("/api/exam")
      .then((res) => res.json())
      .then((data) => {
        if (data.activeExam) {
          onExamChange(data.activeExam);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingInitial(false));
  }, []);

  // Sync local state when activeExam changes
  useEffect(() => {
    if (!activeExam) return;
    setAnswers(activeExam.answers || {});
    setCurrentIdx(0);
    setShowNavGrid(false);
    setShowQuestionReview(false);
    setError(null);

    if (activeExam.status === "in_progress") {
      const elapsed = Math.floor(
        (Date.now() - new Date(activeExam.started_at).getTime()) / 1000
      );
      const left = Math.max(60, activeExam.duration_seconds - Math.max(0, elapsed));
      setRemainingSeconds(Math.min(activeExam.duration_seconds, left));
    }
  }, [activeExam?.id]);

  // Trigger generation automatically if deep-linked from Think Page
  useEffect(() => {
    if (pendingTopic) {
      const topicToRun = pendingTopic;
      onConsumePendingTopic?.();
      handleGenerateExam(topicToRun);
    }
  }, [pendingTopic]);

  // Countdown timer for active exam
  useEffect(() => {
    if (!activeExam || activeExam.status !== "in_progress") return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeExam?.id, activeExam?.status]);

  const handleGenerateExam = async (rawTopic: string) => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rawTopic, questionCount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate exam.");
      setTopicInput("");
      onExamChange(data.exam);
      onActivityRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate exam.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectOption = (questionId: string, option: OptionId) => {
    if (!activeExam || activeExam.status !== "in_progress") return;
    const next = { ...answers, [questionId]: option };
    setAnswers(next);

    // Fire-and-forget draft persistence
    fetch(`/api/exam/${activeExam.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers: next }),
    }).catch(() => {});
  };

  const handleSubmitExam = async () => {
    if (!activeExam || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/exam/${activeExam.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit examination.");
      onExamChange(data.exam);
      onActivityRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exam submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const currentQuestion = activeExam?.questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const progressPercent = activeExam
    ? Math.round(((currentIdx + 1) / Math.max(1, activeExam.total_questions)) * 100)
    : 0;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-black">
      <div className="flex-1 overflow-y-auto lanos-scroll px-4 sm:px-6 lg:px-8 pt-2 lg:pt-6 pb-5">
        <div className="w-full max-w-5xl mx-auto">
        {error && (
          <div className="mb-3 rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8C8C]">
            {error}
          </div>
        )}

        {generating || loadingInitial ? (
          <div className="h-full min-h-[420px] flex flex-col items-center justify-center gap-3 text-center px-4">
            <Loader2 className="w-8 h-8 animate-spin text-[#5848FF]" />
            <p className="text-[15px] font-semibold text-white">
              {generating
                ? `Generating your ${questionCount}-question examination…`
                : "Loading examination…"}
            </p>
            <p className="text-[12.5px] text-[#7E7E8C] max-w-[270px]">
              Agent 7 is crafting balanced, conceptual 4-option MCQs with protected answer keys.
            </p>
          </div>
        ) : !activeExam ? (
          /* Clean empty state when user has no exams yet */
          <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center px-3 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#5848FF]/18 border border-[#5848FF]/35 flex items-center justify-center text-[#9F95FF]">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="text-[18px] font-bold text-white">AI Examination Mode</h2>
            <p className="text-[13px] text-[#8A8A98] max-w-[290px] leading-relaxed">
              Choose 10, 15, or 20 questions below and enter any subject, chapter, or topic to generate a full timed exam.
            </p>
          </div>
        ) : activeExam.status === "in_progress" && currentQuestion ? (
          /* RESPONSIVE EXAM VIEW: Mobile Figma single-col | Desktop main + right Question Navigator sidebar */
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_270px] gap-4 lg:gap-6 items-start">
          <div className="space-y-3.5 min-w-0">
            {/* Meta Pill + Countdown Timer Row */}
            <div className="flex items-center justify-between gap-2">
              <span className="px-3.5 py-1 rounded-full bg-[#5848FF]/20 border border-[#5848FF]/30 text-[12px] font-medium text-[#A89EFF] truncate max-w-[60%]">
                {activeExam.academic_label}
              </span>
              <div className="flex items-center gap-1.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => setShowNavGrid((s) => !s)}
                  title="Jump to question"
                  className="h-7 px-2.5 rounded-full bg-[#131318] border border-[#262630] hover:border-[#4D42C7] text-[11.5px] text-[#C8C8D6] flex items-center gap-1 cursor-pointer"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>
                    {answeredCount}/{activeExam.total_questions}
                  </span>
                </button>
                <span
                  className={`h-7 px-2.5 rounded-full border text-[12px] font-medium inline-flex items-center gap-1.5 tabular-nums ${
                    remainingSeconds === 0
                      ? "bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24]"
                      : "bg-[#131318] border-[#262630] text-[#D6D6E4]"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {remainingSeconds === 0 ? "Time up" : formatTimer(remainingSeconds)}
                </span>
              </div>
            </div>

            {remainingSeconds === 0 && (
              <div className="rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/40 px-3 py-2 flex items-center justify-between gap-2 text-[12px] text-[#FDE68A]">
                <span>Exam time completed — submit for your performance analysis.</span>
                <button
                  type="button"
                  onClick={handleSubmitExam}
                  disabled={submitting}
                  className="px-2.5 py-1 rounded-full bg-[#5848FF] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  Submit
                </button>
              </div>
            )}

            {/* Question Navigation Grid Drawer (expandable) */}
            {showNavGrid && (
              <div className="rounded-2xl bg-[#111116] border border-[#262630] p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#8A8A98]">
                  <span>Jump to question</span>
                  <button
                    type="button"
                    onClick={handleSubmitExam}
                    disabled={submitting}
                    className="text-[#9E94FF] hover:text-white font-semibold cursor-pointer"
                  >
                    Submit now →
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {activeExam.questions.map((q, idx) => {
                    const isAnswered = Boolean(answers[q.question_id]);
                    const isCurrent = idx === currentIdx;
                    return (
                      <button
                        key={q.question_id}
                        type="button"
                        onClick={() => {
                          setCurrentIdx(idx);
                          setShowNavGrid(false);
                        }}
                        className={`h-8 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                          isCurrent
                            ? "bg-[#5848FF] text-white"
                            : isAnswered
                            ? "bg-[#5848FF]/20 border border-[#5848FF]/45 text-[#C5BFFF]"
                            : "bg-[#1A1A22] border border-[#282834] text-[#8E8E9E]"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Progress Label & Thin Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-[#8E8E9E]">
                <span>
                  Question {currentIdx + 1} of {activeExam.total_questions}
                </span>
                <span className="text-[11px] truncate max-w-[180px] text-[#6E6E7C]">
                  {activeExam.topic}
                </span>
              </div>
              <div className="w-full h-[3.5px] rounded-full bg-[#1C1C23] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#5848FF] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Question Card — EXACT Figma 03 · Exam proportions */}
            <div className="rounded-2xl bg-[#121216] border border-[#24242D] px-4 py-3.5 space-y-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#7A7A89]">
                QUESTION {currentIdx + 1} · 1 MARK
              </p>
              <h2 className="text-[15.5px] font-medium leading-[1.4] text-white">
                {currentQuestion.question}
              </h2>
            </div>

            {/* 4 Option Cards (A–D) — 1 col mobile, 2x2 grid desktop/tablet */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3">
              {OPTION_KEYS.map((letter) => {
                const isSelected = answers[currentQuestion.question_id] === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleSelectOption(currentQuestion.question_id, letter)}
                    className={`w-full text-left rounded-2xl px-3.5 py-2.5 border transition-all flex items-center gap-3 cursor-pointer ${
                      isSelected
                        ? "bg-[#5848FF]/16 border-[#5848FF]"
                        : "bg-[#121216] border-[#24242D] hover:border-[#3A3A48]"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full text-[12.5px] font-semibold flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? "bg-[#5848FF] text-white"
                          : "bg-[#18181F] border border-[#2B2B36] text-[#8F8F9E]"
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="text-[14px] leading-[1.32] text-white">
                      {currentQuestion.options[letter]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pagination Row matching Figma ("Previous" 1/3 + "Next question" / "Submit exam" 2/3) */}
            <div className="flex items-center gap-2.5 pt-0.5">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="w-[34%] h-10 rounded-full bg-[#0D0D11] border border-[#282832] hover:border-[#424252] disabled:opacity-40 text-[13.5px] font-medium text-white transition-colors cursor-pointer"
              >
                Previous
              </button>

              {currentIdx < activeExam.total_questions - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(activeExam.total_questions - 1, i + 1))
                  }
                  className="flex-1 h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-[14px] font-semibold text-white transition-all cursor-pointer lanos-purple-glow"
                >
                  Next question
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitExam}
                  className="flex-1 h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] disabled:opacity-60 text-[14px] font-semibold text-white flex items-center justify-center gap-2 transition-all cursor-pointer lanos-purple-glow"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Evaluating…
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Submit exam
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Always-visible Desktop Right Question Navigator Card (>= lg) */}
          <aside className="hidden lg:flex flex-col rounded-2xl bg-[#111116] border border-[#24242E] p-4 space-y-4 sticky top-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#808092]">
                Exam Timer
              </span>
              <span
                className={`px-2.5 py-1 rounded-full border text-[12.5px] font-semibold inline-flex items-center gap-1.5 tabular-nums ${
                  remainingSeconds === 0
                    ? "bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24]"
                    : "bg-[#161620] border-[#292938] text-white"
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#9F95FF]" />
                {remainingSeconds === 0 ? "Time up" : formatTimer(remainingSeconds)}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[12px] text-[#9A9AAE]">
                <span>Questions</span>
                <span className="font-semibold text-white">
                  {answeredCount}/{activeExam.total_questions} answered
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {activeExam.questions.map((q, idx) => {
                  const isAnswered = Boolean(answers[q.question_id]);
                  const isCurrent = idx === currentIdx;
                  return (
                    <button
                      key={q.question_id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-8 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                        isCurrent
                          ? "bg-[#5848FF] text-white"
                          : isAnswered
                          ? "bg-[#5848FF]/20 border border-[#5848FF]/45 text-[#C5BFFF]"
                          : "bg-[#191922] border border-[#282834] text-[#8E8E9E] hover:text-white"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitExam}
              className="w-full h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] disabled:opacity-60 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer lanos-purple-glow"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Evaluating…
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Submit exam
                </>
              )}
            </button>
          </aside>
          </div>
        ) : (
          /* POST-SUBMISSION INTELLIGENT PERFORMANCE ANALYSIS VIEW */
          activeExam.evaluation && (
            <div className="space-y-4 pb-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-[#5848FF]/20 text-[12px] font-medium text-[#A89EFF] truncate max-w-[62%]">
                  {activeExam.academic_label}
                </span>
                <button
                  type="button"
                  onClick={() => onExamChange(null)}
                  className="px-3 py-1 rounded-full bg-[#14141B] border border-[#2B2B38] hover:border-[#5848FF] text-[11.5px] font-medium text-[#D6D6E4] hover:text-white cursor-pointer shrink-0"
                >
                  New exam
                </button>
              </div>

              {/* Score Hero + Personalised Plan (2-column on desktop) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Score Hero Card */}
              <div className="rounded-2xl bg-[#121216] border border-[#262630] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.11em] text-[#7E7E8C]">
                      {activeExam.exam_title}
                    </p>
                    <p className="text-[32px] font-bold text-white leading-tight mt-0.5">
                      {activeExam.evaluation.percentage}%
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[14px] font-semibold text-[#A89EFF]">
                      {activeExam.evaluation.total_score} / {activeExam.evaluation.total_questions}
                    </p>
                    <p className="text-[11.5px] text-[#7E7E8C]">Total Score</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="rounded-xl bg-[#16A34A]/12 border border-[#22C55E]/30 px-2.5 py-2 text-center">
                    <p className="text-[16px] font-bold text-[#4ADE80]">
                      {activeExam.evaluation.correct_answers}
                    </p>
                    <p className="text-[10.5px] text-[#9BC9AE]">Correct</p>
                  </div>
                  <div className="rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/35 px-2.5 py-2 text-center">
                    <p className="text-[16px] font-bold text-[#F87171]">
                      {activeExam.evaluation.incorrect_answers}
                    </p>
                    <p className="text-[10.5px] text-[#D8A1A1]">Incorrect</p>
                  </div>
                  <div className="rounded-xl bg-[#1A1A22] border border-[#2A2A35] px-2.5 py-2 text-center">
                    <p className="text-[16px] font-bold text-[#C8C8D8]">
                      {activeExam.evaluation.unanswered_questions}
                    </p>
                    <p className="text-[10.5px] text-[#8E8E9E]">Unanswered</p>
                  </div>
                </div>
              </div>

              {/* Personalised Improvement Plan (Agent 8) */}
              <div className="rounded-2xl bg-[#5848FF]/12 border border-[#5848FF]/40 p-4 sm:p-5 space-y-2 flex flex-col justify-center">
                <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[#B3ABFF]">
                  Personalised Improvement Plan
                </p>
                <p className="text-[13.5px] leading-relaxed text-[#EFEFF8]">
                  {activeExam.evaluation.personalised_improvement_plan}
                </p>
                <p className="text-[12px] text-[#B5B5C7] pt-1">
                  <strong className="text-white">Cognitive diagnosis:</strong>{" "}
                  {activeExam.evaluation.mistake_root_cause}
                </p>
              </div>
              </div>

              {/* Concept Breakdown & Knowledge Gaps (2-column on desktop) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">

              {/* Topic-wise Concept Performance */}
              {activeExam.evaluation.topic_wise_performance.length > 0 && (
                <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[#7E7E8C]">
                    Concept Breakdown
                  </p>
                  <div className="space-y-2.5">
                    {activeExam.evaluation.topic_wise_performance.map((tp) => (
                      <div key={tp.concept} className="space-y-1">
                        <div className="flex items-center justify-between text-[12.5px]">
                          <span className="text-[#E6E6F2] truncate pr-2">{tp.concept}</span>
                          <span
                            className={`text-[11.5px] font-semibold shrink-0 ${
                              tp.status === "strong"
                                ? "text-[#4ADE80]"
                                : tp.status === "developing"
                                ? "text-[#FBBF24]"
                                : "text-[#F87171]"
                            }`}
                          >
                            {tp.correct}/{tp.total} ({tp.percentage}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#1C1C24] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              tp.status === "strong"
                                ? "bg-[#22C55E]"
                                : tp.status === "developing"
                                ? "bg-[#F59E0B]"
                                : "bg-[#EF4444]"
                            }`}
                            style={{ width: `${tp.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Knowledge Gaps -> Direct Launch into Study Page */}
              {activeExam.evaluation.knowledge_gaps.length > 0 && (
                <div className="rounded-2xl bg-[#121216] border border-[#262632] p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-[#FBBF24]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Detected Knowledge Gaps · Study Next</span>
                  </div>
                  <div className="space-y-2.5">
                    {activeExam.evaluation.knowledge_gaps.map((gap) => (
                      <div
                        key={gap.concept}
                        className="rounded-xl bg-[#0D0D11] border border-[#24242E] p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13.5px] font-semibold text-white">{gap.concept}</p>
                          <span className="px-2 py-0.5 rounded-full bg-[#5848FF]/18 text-[10px] uppercase text-[#B3ABFF] shrink-0">
                            {gap.gap_type.replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#9A9AA8] leading-relaxed">
                          {gap.recommended_study_focus}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            onStudyConceptGap(`${gap.topic}: ${gap.concept}`)
                          }
                          className="w-full h-9 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Study this concept now →
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>

              {/* Expandable Question-by-Question Review */}
              {activeExam.evaluation.question_reviews.length > 0 && (
                <div className="rounded-2xl bg-[#121216] border border-[#24242D] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowQuestionReview((s) => !s)}
                    className="w-full px-4 py-3.5 flex items-center justify-between text-[13px] font-semibold text-white cursor-pointer"
                  >
                    <span>
                      Review all {activeExam.evaluation.question_reviews.length} questions
                    </span>
                    {showQuestionReview ? (
                      <ChevronUp className="w-4 h-4 text-[#8E8E9E]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#8E8E9E]" />
                    )}
                  </button>

                  {showQuestionReview && (
                    <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-[#22222B] pt-3">
                      {activeExam.evaluation.question_reviews.map((rev) => (
                        <div
                          key={rev.question_id}
                          className="rounded-xl bg-[#0C0C10] border border-[#23232D] p-3 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#8E8E9E]">
                              {rev.question_id} · {rev.concept}
                            </span>
                            {rev.is_correct ? (
                              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
                            )}
                          </div>
                          <p className="text-[13px] text-white leading-snug">{rev.question}</p>
                          <p className="text-[12px] text-[#9A9AA8]">
                            Your answer:{" "}
                            <span className={rev.is_correct ? "text-[#4ADE80]" : "text-[#F87171]"}>
                              {rev.selected_answer
                                ? `${rev.selected_answer} (${rev.options[rev.selected_answer]})`
                                : "Unanswered"}
                            </span>
                          </p>
                          {!rev.is_correct && (
                            <p className="text-[12px] text-[#4ADE80]">
                              Correct: {rev.correct_answer} ({rev.options[rev.correct_answer]})
                            </p>
                          )}
                          <p className="text-[11.5px] text-[#A9A9B8] pt-1 border-t border-white/5">
                            {rev.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        )}
        </div>
      </div>

      {/* Bottom Exam ChatBar with 10 / 15 / 20 Question Selector & Figma Caption */}
      <ChatBar
        variant="exam"
        value={topicInput}
        onChange={setTopicInput}
        onSubmit={handleGenerateExam}
        onPlusClick={() => onExamChange(null)}
        placeholder="Enter exam topic..."
        loading={generating}
        caption="Exam mode · everything you type becomes a test"
        topSlot={
          <div className="flex items-center justify-center gap-1.5">
            {([10, 15, 20] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setQuestionCount(cnt)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                  questionCount === cnt
                    ? "bg-[#5848FF] text-white"
                    : "bg-[#121216] border border-[#25252E] text-[#8E8E9E] hover:text-white"
                }`}
              >
                {cnt} Questions
              </button>
            ))}
          </div>
        }
      />
    </div>
  );
}
