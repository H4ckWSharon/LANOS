"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Lightbulb,
  Sparkles,
  RotateCcw,
  BookOpen,
  ClipboardCheck,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Compass,
  EyeOff,
  X,
} from "lucide-react";
import { LanosMascotSvg, LanosWordmark } from "./LanosLogo";
import { ChatBar } from "./ChatBar";
import type { OptionId, ThinkSessionPublic } from "@/lib/types";

interface ThinkScreenProps {
  activeSession: ThinkSessionPublic | null;
  onSessionChange: (session: ThinkSessionPublic | null) => void;
  isTemporaryMode: boolean;
  onToggleTemporaryMode: (next: boolean) => void;
  onOpenStudyForTopic: (topic: string) => void;
  onOpenExamForTopic: (topic: string) => void;
  onActivityRecorded: () => void;
}

const STARTER_PROMPTS = [
  "Why do objects fall towards the Earth?",
  "What is photosynthesis?",
  "Explain the causes of World War I",
  "How does the human heart work?",
  "Calculate the area of a triangle",
];

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#DDD8FF]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function ThinkScreen({
  activeSession,
  onSessionChange,
  isTemporaryMode,
  onToggleTemporaryMode,
  onOpenStudyForTopic,
  onOpenExamForTopic,
  onActivityRecorded,
}: ThinkScreenProps) {
  const [input, setInput] = useState("");
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [loadingAction, setLoadingAction] = useState(false);
  const [selectedOption, setSelectedOption] = useState<OptionId | null>(null);
  const [reasoningText, setReasoningText] = useState("");
  const [showStarters, setShowStarters] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const sessionIsTemp = activeSession ? Boolean(activeSession.isTemporary) : isTemporaryMode;

  useEffect(() => {
    if (activeSession) {
      setSelectedOption(activeSession.selectedOption ?? null);
      setError(null);
      setShowStarters(false);
    } else {
      setSelectedOption(null);
      setReasoningText("");
    }
  }, [activeSession?.id]);

  useEffect(() => {
    if (activeSession && activeSession.messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [activeSession?.messages.length]);

  const handleToggleTemp = (next: boolean) => {
    onToggleTemporaryMode(next);
    // Clear active session if switching between persistent & temporary modes
    if (activeSession && Boolean(activeSession.isTemporary) !== next) {
      onSessionChange(null);
    }
    setError(null);
  };

  const handleGenerateChallenge = async (rawText: string) => {
    setLoadingChallenge(true);
    setError(null);
    setShowStarters(false);
    try {
      const endpoint = isTemporaryMode ? "/api/think/temp" : "/api/think";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rawText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create thinking challenge.");
      setInput("");
      setReasoningText("");
      setSelectedOption(null);
      onSessionChange(data.session);
      if (!isTemporaryMode) {
        onActivityRecorded();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate thinking challenge.");
    } finally {
      setLoadingChallenge(false);
    }
  };

  const handleEvaluateSelection = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeSession || !selectedOption || loadingAction) return;

    setLoadingAction(true);
    setError(null);
    try {
      const isTemp = Boolean(activeSession.isTemporary && activeSession.ephemeralToken);
      const endpoint = isTemp
        ? "/api/think/temp/interact"
        : `/api/think/${activeSession.id}/interact`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isTemp
            ? {
                ephemeralToken: activeSession.ephemeralToken,
                action: "evaluate",
                selectedOption,
                reasoning: reasoningText.trim(),
              }
            : {
                action: "evaluate",
                selectedOption,
                reasoning: reasoningText.trim(),
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to evaluate reasoning.");
      onSessionChange(data.session);
      setReasoningText("");
      if (!isTemp) {
        onActivityRecorded();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setLoadingAction(false);
    }
  };

  const handleAction = async (action: "hint" | "guided_walkthrough") => {
    if (!activeSession || loadingAction) return;
    setLoadingAction(true);
    setError(null);
    try {
      const isTemp = Boolean(activeSession.isTemporary && activeSession.ephemeralToken);
      const endpoint = isTemp
        ? "/api/think/temp/interact"
        : `/api/think/${activeSession.id}/interact`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isTemp
            ? {
                ephemeralToken: activeSession.ephemeralToken,
                action,
              }
            : { action }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed.");
      onSessionChange(data.session);
      if (!isTemp) {
        onActivityRecorded();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setLoadingAction(false);
    }
  };

  const handlePlusClick = () => {
    if (activeSession) {
      onSessionChange(null);
      setShowStarters(true);
    } else {
      setShowStarters((prev) => !prev);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-black">
      {/* Subtle Top Utility Strip: Temporary Chat Toggle (responsive max-w-3xl container) */}
      <div className="px-4 sm:px-6 lg:px-8 pt-1 lg:pt-4 pb-1.5 shrink-0">
        <div className="w-full max-w-3xl mx-auto flex items-center justify-between gap-2">
          {sessionIsTemp ? (
            <div className="flex-1 rounded-full bg-[#5848FF]/14 border border-dashed border-[#7A6CFF]/60 px-3.5 py-1.5 flex items-center justify-between gap-2 text-[12px] text-[#CFC9FF]">
              <span className="inline-flex items-center gap-1.5 truncate">
                <EyeOff className="w-3.5 h-3.5 text-[#A499FF] shrink-0" />
                <span className="truncate">Temporary Chat · Not saved to History</span>
              </span>
              <button
                type="button"
                onClick={() => handleToggleTemp(false)}
                className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-white hover:text-[#D5CFFF] shrink-0 cursor-pointer"
                title="Exit temporary chat"
              >
                <X className="w-3.5 h-3.5" />
                Exit
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between lg:justify-end">
              <span className="hidden lg:inline-flex items-center gap-1.5 text-[12px] text-[#78788A] mr-auto">
                <Sparkles className="w-3.5 h-3.5 text-[#7E72FF]" />
                <span>Think Mode · Answer always hidden until you reason through it</span>
              </span>
              <button
                type="button"
                onClick={() => handleToggleTemp(true)}
                title="Start a private Temporary Chat (won't appear in History)"
                className="ml-auto lg:ml-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#101015] border border-dashed border-[#2C2C38] hover:border-[#6A5CFF] text-[11.5px] font-medium text-[#A4A4B6] hover:text-white transition-colors cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5 text-[#8E82FF]" />
                <span>Temporary chat</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto lanos-scroll px-4 sm:px-6 lg:px-8">
        {!activeSession ? (
          /* RESPONSIVE HERO: Clean Figma portrait hero on mobile, spacious centered web hero + 2-col starter cards on desktop */
          <div className="h-full min-h-[460px] w-full max-w-3xl mx-auto flex flex-col items-center justify-center relative py-6">
            {loadingChallenge ? (
              <div className="flex flex-col items-center gap-4">
                <LanosMascotSvg className="w-24 h-36 animate-pulse" />
                <div className="flex items-center gap-2 text-[13.5px] text-[#A29BFF]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {isTemporaryMode
                      ? "Crafting temporary 4-option thinking challenge…"
                      : "Crafting your 4-option thinking challenge…"}
                  </span>
                </div>
              </div>
            ) : (
              <>
                <LanosMascotSvg className="w-[116px] h-[168px] sm:w-[132px] sm:h-[188px] animate-lanos-breathe" />
                <div className="mt-6">
                  <LanosWordmark className="h-[19px] sm:h-[22px]" />
                </div>

                {isTemporaryMode && (
                  <p className="mt-4 text-[12.5px] text-[#9A96CC] text-center max-w-[380px] leading-relaxed">
                    Private thinking session — nothing here is stored in your History or learning
                    logs.
                  </p>
                )}

                {/* Always show clean starter grid on desktop (>= md) or when toggled via '+' on mobile */}
                <div
                  className={`mt-8 w-full max-w-2xl space-y-2.5 animate-fadeIn ${
                    showStarters ? "block" : "hidden md:block"
                  }`}
                >
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A7A89] text-center mb-2.5">
                    {isTemporaryMode
                      ? "Try a temporary thinking challenge"
                      : "Try a thinking challenge"}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleGenerateChallenge(prompt)}
                        className="w-full text-left px-4 py-3 rounded-2xl bg-[#111116] border border-[#24242D] hover:border-[#5848FF]/70 hover:bg-[#15151E] text-[13.5px] text-[#D8D8E4] hover:text-white transition-all cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="mt-5 w-full max-w-md rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8C8C] text-center">
                {error}
              </div>
            )}
          </div>
        ) : (
          /* ACTIVE THINKING CHALLENGE WORKSPACE (Responsive max-w-3xl) */
          <div className="w-full max-w-3xl mx-auto py-3 pb-6 space-y-4">
            {/* Top Meta Row */}
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#5848FF]/18 border border-[#5848FF]/30 text-[12px] font-medium text-[#A99FFF]">
                {activeSession.isTemporary && <EyeOff className="w-3 h-3" />}
                {activeSession.subject} · {activeSession.isTemporary ? "Temp Think" : "Think"}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-[#131318] border border-[#25252E] text-[11px] capitalize text-[#8D8D9B]">
                  {activeSession.difficulty}
                </span>
                <button
                  type="button"
                  onClick={() => onSessionChange(null)}
                  title="Start a new challenge"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#131318] border border-[#25252E] hover:border-[#424252] text-[11.5px] text-[#C6C6D4] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  New
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8C8C]">
                {error}
              </div>
            )}

            {/* Question Card — matches Figma Exam card aesthetic */}
            <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-4 space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-[0.11em] uppercase text-[#7C7C8B]">
                <span>
                  {activeSession.isTemporary
                    ? "TEMPORARY THINK · ANSWER HIDDEN"
                    : "THINK CHALLENGE · ANSWER HIDDEN"}
                </span>
                <span>
                  {activeSession.attemptsCount}{" "}
                  {activeSession.attemptsCount === 1 ? "attempt" : "attempts"}
                </span>
              </div>
              <h2 className="text-[16px] font-medium leading-[1.45] text-white">
                {activeSession.question}
              </h2>
              <p className="text-[12px] text-[#8E8E9E] leading-relaxed flex items-start gap-1.5 pt-1">
                <Compass className="w-3.5 h-3.5 text-[#7F72FF] shrink-0 mt-0.5" />
                <span>{activeSession.initialNudge}</span>
              </p>
            </div>

            {/* 4 Option Cards — 1 column on mobile, crisp 2x2 grid on tablet/desktop */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3">
              {activeSession.options.map((opt) => {
                const isSelected = selectedOption === opt.id;
                const isRevealedCorrect =
                  (activeSession.solved || activeSession.revealAnswer) &&
                  activeSession.revealedCorrectOption === opt.id;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={loadingAction || activeSession.solved || activeSession.revealAnswer}
                    onClick={() => setSelectedOption(opt.id)}
                    className={`w-full text-left rounded-2xl px-3.5 py-3.5 border transition-all flex items-center gap-3 cursor-pointer disabled:cursor-default ${
                      isRevealedCorrect
                        ? "bg-[#16A34A]/15 border-[#22C55E]"
                        : isSelected
                        ? "bg-[#5848FF]/15 border-[#5848FF]"
                        : "bg-[#121216] border-[#24242D] hover:border-[#3A3A48]"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full text-[12.5px] font-semibold flex items-center justify-center shrink-0 transition-colors ${
                        isRevealedCorrect
                          ? "bg-[#22C55E] text-black"
                          : isSelected
                          ? "bg-[#5848FF] text-white"
                          : "bg-[#1B1B22] border border-[#2D2D38] text-[#9A9AA8]"
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="text-[13.8px] leading-[1.4] text-[#F1F1F7]">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Reasoning Submission & Progressive Hints (while unsolved) */}
            {!activeSession.solved && !activeSession.revealAnswer && (
              <form
                onSubmit={handleEvaluateSelection}
                className="rounded-2xl bg-[#101014] border border-[#24242D] p-3.5 space-y-2.5"
              >
                <label className="block text-[11.5px] font-medium text-[#A6A6B6]">
                  {activeSession.reasoningPrompt}
                </label>
                <textarea
                  rows={2}
                  value={reasoningText}
                  onChange={(e) => setReasoningText(e.target.value)}
                  placeholder={
                    selectedOption
                      ? `Explain why you think Option ${selectedOption} is right…`
                      : "Select an option above, then explain your thinking…"
                  }
                  className="w-full rounded-xl bg-[#0A0A0D] border border-[#262630] px-3 py-2 text-[13px] text-white placeholder-[#6D6D7B] focus:outline-none focus:border-[#5848FF] resize-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!selectedOption || loadingAction}
                    className="flex-1 h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] disabled:opacity-45 text-white font-semibold text-[13px] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    {loadingAction ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Check reasoning
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={loadingAction || activeSession.hintsUsed >= 3}
                    onClick={() => handleAction("hint")}
                    className="h-10 px-3.5 rounded-full bg-[#16161C] border border-[#2A2A35] hover:border-[#4940B8] disabled:opacity-40 text-[12.5px] font-medium text-[#D6D6E4] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-[#FBBF24]" />
                    Hint ({activeSession.hintsUsed}/3)
                  </button>
                </div>

                {(activeSession.attemptsCount >= 2 || activeSession.hintsUsed >= 2) && (
                  <button
                    type="button"
                    disabled={loadingAction}
                    onClick={() => handleAction("guided_walkthrough")}
                    className="w-full py-1.5 text-[11.5px] text-[#9A93FF] hover:text-white flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Still stuck? Walk me through the reasoning step-by-step
                  </button>
                )}
              </form>
            )}

            {/* Socratic Reasoning Thread */}
            {activeSession.messages.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#6E6E7C] px-1">
                  Reasoning dialogue
                </p>
                {activeSession.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl p-3.5 text-[13px] leading-relaxed border ${
                      msg.role === "student"
                        ? "bg-[#181822] border-[#2D2D3D] text-[#E6E6F2] ml-4"
                        : msg.status === "mastered"
                        ? "bg-[#16A34A]/12 border-[#22C55E]/40 text-[#DCFCE7] mr-2"
                        : msg.status === "hint"
                        ? "bg-[#F59E0B]/10 border-[#F59E0B]/35 text-[#FEF3C7] mr-2"
                        : "bg-[#121216] border-[#262631] text-[#E9E9F4] mr-2"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider mb-1 opacity-75">
                      <span>
                        {msg.role === "student"
                          ? "Your Thinking"
                          : msg.status === "hint"
                          ? `Conceptual Hint ${msg.hintLevel ?? ""}`
                          : msg.status === "mastered"
                          ? "Concept Mastered"
                          : "LANOS Guide"}
                      </span>
                      {msg.compareOptions && (
                        <span className="px-2 py-0.5 rounded-full bg-[#5848FF]/20 text-[#BDB5FF]">
                          Compare {msg.compareOptions[0]} vs {msg.compareOptions[1]}
                        </span>
                      )}
                    </div>
                    <p>{renderFormattedText(msg.text)}</p>
                    {msg.followUpQuestion && (
                      <p className="mt-2 pt-2 border-t border-white/10 text-[12.5px] font-medium text-[#B3ACFF]">
                        → {renderFormattedText(msg.followUpQuestion)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Mastery / Next Steps Card (Cross-page Exam & Study links) */}
            {(activeSession.solved || activeSession.revealAnswer) && (
              <div className="rounded-2xl bg-[#5848FF]/12 border border-[#5848FF]/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-[#C8C2FF] font-semibold text-[13.5px]">
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                  <span>Key Insight (Option {activeSession.revealedCorrectOption})</span>
                </div>
                {activeSession.masteryExplanation && (
                  <p className="text-[13px] leading-relaxed text-[#E4E4F0]">
                    {activeSession.masteryExplanation}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenStudyForTopic(activeSession.topic)}
                    className="h-9 rounded-full bg-[#14141B] border border-[#2C2C3A] hover:border-[#5848FF] text-[12px] font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#9F95FF]" />
                    Study this topic
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenExamForTopic(activeSession.topic)}
                    className="h-9 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-[12px] font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Take exam
                  </button>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Shared Bottom ChatBar matching Figma 01 · Home */}
      <ChatBar
        variant="think"
        value={input}
        onChange={setInput}
        onSubmit={handleGenerateChallenge}
        onPlusClick={handlePlusClick}
        placeholder={
          isTemporaryMode
            ? "Temporary think (not saved to history)..."
            : "Ask LANOS to think..."
        }
        loading={loadingChallenge}
        isTemporary={isTemporaryMode}
      />
    </div>
  );
}
