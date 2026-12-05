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
} from "lucide-react";
import type { HistoryItem } from "@/lib/types";

interface HistoryScreenProps {
  refreshKey: number;
  onSelectHistoryItem: (item: HistoryItem) => void;
  onNewThink: () => void;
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
  onNewThink,
}: HistoryScreenProps) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/history${search ? `?q=${encodeURIComponent(search)}` : ""}`)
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

  const grouped = useMemo(() => {
    const order: Array<"TODAY" | "YESTERDAY" | "PREVIOUS 7 DAYS" | "EARLIER"> = [
      "TODAY",
      "YESTERDAY",
      "PREVIOUS 7 DAYS",
      "EARLIER",
    ];
    const map = new Map<string, HistoryItem[]>();
    for (const key of order) map.set(key, []);
    for (const item of items) {
      const bucket = getDateBucket(item.updatedAt);
      map.get(bucket)?.push(item);
    }
    return order
      .map((label) => ({ label, items: map.get(label) || [] }))
      .filter((g) => g.items.length > 0);
  }, [items]);

  const renderIcon = (mode: HistoryItem["mode"]) => {
    if (mode === "exam") return <ClipboardCheck className="w-[17px] h-[17px] text-[#9F95FF]" />;
    if (mode === "study") return <BookOpen className="w-[17px] h-[17px] text-[#8FA8FF]" />;
    return <MessageSquare className="w-[17px] h-[17px] text-[#C6C6D4]" />;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 relative bg-black">
      <div className="flex-1 overflow-y-auto lanos-scroll px-4 pt-2 pb-24">
        {/* Bold Title matching Figma 02 · History */}
        <h1 className="text-[28px] font-bold tracking-tight text-white mb-4">History</h1>

        {/* Rounded Dark Search Bar */}
        <div className="h-[44px] w-full rounded-full bg-[#131317] border border-[#24242D] focus-within:border-[#4D42C7] flex items-center gap-2.5 px-4 mb-6 transition-colors">
          <Search className="w-4 h-4 text-[#7A7A89] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sessions"
            className="flex-1 bg-transparent text-[14px] text-white placeholder-[#7A7A89] focus:outline-none"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-[#7E7E8C] gap-2 text-[13px]">
            <Loader2 className="w-4 h-4 animate-spin text-[#5848FF]" />
            Loading your learning history…
          </div>
        ) : grouped.length === 0 ? (
          <div className="rounded-2xl bg-[#121216] border border-[#24242D] p-6 text-center space-y-2">
            <p className="text-[14px] font-medium text-white">No sessions yet</p>
            <p className="text-[12.5px] text-[#7E7E8C]">
              Start a thinking challenge, take an exam, or build a study guide to see your learning timeline here.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {grouped.map((group) => (
              <section key={group.label} className="space-y-2.5">
                <h2 className="text-[11px] font-semibold tracking-[0.11em] uppercase text-[#767685] px-1">
                  {group.label}
                </h2>
                <div className="space-y-2.5">
                  {group.items.map((item) => (
                    <button
                      key={`${item.mode}-${item.id}`}
                      type="button"
                      onClick={() => onSelectHistoryItem(item)}
                      className="w-full text-left rounded-2xl bg-[#121216] border border-[#23232C] hover:border-[#3A3A4A] px-3.5 py-3.5 flex items-center gap-3.5 transition-colors cursor-pointer group"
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
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#5848FF]/15 text-[10.5px] font-medium text-[#A9A0FF] shrink-0">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-[#6C6C7B] group-hover:text-white shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Floating Bottom-Right "+ New chat / think" CTA Pill matching Figma 02 · History */}
      <button
        type="button"
        onClick={onNewThink}
        className="absolute bottom-5 right-4 h-12 px-5 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center gap-1.5 cursor-pointer transition-all lanos-purple-glow"
      >
        <Plus className="w-4 h-4" strokeWidth={2.4} />
        New think
      </button>
    </div>
  );
}
