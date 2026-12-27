"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Sparkles,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Layers,
  BookMarked,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { ChatBar } from "./ChatBar";
import type { KnowledgeGapRecord, OptionId, StudyGuidePublic } from "@/lib/types";

interface StudyScreenProps {
  activeGuide: StudyGuidePublic | null;
  onGuideChange: (guide: StudyGuidePublic | null) => void;
  pendingTopic?: { topic: string; sourceGapId?: string | null } | null;
  onConsumePendingTopic?: () => void;
  refreshKey: number;
  onActivityRecorded: () => void;
  onGuideDeleted?: (id: string) => void;
}

const OPTION_KEYS: OptionId[] = ["A", "B", "C", "D"];

function relativeDateLabel(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const days = Math.floor(diffMs / 86400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function StudyScreen({
  activeGuide,
  onGuideChange,
  pendingTopic,
  onConsumePendingTopic,
  refreshKey,
  onActivityRecorded,
  onGuideDeleted,
}: StudyScreenProps) {
  const [guides, setGuides] = useState<StudyGuidePublic[]>([]);
  const [gaps, setGaps] = useState<KnowledgeGapRecord[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("All");
  const [topicInput, setTopicInput] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [adapting, setAdapting] = useState<"simplify" | "deepen" | null>(null);
  const [tutorNote, setTutorNote] = useState<string | null>(null);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [selfResponse, setSelfResponse] = useState("");
  const [evaluatingSelf, setEvaluatingSelf] = useState(false);
  const [checkingKc, setCheckingKc] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStudyList = () => {
    setLoadingList(true);
    fetch("/api/study")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.guides)) setGuides(data.guides);
        if (Array.isArray(data.knowledgeGaps)) setGaps(data.knowledgeGaps);
      })
      .catch(() => {})
      .finally(() => setLoadingList(false));
  };

  useEffect(() => {
    loadStudyList();
  }, [refreshKey]);

  // Handle cross-page deep-link from Exam Knowledge Gaps or Think Page
  useEffect(() => {
    if (pendingTopic) {
      const target = pendingTopic;
      onConsumePendingTopic?.();
      handleGenerateGuide(target.topic, target.sourceGapId);
    }
  }, [pendingTopic]);

  useEffect(() => {
    setTutorNote(null);
    setOpenHints({});
    setSelfResponse("");
    setError(null);
  }, [activeGuide?.id]);

  const subjectChips = useMemo(() => {
    const base = ["All", "Physics", "Chemistry", "Maths"];
    const dynamic = new Set(base);
    for (const g of guides) {
      if (g.subject) dynamic.add(g.subject);
    }
    return Array.from(dynamic);
  }, [guides]);

  const filteredGuides = useMemo(() => {
    if (selectedSubject === "All") return guides;
    return guides.filter((g) => g.subject.toLowerCase() === selectedSubject.toLowerCase());
  }, [guides, selectedSubject]);

  const handleGenerateGuide = async (rawTopic: string, sourceGapId?: string | null) => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rawTopic, sourceGapId: sourceGapId ?? null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create study guide.");
      setTopicInput("");
      setGuides((prev) => [data.guide, ...prev.filter((g) => g.id !== data.guide.id)]);
      onGuideChange(data.guide);
      onActivityRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate study material.");
    } finally {
      setGenerating(false);
    }
  };

  const handleAdapt = async (direction: "simplify" | "deepen") => {
    if (!activeGuide || adapting) return;
    setAdapting(direction);
    setError(null);
    try {
      const res = await fetch(`/api/study/${activeGuide.id}/adapt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to adapt study guide.");
      onGuideChange(data.guide);
      setTutorNote(data.tutorNote || null);
      setGuides((prev) => prev.map((g) => (g.id === data.guide.id ? data.guide : g)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adaptation failed.");
    } finally {
      setAdapting(null);
    }
  };

  const handleSelfAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGuide || selfResponse.trim().length < 10 || evaluatingSelf) return;
    setEvaluatingSelf(true);
    setError(null);
    try {
      const res = await fetch(`/api/study/${activeGuide.id}/assess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "self_assessment", response: selfResponse.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not evaluate explanation.");
      onGuideChange(data.guide);
      setSelfResponse("");
      onActivityRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setEvaluatingSelf(false);
    }
  };

  const handleKnowledgeCheck = async (option: OptionId) => {
    if (!activeGuide || checkingKc) return;
    setCheckingKc(true);
    setError(null);
    try {
      const res = await fetch(`/api/study/${activeGuide.id}/assess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "knowledge_check", selectedOption: option }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Knowledge check failed.");
      onGuideChange(data.guide);
      setGuides((prev) => prev.map((g) => (g.id === data.guide.id ? data.guide : g)));
      onActivityRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Knowledge check failed.");
    } finally {
      setCheckingKc(false);
    }
  };

  const handleDeleteGuide = async (guideId: string) => {
    setDeletingId(guideId);
    setError(null);
    try {
      const res = await fetch(`/api/study/${guideId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete study guide.");
      setGuides((prev) => prev.filter((g) => g.id !== guideId));
      setConfirmDeleteId(null);
      if (activeGuide?.id === guideId) {
        onGuideChange(null);
      }
      onGuideDeleted?.(guideId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-black">
      <div className="flex-1 overflow-y-auto lanos-scroll px-4 sm:px-6 lg:px-8 pt-2 lg:pt-6 pb-5">
        <div className="w-full max-w-5xl mx-auto">
        {error && (
          <div className="mb-3 rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8C8C]">
            {error}
          </div>
        )}

        {generating ? (
          <div className="h-full min-h-[420px] flex flex-col items-center justify-center gap-3 text-center px-4">
            <Loader2 className="w-8 h-8 animate-spin text-[#5848FF]" />
            <p className="text-[15px] font-semibold text-white">
              Building your 10-step guided study pathway…
            </p>
            <p className="text-[12.5px] text-[#7E7E8C] max-w-[280px]">
              Agent 6 is organizing key terms, logical steps, examples, guiding questions, and practice activities so you discover the answer yourself.
            </p>
          </div>
        ) : !activeGuide ? (
          /* EXACT FIGMA 04 · NOTES LIST VIEW */
          <div className="space-y-4">
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-white">Notes</h1>
              <p className="text-[13px] text-[#7E7E8C] mt-0.5">
                Study guides LANOS builds to help you think
              </p>
            </div>

            {/* Horizontal Subject Filter Chips matching Figma */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 lanos-scroll">
              {subjectChips.map((chip) => {
                const active = selectedSubject === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSelectedSubject(chip)}
                    className={`px-4 py-1.5 rounded-full text-[13px] font-medium shrink-0 transition-colors cursor-pointer ${
                      active
                        ? "bg-[#5848FF] text-white"
                        : "bg-[#141418] border border-[#25252E] text-[#C8C8D6] hover:border-[#3E3E4E]"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>

            {/* Exam -> Study Direct Knowledge Gap Bridge */}
            {gaps.length > 0 && (
              <div className="rounded-2xl bg-[#5848FF]/10 border border-[#5848FF]/35 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B3ABFF]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>Recommended from your Exams</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {gaps.slice(0, 4).map((gap) => (
                    <button
                      key={gap.id}
                      type="button"
                      onClick={() =>
                        handleGenerateGuide(`${gap.topic}: ${gap.concept}`, gap.id)
                      }
                      className="w-full text-left rounded-xl bg-[#0D0D12] border border-[#282838] hover:border-[#5848FF] px-3 py-2.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-white truncate">
                          {gap.concept}
                        </span>
                        <span className="text-[11px] font-medium text-[#A69DFF] shrink-0">
                          Build guide →
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#8A8A98] truncate mt-0.5">
                        {gap.subject} · {gap.recommendedStudyFocus}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Vertical Stack of Study Note Cards matching Figma 04 · Notes */}
            {loadingList ? (
              <div className="flex items-center justify-center py-12 text-[#7E7E8C] gap-2 text-[13px]">
                <Loader2 className="w-4 h-4 animate-spin text-[#5848FF]" />
                Loading study guides…
              </div>
            ) : filteredGuides.length === 0 ? (
              <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-5 text-center space-y-1.5">
                <p className="text-[14px] font-medium text-white">No study guides in {selectedSubject}</p>
                <p className="text-[12.5px] text-[#7E7E8C]">
                  Enter any question or topic below to create a step-by-step study guide.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredGuides.map((guide) => {
                  const confirming = confirmDeleteId === guide.id;
                  const deleting = deletingId === guide.id;
                  return (
                    <div
                      key={guide.id}
                      className={`rounded-2xl bg-[#121216] border transition-colors p-4 space-y-2.5 ${
                        confirming
                          ? "border-[#DC4545]/55 bg-[#1B1215]"
                          : "border-[#24242D] hover:border-[#3E3E50]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#5848FF]/20 text-[11.5px] font-medium text-[#A9A0FF]">
                          {guide.subject}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11.5px] text-[#7A7A89]">
                            {relativeDateLabel(guide.updatedAt)}
                          </span>
                          {confirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => handleDeleteGuide(guide.id)}
                                className="px-2.5 py-0.5 rounded-full bg-[#DC4545] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {deleting ? "…" : "Delete"}
                              </button>
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="p-1 rounded-full bg-[#1E1E28] text-[#A2A2B2] hover:text-white cursor-pointer"
                                aria-label="Cancel delete"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(guide.id)}
                              aria-label={`Delete ${guide.title}`}
                              title="Delete note"
                              className="p-1 rounded-lg text-[#686878] hover:text-[#FF7878] hover:bg-[#DC4545]/12 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onGuideChange(guide)}
                        className="w-full text-left space-y-1.5 cursor-pointer"
                      >
                        <h2 className="text-[16.5px] font-bold text-white leading-snug">
                          {guide.title}
                        </h2>

                        <div className="flex items-center justify-between text-[12px] text-[#7E7E8C]">
                          <span>{guide.chapterLabel}</span>
                          {guide.knowledgeCheckPassed && (
                            <span className="inline-flex items-center gap-1 text-[#4ADE80] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verified
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* 10-STEP INTERACTIVE GUIDED STUDY PATHWAY (Centered spacious max-w-4xl) */
          <div className="w-full max-w-4xl mx-auto space-y-4 pb-3">
            {/* Sub-header & Adaptive Tutor Controls (Agent 5) */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onGuideChange(null)}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C8C8D6] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                All Notes
              </button>
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-[#5848FF]/20 text-[11px] font-medium text-[#A9A0FF]">
                  {activeGuide.subject}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#17171E] border border-[#282834] text-[11px] capitalize text-[#A6A6B6]">
                  {activeGuide.difficultyLevel}
                </span>
              </div>
            </div>

            <div>
              <h1 className="text-[22px] font-bold text-white leading-tight">
                {activeGuide.title}
              </h1>
              <p className="text-[12px] text-[#7E7E8C] mt-1">{activeGuide.chapterLabel}</p>
            </div>

            {/* Adaptive Learning Controls (Agent 5: Simplify / Go Deeper) */}
            <div className="rounded-2xl bg-[#111116] border border-[#24242E] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8A8A98] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#8E82FF]" />
                  Adaptive Tutor
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(adapting)}
                    onClick={() => handleAdapt("simplify")}
                    className="h-7 px-3 rounded-full bg-[#191922] border border-[#2C2C3B] hover:border-[#5848FF] text-[11.5px] font-medium text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {adapting === "simplify" ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      "Simplify"
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(adapting)}
                    onClick={() => handleAdapt("deepen")}
                    className="h-7 px-3 rounded-full bg-[#5848FF]/20 border border-[#5848FF]/45 hover:bg-[#5848FF]/30 text-[11.5px] font-medium text-[#C5BFFF] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {adapting === "deepen" ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      "Go deeper"
                    )}
                  </button>
                </div>
              </div>
              {tutorNote && (
                <p className="text-[12px] text-[#B8B0FF] bg-[#5848FF]/10 rounded-xl px-3 py-2">
                  {tutorNote}
                </p>
              )}
            </div>

            {/* 1. Introduction */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                01 · Introduction
              </p>
              <p className="text-[13.8px] leading-relaxed text-[#EBEBF5]">
                {activeGuide.sections.introduction}
              </p>
            </section>

            {/* 2. Basic Concepts */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                02 · Basic Concepts
              </p>
              <ul className="space-y-2">
                {activeGuide.sections.basic_concepts.map((concept, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-[13.5px] text-[#E4E4F0]">
                    <span className="w-5 h-5 rounded-full bg-[#5848FF]/20 text-[#B4ACFF] text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{concept}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* 3. Important Terms */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                03 · Important Terms
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeGuide.sections.important_terms.map((item) => (
                  <div
                    key={item.term}
                    className="rounded-xl bg-[#0C0C10] border border-[#22222B] px-3 py-2.5"
                  >
                    <p className="text-[13px] font-semibold text-white">{item.term}</p>
                    <p className="text-[12.5px] text-[#A2A2B2] mt-0.5 leading-relaxed">
                      {item.meaning}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Step-by-Step Explanation */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                04 · Step-by-Step Explanation
              </p>
              <div className="space-y-2.5">
                {activeGuide.sections.step_by_step_explanation.map((step) => (
                  <div
                    key={step.step_number}
                    className="rounded-xl bg-[#0D0D11] border border-[#23232D] p-3.5 space-y-1.5"
                  >
                    <p className="text-[13.5px] font-semibold text-white">
                      Step {step.step_number}: {step.title}
                    </p>
                    <p className="text-[13px] leading-relaxed text-[#DCDCE8]">
                      {step.explanation}
                    </p>
                    <p className="text-[12px] text-[#A89EFF] pt-1.5 border-t border-white/5">
                      Pause & think: {step.check_in_thought}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 5. Conceptual Understanding */}
            <section className="rounded-2xl bg-[#5848FF]/12 border border-[#5848FF]/35 p-4 space-y-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#BDB5FF]">
                05 · Conceptual Understanding
              </p>
              <p className="text-[13.5px] leading-relaxed text-[#F0F0FA]">
                {activeGuide.sections.conceptual_understanding}
              </p>
            </section>

            {/* 6. Guiding Questions */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                06 · Guiding Questions
              </p>
              <div className="space-y-2">
                {activeGuide.sections.guiding_questions.map((gq, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#0C0C10] border border-[#22222B] px-3 py-2.5 text-[13px] text-[#E6E6F2] leading-relaxed"
                  >
                    {idx + 1}. {gq}
                  </div>
                ))}
              </div>
            </section>

            {/* 7. Examples */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF] flex items-center gap-1.5">
                <BookMarked className="w-3.5 h-3.5" />
                07 · Examples
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeGuide.sections.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#0C0C10] border border-[#22222B] p-3 space-y-1"
                  >
                    <p className="text-[13px] font-semibold text-white">{ex.title}</p>
                    <p className="text-[12.5px] text-[#D2D2E0] leading-relaxed">{ex.scenario}</p>
                    <p className="text-[12px] text-[#9E94FF]">Why it works: {ex.connection}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 8. Practice Activities (collapsible hints!) */}
            <section className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                08 · Practice Activities
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeGuide.sections.practice_activities.map((act) => {
                  const revealed = Boolean(openHints[act.id]);
                  return (
                    <div
                      key={act.id}
                      className="rounded-xl bg-[#0C0C10] border border-[#22222B] p-3 space-y-2"
                    >
                      <p className="text-[13px] text-[#ECECF6] leading-relaxed">{act.prompt}</p>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenHints((prev) => ({ ...prev, [act.id]: !prev[act.id] }))
                        }
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#FBBF24] cursor-pointer"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        {revealed ? "Hide hint" : "Show conceptual hint"}
                        {revealed ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {revealed && (
                        <p className="text-[12px] text-[#FDE68A] bg-[#F59E0B]/10 rounded-lg px-2.5 py-2">
                          {act.hint}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 9. Self-Assessment — Construct your own answer! */}
            <section className="rounded-2xl bg-[#121216] border border-[#292938] p-4 space-y-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                09 · Self-Assessment (Construct Your Answer)
              </p>
              <p className="text-[13.5px] text-white leading-relaxed">
                {activeGuide.sections.self_assessment_prompt}
              </p>

              <form onSubmit={handleSelfAssessment} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={selfResponse}
                  onChange={(e) => setSelfResponse(e.target.value)}
                  placeholder="Write your explanation in your own words…"
                  className="w-full rounded-xl bg-[#0A0A0E] border border-[#272733] px-3 py-2.5 text-[13px] text-white placeholder-[#6D6D7B] focus:outline-none focus:border-[#5848FF] resize-none"
                />
                <button
                  type="submit"
                  disabled={evaluatingSelf || selfResponse.trim().length < 10}
                  className="w-full h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] disabled:opacity-45 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {evaluatingSelf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Evaluate my explanation
                    </>
                  )}
                </button>
              </form>

              {activeGuide.selfAssessments.length > 0 && (
                <div className="space-y-2 pt-1">
                  {activeGuide.selfAssessments.slice(0, 2).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-[#0C0C12] border border-[#28283A] p-3 space-y-1.5 text-[12.5px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] uppercase tracking-wider text-[#9A9AA8]">
                          LANOS Feedback
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold capitalize ${
                            entry.understandingLevel === "strong"
                              ? "bg-[#16A34A]/20 text-[#4ADE80]"
                              : entry.understandingLevel === "developing"
                              ? "bg-[#F59E0B]/20 text-[#FBBF24]"
                              : "bg-[#5848FF]/20 text-[#B8B0FF]"
                          }`}
                        >
                          {entry.understandingLevel} understanding
                        </span>
                      </div>
                      <p className="text-[#EBEBF5] leading-relaxed">{entry.feedback}</p>
                      {entry.missingLinks.length > 0 && (
                        <p className="text-[#FBBF24] text-[12px]">
                          Strengthen: {entry.missingLinks.join(" · ")}
                        </p>
                      )}
                      <p className="text-[#A9A0FF] text-[12px] pt-1 border-t border-white/5">
                        Next thought: {entry.nextGuidingQuestion}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 10. Knowledge Check */}
            <section className="rounded-2xl bg-[#121216] border border-[#262632] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#8B82FF]">
                  10 · Knowledge Check
                </p>
                {activeGuide.knowledgeCheckPassed && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#4ADE80]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Passed
                  </span>
                )}
              </div>
              <p className="text-[14px] font-medium text-white leading-snug">
                {activeGuide.sections.knowledge_check.question}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {OPTION_KEYS.map((letter) => {
                  const chosen = activeGuide.knowledgeCheckSelected === letter;
                  const passedChosen = chosen && activeGuide.knowledgeCheckPassed;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={checkingKc}
                      onClick={() => handleKnowledgeCheck(letter)}
                      className={`w-full text-left rounded-xl px-3.5 py-2.5 border text-[13px] flex items-center gap-3 transition-colors cursor-pointer ${
                        passedChosen
                          ? "bg-[#16A34A]/15 border-[#22C55E] text-white"
                          : chosen
                          ? "bg-[#5848FF]/18 border-[#5848FF] text-white"
                          : "bg-[#0C0C10] border-[#23232D] hover:border-[#3D3D4E] text-[#E4E4F0]"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-[11.5px] font-semibold flex items-center justify-center shrink-0 ${
                          passedChosen
                            ? "bg-[#22C55E] text-black"
                            : chosen
                            ? "bg-[#5848FF] text-white"
                            : "bg-[#191922] text-[#9A9AA8]"
                        }`}
                      >
                        {letter}
                      </span>
                      <span>{activeGuide.sections.knowledge_check.options[letter]}</span>
                    </button>
                  );
                })}
              </div>

              {activeGuide.knowledgeCheckFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed border ${
                    activeGuide.knowledgeCheckPassed
                      ? "bg-[#16A34A]/12 border-[#22C55E]/35 text-[#DCFCE7]"
                      : "bg-[#F59E0B]/10 border-[#F59E0B]/35 text-[#FEF3C7]"
                  }`}
                >
                  {activeGuide.knowledgeCheckFeedback}
                </div>
              )}
            </section>
          </div>
        )}
        </div>
      </div>

      {/* Shared Bottom ChatBar matching Figma 04 · Notes */}
      <ChatBar
        variant="study"
        value={topicInput}
        onChange={setTopicInput}
        onSubmit={(t) => handleGenerateGuide(t)}
        onPlusClick={() => onGuideChange(null)}
        placeholder="Enter a topic or question to study..."
        loading={generating}
      />
    </div>
  );
}
