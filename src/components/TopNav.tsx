"use client";

import React from "react";
import Link from "next/link";
import { Menu, Home, BookOpen, User, Plus, EyeOff, Flame, ExternalLink } from "lucide-react";
import { LanosMascotSvg, LanosWordmark } from "./LanosLogo";
import type { StudentProfile } from "@/lib/types";

export type ActiveTab = "history" | "think" | "exam" | "study" | "profile";

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  gapCount?: number;
  student?: StudentProfile | null;
}

interface DesktopSidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  gapCount?: number;
  student: StudentProfile;
  isTempThinkMode: boolean;
  onNewThink: () => void;
  onToggleTempThink: () => void;
}

/**
 * Custom pointer-sparkle Exam icon matching Figma 03 · Exam slot 3.
 */
export function ExamBurstIcon({ className = "w-[21px] h-[21px]" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M11.5 10.5L19 14.2L15.4 15.6L14 19.2L11.5 10.5Z" />
      <path d="M11 4.5V7" />
      <path d="M5.5 7.5L7.6 9.1" />
      <path d="M4.5 13.5H7.2" />
      <path d="M16.2 6.2L14.5 8.1" />
    </svg>
  );
}

/**
 * Mobile & Tablet (< lg) 5-slot dark pill TopNav matching Figma LANOS – App UI.
 */
