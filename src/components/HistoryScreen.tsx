"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  MessageSquare,
  BookOpen,
  ClipboardCheck,
  ChevronRight,
  Plus,
  Loader2,
  Trash2,
  EyeOff,
  X,
} from "lucide-react";
import type { HistoryItem, LearningMode } from "@/lib/types";

interface HistoryScreenProps {
  refreshKey: number;
  onSelectHistoryItem: (item: HistoryItem) => void;
  onItemDeleted: (deleted: { mode: LearningMode; id: string } | { clearAll: true; mode: "all" | LearningMode }) => void;
  onNewThink: () => void;
  onNewTempThink: () => void;
}

function getDateBucket(isoString: string): "TODAY" | "YESTERDAY" | "PREVIOUS 7 DAYS" | "EARLIER" {
  const date = new Date(isoString);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const itemTime = date.getTime();

  if (itemTime >= startOfToday) return "TODAY";
  if (itemTime >= startOfToday - 86400_000) return "YESTERDAY";
  if (itemTime >= startOfToday - 7 * 86400_000) return "PREVIOUS 7 DAYS";
  return "EARLIER";
}

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function HistoryScreen({
  refreshKey,
  onSelectHistoryItem,
  onItemDeleted,
  onNewThink,
  onNewTempThink,
}: HistoryScreenProps) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | LearningMode>("all");
  const [loading, setLoading] = useState(true);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/history${search ? `?q=${encodeURIComponent(search)}` : ""}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.items)) {
          setItems(data.items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey, search]);

  const filteredByMode = useMemo(() => {
    if (modeFilter === "all") return items;
    return items.filter((item) => item.mode === modeFilter);
  }, [items, modeFilter]);

  const grouped = useMemo(() => {
    const order: Array<"TODAY" | "YESTERDAY" | "PREVIOUS 7 DAYS" | "EARLIER"> = [
      "TODAY",
      "YESTERDAY",
      "PREVIOUS 7 DAYS",
      "EARLIER",
    ];
    const map = new Map<string, HistoryItem[]>();
    for (const key of order) map.set(key, []);
    for (const item of filteredByMode) {
      const bucket = getDateBucket(item.updatedAt);
      map.get(bucket)?.push(item);
    }
    return order
      .map((label) => ({ label, items: map.get(label) || [] }))
      .filter((g) => g.items.length > 0);
  }, [filteredByMode]);

  const handleDeleteItem = async (item: HistoryItem) => {
    const key = `${item.mode}-${item.id}`;
    setDeletingKey(key);
    setError(null);
    try {
      const res = await fetch("/api/history", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: item.mode, id: item.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete chat.");
      setItems((prev) => prev.filter((x) => !(x.mode === item.mode && x.id === item.id)));
      setConfirmKey(null);
      onItemDeleted({ mode: item.mode, id: item.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingKey(null);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    setError(null);
    try {
      const res = await fetch("/api/history", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearAll: true, mode: modeFilter }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not clear history.");
      if (modeFilter === "all") {
        setItems([]);
      } else {
        setItems((prev) => prev.filter((x) => x.mode !== modeFilter));
      }
      setConfirmClearAll(false);
      onItemDeleted({ clearAll: true, mode: modeFilter });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clear failed.");
    } finally {
      setClearingAll(false);
    }
  };

  const renderIcon = (mode: HistoryItem["mode"]) => {
    if (mode === "exam") return <ClipboardCheck className="w-[17px] h-[17px] text-[#9F95FF]" />;
    if (mode === "study") return <BookOpen className="w-[17px] h-[17px] text-[#8FA8FF]" />;
    return <MessageSquare className="w-[17px] h-[17px] text-[#C6C6D4]" />;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 relative bg-black">
      <div className="flex-1 overflow-y-auto lanos-scroll px-4 sm:px-6 lg:px-8 pt-2 lg:pt-6 pb-24 lg:pb-10">
        <div className="w-full max-w-5xl mx-auto">
          {/* Bold Title + Desktop Actions + Clear All control */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-white">
                History
              </h1>
              <p className="hidden sm:block text-[13px] text-[#7E7E8C] mt-0.5">
                Resume any thinking challenge, exam, or study note — or remove items anytime
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onNewTempThink}
                title="Start a private Temporary Chat"
                className="hidden md:inline-flex h-9 px-3.5 rounded-full bg-[#121218] border border-dashed border-[#4D42C7] hover:border-[#7E74FF] text-[#CBC4FF] hover:text-white font-medium text-[12.5px] items-center gap-1.5 cursor-pointer transition-all"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Temp chat</span>
              </button>

              <button
                type="button"
                onClick={onNewThink}
                className="hidden md:inline-flex h-9 px-4 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[13px] items-center gap-1.5 cursor-pointer transition-all lanos-purple-glow"
              >
                <Plus className="w-4 h-4" strokeWidth={2.4} />
                <span>New chat</span>
              </button>

              {filteredByMode.length > 0 && !confirmClearAll && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmKey(null);
                    setConfirmClearAll(true);
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#14141A] border border-[#262632] hover:border-[#DC4545]/60 text-[12px] font-medium text-[#A4A4B4] hover:text-[#FF8A8A] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear {modeFilter === "all" ? "all" : modeFilter}</span>
                </button>
              )}

              {confirmClearAll && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={handleClearAll}
                    className="h-9 px-3.5 rounded-full bg-[#DC4545] hover:bg-[#EB5555] text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    {clearingAll ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
                  </button>
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => setConfirmClearAll(false)}
                    className="h-9 px-3 rounded-full bg-[#1A1A22] border border-[#2C2C38] text-[#B6B6C6] hover:text-white text-[12px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Search + Filter Row (stacked on mobile, inline on tablet/desktop) */}
          <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
            <div className="h-[44px] flex-1 rounded-full bg-[#131317] border border-[#24242D] focus-within:border-[#4D42C7] flex items-center gap-2.5 px-4 transition-colors">
              <Search className="w-4 h-4 text-[#7A7A89] shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chats"
                className="flex-1 bg-transparent text-[14px] text-white placeholder-[#7A7A89] focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="text-[#7A7A89] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lanos-scroll shrink-0">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "think", label: "Think" },
                  { id: "exam", label: "Exams" },
                  { id: "study", label: "Notes" },
                ] as const
              ).map((chip) => {
                const active = modeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setModeFilter(chip.id);
                      setConfirmClearAll(false);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium shrink-0 transition-colors cursor-pointer ${
                      active
                        ? "bg-[#5848FF] text-white"
                        : "bg-[#131318] border border-[#24242E] text-[#B8B8C8] hover:border-[#3D3D4E]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#DC4545]/12 border border-[#DC4545]/40 px-3.5 py-2.5 text-[12.5px] text-[#FF8C8C]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-[#7E7E8C] gap-2 text-[13px]">
            <Loader2 className="w-4 h-4 animate-spin text-[#5848FF]" />
            Loading your learning history…
          </div>
        ) : grouped.length === 0 ? (
          <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-6 text-center space-y-2">
            <p className="text-[14px] font-medium text-white">No saved sessions</p>
            <p className="text-[12.5px] text-[#7E7E8C]">
              Start a thinking challenge, take an exam, or build a study guide — or use Temporary
              chat for private practice.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {grouped.map((group) => (
              <section key={group.label} className="space-y-2.5">
                <h2 className="text-[11px] font-semibold tracking-[0.11em] uppercase text-[#767685] px-1">
                  {group.label}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3">
                  {group.items.map((item) => {
                    const key = `${item.mode}-${item.id}`;
                    const isConfirming = confirmKey === key;
                    const isDeleting = deletingKey === key;

                    return (
                      <div
                        key={key}
                        className={`rounded-2xl bg-[#121216] border transition-colors flex items-center gap-2 px-3 py-3 ${
                          isConfirming
                            ? "border-[#DC4545]/55 bg-[#1B1215]"
                            : "border-[#23232C] hover:border-[#3A3A4A]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectHistoryItem(item)}
                          disabled={isDeleting}
                          className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer group"
                        >
                          <span className="w-10 h-10 rounded-xl bg-[#1A1A21] border border-[#262631] flex items-center justify-center shrink-0">
                            {renderIcon(item.mode)}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-[14.5px] font-semibold text-white truncate">
                              {item.title}
                            </p>
                            <p className="text-[12px] text-[#7E7E8C] truncate mt-0.5">
                              {item.subtitle}
                              {group.label === "TODAY" ? ` · ${formatTime(item.updatedAt)}` : ""}
                            </p>
                          </div>
                          {!isConfirming && item.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-[#5848FF]/15 text-[10.5px] font-medium text-[#A9A0FF] shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </button>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteItem(item)}
                              aria-label={`Confirm delete ${item.title}`}
                              className="h-7 px-2.5 rounded-full bg-[#DC4545] hover:bg-[#EB5555] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              {isDeleting ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                "Delete"
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmKey(null)}
                              aria-label="Cancel delete"
                              className="w-7 h-7 rounded-full bg-[#1C1C25] text-[#A2A2B2] hover:text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmClearAll(false);
                                setConfirmKey(key);
                              }}
                              aria-label={`Delete ${item.title}`}
                              title="Delete from history"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6C6C7C] hover:text-[#FF7878] hover:bg-[#DC4545]/12 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectHistoryItem(item)}
                              aria-label={`Open ${item.title}`}
                              className="w-6 h-8 flex items-center justify-center text-[#6C6C7B] hover:text-white cursor-pointer"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
        </div>
      </div>

      {/* Floating Bottom-Right Actions on Mobile (< md) matching Figma 02 · History */}
      <div className="md:hidden absolute bottom-5 right-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onNewTempThink}
          title="Start a private Temporary Chat"
          className="h-11 px-3.5 rounded-full bg-[#121218]/95 border border-dashed border-[#4D42C7] hover:border-[#7E74FF] text-[#CBC4FF] hover:text-white font-medium text-[12.5px] flex items-center gap-1.5 cursor-pointer transition-all backdrop-blur-sm"
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>Temp</span>
        </button>

        <button
          type="button"
          onClick={onNewThink}
          className="h-12 px-5 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center gap-1.5 cursor-pointer transition-all lanos-purple-glow"
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          New chat
        </button>
      </div>
    </div>
  );
}
