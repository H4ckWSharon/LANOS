"use client";

import React from "react";
import { Menu, Home, BookOpen, User } from "lucide-react";

export type ActiveTab = "history" | "think" | "exam" | "study" | "profile";

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  gapCount?: number;
}

/**
 * Custom pointer-sparkle Exam icon matching Figma 03 · Exam slot 3.
 */
function ExamBurstIcon({ className = "w-[21px] h-[21px]" }: { className?: string }) {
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
 * Exact 5-slot dark pill TopNav matching Figma LANOS – App UI.
 */
export function TopNav({ activeTab, onSelectTab, gapCount = 0 }: TopNavProps) {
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
      renderIcon: () => (
        <span className="w-[34px] h-[34px] rounded-full bg-[#5848FF] flex items-center justify-center text-white shadow-[0_0_14px_rgba(88,72,255,0.45)]">
          <User className="w-[18px] h-[18px]" strokeWidth={2} />
        </span>
      ),
    },
  ];

  return (
    <header className="px-4 pt-3 pb-2 shrink-0 bg-black/95 backdrop-blur-sm z-20">
      <nav
        aria-label="Primary LANOS Navigation"
        className="h-[52px] w-full rounded-full bg-[#0B0B0E] border border-[#23232B] flex items-center justify-between px-1.5"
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

                {/* Crisp white bottom active bar matching Figma TopNav */}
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
