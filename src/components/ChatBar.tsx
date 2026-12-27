"use client";

import React, { useRef, useState } from "react";
import { Plus, Mic, MicOff, ArrowUp, PhoneCall, Loader2 } from "lucide-react";

interface ChatBarProps {
  variant: "think" | "exam" | "study";
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  onPlusClick?: () => void;
  placeholder: string;
  loading?: boolean;
  caption?: string;
  topSlot?: React.ReactNode;
  isTemporary?: boolean;
}

interface SpeechRecognitionResultLike {
  transcript: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<SpeechRecognitionResultLike>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

/**
 * Shared bottom pill input bar matching Figma ChatBar component variants:
 * - Chat / Study variant: "+" | input | Mic | Electric purple circle (Phone/Voice when empty -> ArrowUp when typing)
 * - Exam variant: "+" | "Enter exam topic..." | Mic | Electric purple ArrowUp circle
 */
export function ChatBar({
  variant,
  value,
  onChange,
  onSubmit,
  onPlusClick,
  placeholder,
  loading = false,
  caption,
  topSlot,
  isTemporary = false,
}: ChatBarProps) {
  const [listening, setListening] = useState(false);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    onSubmit(trimmed);
  };

  const toggleVoiceInput = (autoSubmitOnResult = false) => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceUnavailable(true);
      setTimeout(() => setVoiceUnavailable(false), 2600);
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = navigator.language || "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = (event.results?.[0]?.[0]?.transcript || "").trim();
        if (transcript) {
          const combined = value ? `${value} ${transcript}` : transcript;
          if (autoSubmitOnResult && !value.trim()) {
            onSubmit(transcript);
          } else {
            onChange(combined);
          }
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const hasText = value.trim().length > 0;
  const showArrowIcon = variant === "exam" || hasText;

  return (
    <div className="px-4 sm:px-6 lg:px-8 pb-3 sm:pb-4 pt-1.5 shrink-0 bg-gradient-to-t from-black via-black to-black/80">
      <div className="w-full max-w-3xl mx-auto">
        {topSlot && <div className="mb-1.5">{topSlot}</div>}

      {voiceUnavailable && (
        <p className="text-center text-[11px] text-[#FBBF24] mb-1.5">
          Voice input requires Chrome, Safari, or Edge microphone support.
        </p>
      )}

      {listening && (
        <p className="text-center text-[11px] text-[#A89EFF] mb-1.5 animate-pulse">
          Listening… speak your question or topic clearly
        </p>
      )}

      {caption && !listening && !voiceUnavailable && (
        <p className="text-center text-[10.5px] text-[#6E6E7B] mb-1.5 tracking-wide">
          {caption}
        </p>
      )}

      <form
        onSubmit={handleFormSubmit}
        className={`h-[54px] w-full rounded-full bg-[#0F0F13] border transition-colors flex items-center gap-1.5 pl-2 pr-1.5 ${
          isTemporary
            ? "border-dashed border-[#7466FF]/75 focus-within:border-[#9B8FFF]"
            : "border-[#26262F] focus-within:border-[#4940B8]"
        }`}
      >
        <button
          type="button"
          onClick={onPlusClick}
          title={
            variant === "think"
              ? "Quick options, temporary chat & starter topics"
              : variant === "exam"
              ? "New examination"
              : "All study notes"
          }
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#B2B2C0] hover:text-white hover:bg-[#1A1A22] transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-[19px] h-[19px]" strokeWidth={2} />
        </button>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={loading}
          className="flex-1 bg-transparent text-[14.5px] text-white placeholder-[#767684] focus:outline-none min-w-0"
        />

        <button
          type="button"
          onClick={() => toggleVoiceInput(false)}
          title={listening ? "Stop voice input" : "Voice dictation"}
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
            listening
              ? "text-[#FF5A5F] bg-[#FF5A5F]/15 animate-pulse"
              : "text-[#B2B2C0] hover:text-white hover:bg-[#1A1A22]"
          }`}
        >
          {listening ? (
            <MicOff className="w-[18px] h-[18px]" strokeWidth={1.9} />
          ) : (
            <Mic className="w-[18px] h-[18px]" strokeWidth={1.9} />
          )}
        </button>

        {showArrowIcon ? (
          <button
            type="submit"
            disabled={loading || !hasText}
            title={
              variant === "exam"
                ? "Generate examination"
                : variant === "study"
                ? "Build study guide"
                : isTemporary
                ? "Start temporary thinking challenge"
                : "Start thinking challenge"
            }
            className="w-10 h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] disabled:opacity-55 text-white flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-[0_0_16px_rgba(88,72,255,0.45)]"
          >
            {loading ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
            ) : (
              <ArrowUp className="w-[19px] h-[19px]" strokeWidth={2.2} />
            )}
          </button>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => toggleVoiceInput(true)}
            title="Live voice think — speak a topic to start immediately"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-[0_0_16px_rgba(88,72,255,0.45)] ${
              listening
                ? "bg-[#E04C4C] text-white animate-pulse"
                : "bg-[#5848FF] hover:bg-[#6A5CFF] text-white"
            }`}
          >
            {loading ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
            ) : (
              <PhoneCall className="w-[17px] h-[17px]" strokeWidth={2} />
            )}
          </button>
        )}
      </form>
      </div>
    </div>
  );
}
