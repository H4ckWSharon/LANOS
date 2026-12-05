"use client";

import React, { useRef, useState } from "react";
import { Plus, Mic, MicOff, ArrowUp, Sparkles, Loader2 } from "lucide-react";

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
 * Shared bottom pill input bar matching Figma ChatBar component variants.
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
}: ChatBarProps) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    onSubmit(trimmed);
  };

  const toggleVoiceInput = () => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          onChange(value ? `${value} ${transcript}` : transcript);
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
    <div className="px-4 pb-3 pt-1.5 shrink-0 bg-gradient-to-t from-black via-black to-black/80">
      {topSlot && <div className="mb-1.5">{topSlot}</div>}

      {caption && (
        <p className="text-center text-[10.5px] text-[#6E6E7B] mb-1.5 tracking-wide">
          {caption}
        </p>
      )}

      <form
        onSubmit={handleFormSubmit}
        className="h-[54px] w-full rounded-full bg-[#0F0F13] border border-[#26262F] focus-within:border-[#4940B8] transition-colors flex items-center gap-1.5 pl-2 pr-1.5"
      >
        <button
          type="button"
          onClick={onPlusClick}
          title={
            variant === "think"
              ? "New thinking challenge / starter topics"
              : variant === "exam"
              ? "Quick exam topics"
              : "Quick study topics"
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
          onClick={toggleVoiceInput}
          title={listening ? "Stop voice input" : "Voice input"}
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

        <button
          type="submit"
          disabled={loading || (!hasText && variant === "exam")}
          title={
            variant === "exam"
              ? "Generate examination"
              : variant === "study"
              ? "Build study guide"
              : "Start thinking challenge"
          }
          className="w-10 h-10 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] disabled:opacity-55 text-white flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-[0_0_16px_rgba(88,72,255,0.45)]"
        >
          {loading ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin" />
          ) : showArrowIcon ? (
            <ArrowUp className="w-[19px] h-[19px]" strokeWidth={2.2} />
          ) : (
            <Sparkles className="w-[17px] h-[17px]" strokeWidth={2} />
          )}
        </button>
      </form>
    </div>
  );
}