export function TopNav({ activeTab, onSelectTab, gapCount = 0, student }: TopNavProps) {
  const slots: Array<{
    id: ActiveTab;
    label: string;
    renderIcon: (active: boolean) => React.ReactNode;
  }> = [
    {
      id: "history",
      label: "History",
      renderIcon: () => <Menu className="w-[19px] h-[19px]" strokeWidth={1.9} />,
    },
    {
      id: "think",
      label: "Think (Home)",
      renderIcon: () => <Home className="w-[19px] h-[19px]" strokeWidth={1.9} />,
    },
    {
      id: "exam",
      label: "Exam",
      renderIcon: () => <ExamBurstIcon className="w-[21px] h-[21px]" />,
    },
    {
      id: "study",
      label: "Study Notes",
      renderIcon: () => (
        <div className="relative">
          <BookOpen className="w-[19px] h-[19px]" strokeWidth={1.9} />
          {gapCount > 0 && (
            <span
              className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[#5848FF] ring-2 ring-[#0B0B0E]"
              title={`${gapCount} focus area(s) from exams`}
            />
          )}
        </div>
      ),
    },
    {
      id: "profile",
      label: "Profile",
      renderIcon: () =>
        student?.avatarUrl ? (
          <img
            src={student.avatarUrl}
            alt={student.name}
            referrerPolicy="no-referrer"
            className="w-[34px] h-[34px] rounded-full object-cover ring-2 ring-[#5848FF] shadow-[0_0_14px_rgba(88,72,255,0.45)]"
          />
        ) : (
          <span className="w-[34px] h-[34px] rounded-full bg-[#5848FF] flex items-center justify-center text-white shadow-[0_0_14px_rgba(88,72,255,0.45)]">
            <User className="w-[18px] h-[18px]" strokeWidth={2} />
          </span>
        ),
    },
  ];

  return (
    <header className="lg:hidden px-4 sm:px-6 pt-3 pb-2 shrink-0 bg-black/95 backdrop-blur-sm z-20">
      <nav
        aria-label="Primary LANOS Navigation"
        className="h-[52px] w-full max-w-xl mx-auto rounded-full bg-[#0B0B0E] border border-[#23232B] flex items-center justify-between px-1.5"
      >
        {slots.map((slot, index) => {
          const isActive = activeTab === slot.id;
          const isProfile = slot.id === "profile";

          return (
            <React.Fragment key={slot.id}>
              <button
                type="button"
                onClick={() => onSelectTab(slot.id)}
                aria-label={slot.label}
                aria-current={isActive ? "page" : undefined}
                title={slot.label}
                className="relative flex-1 h-full flex items-center justify-center group cursor-pointer focus:outline-none"
              >
                <span
                  className={`flex items-center justify-center transition-all duration-150 ${
                    isProfile
                      ? ""
                      : isActive
                      ? "w-9 h-9 rounded-full bg-[#1C1C23] text-white"
                      : "w-9 h-9 rounded-full text-[#C4C4D0] group-hover:text-white group-hover:bg-[#15151B]"
                  }`}
                >
                  {slot.renderIcon(isActive)}
                </span>

                {isActive && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] rounded-full bg-white" />
                )}
              </button>

              {index < slots.length - 1 && (
                <span className="w-px h-5 bg-[#23232B] shrink-0" aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </nav>
    </header>
  );
}

/**
 * Full-height Desktop & Laptop (>= lg) Web Sidebar matching LANOS's pure OLED dark aesthetic.
 */
export function DesktopSidebar({
  activeTab,
  onSelectTab,
  gapCount = 0,
  student,
  isTempThinkMode,
  onNewThink,
  onToggleTempThink,
}: DesktopSidebarProps) {
  const navItems: Array<{
    id: ActiveTab;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    {
      id: "think",
      label: "Think",
      subtitle: "4-option reasoning",
      icon: <Home className="w-[18px] h-[18px]" strokeWidth={1.9} />,
    },
    {
      id: "history",
      label: "History",
      subtitle: "Saved chats & tests",
      icon: <Menu className="w-[18px] h-[18px]" strokeWidth={1.9} />,
    },
    {
      id: "exam",
      label: "Exam",
      subtitle: "10 · 15 · 20Q tests",
      icon: <ExamBurstIcon className="w-[19px] h-[19px]" />,
    },
    {
      id: "study",
      label: "Study Notes",
      subtitle: "10-step guided guides",
      icon: <BookOpen className="w-[18px] h-[18px]" strokeWidth={1.9} />,
      badge: gapCount > 0 ? `${gapCount} focus` : undefined,
    },
    {
      id: "profile",
      label: "Profile",
      subtitle: "Calibration & privacy",
      icon: <User className="w-[18px] h-[18px]" strokeWidth={1.9} />,
    },
  ];

  const shortClass = (student.academicLevel || "Class 10").split("/")[0].trim();

  return (
    <aside
      aria-label="LANOS Web Sidebar"
      className="hidden lg:flex w-[268px] xl:w-[280px] shrink-0 h-full bg-[#07070A] border-r border-[#1E1E27] flex-col justify-between p-4 select-none"
    >
      {/* Top Brand + Quick Actions + Primary Nav */}
      <div className="space-y-5 overflow-y-auto lanos-scroll pr-0.5">
        {/* Brand Row */}
        <div className="flex items-center justify-between px-1.5 pt-1">
          <button
            type="button"
            onClick={() => onSelectTab("think")}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <LanosMascotSvg className="w-7 h-10 shrink-0" />
            <LanosWordmark className="h-[13px]" />
          </button>
          <Link
            href="/"
            title="Visit LANOS Homepage"
            className="w-8 h-8 rounded-lg bg-[#121218] border border-[#22222E] hover:border-[#4940B8] flex items-center justify-center text-[#8C8C9E] hover:text-white transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Quick Action Buttons */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onNewThink}
            className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[13.5px] flex items-center justify-center gap-2 transition-all cursor-pointer lanos-purple-glow"
          >
            <Plus className="w-4 h-4" strokeWidth={2.4} />
            <span>New Think</span>
          </button>

          <button
            type="button"
            onClick={onToggleTempThink}
            className={`w-full h-9 rounded-full border text-[12.5px] font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
              isTempThinkMode && activeTab === "think"
                ? "bg-[#5848FF]/18 border-dashed border-[#7E72FF] text-[#DDD7FF]"
                : "bg-[#101016] border-dashed border-[#2A2A38] hover:border-[#5848FF] text-[#A4A4B6] hover:text-white"
            }`}
          >
            <EyeOff className="w-3.5 h-3.5 text-[#9B90FF]" />
            <span>{isTempThinkMode && activeTab === "think" ? "Temporary Chat ON" : "Temporary Chat"}</span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#666676] px-2.5 pb-1.5">
            Workspace
          </p>
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#14141E] border-[#332E66] text-white shadow-[0_4px_18px_rgba(88,72,255,0.14)]"
                    : "bg-transparent border-transparent text-[#A8A8BA] hover:bg-[#111117] hover:text-white"
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    isActive
                      ? "bg-[#5848FF] text-white shadow-[0_0_14px_rgba(88,72,255,0.4)]"
                      : "bg-[#13131B] text-[#B8B8CA]"
                  }`}
                >
                  {item.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold truncate">{item.label}</span>
                    {item.badge && (
                      <span className="px-2 py-0.5 rounded-full bg-[#5848FF]/20 text-[10px] font-semibold text-[#B6AEFF] shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#737384] truncate">{item.subtitle}</p>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Student Summary Card */}
      <div className="pt-3 border-t border-[#1D1D26] mt-3">
        <button
          type="button"
          onClick={() => onSelectTab("profile")}
          className="w-full rounded-2xl bg-[#101016] border border-[#22222E] hover:border-[#4940B8] p-2.5 flex items-center gap-3 transition-colors cursor-pointer text-left"
        >
          {student.avatarUrl ? (
            <img
              src={student.avatarUrl}
              alt={student.name}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-[#5848FF] shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#5848FF] flex items-center justify-center text-[13px] font-bold text-white shrink-0">
              {student.initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-white truncate">{student.name}</p>
            <p className="text-[11px] text-[#808092] truncate">
              Age {student.age} · {shortClass}
            </p>
          </div>
          <span
            title={`${student.streakDays}-day streak`}
            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-[11px] font-semibold text-[#FBBF24] shrink-0"
          >
            <Flame className="w-3 h-3" />
            {student.streakDays}
          </span>
        </button>
      </div>
    </aside>
  );
}
