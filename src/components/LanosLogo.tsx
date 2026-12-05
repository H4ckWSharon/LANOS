"use client";

import React from "react";

/**
 * Glowing white neon-outline mascot emblem matching Figma 01 · Home.
 */
export function LanosMascotSvg({ className = "w-28 h-40" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} lanos-neon-glow`}
      aria-label="LANOS Emblem"
    >
      {/* Top plume / flame crest */}
      <path
        d="M66 24C71 12 81 8 92 12C84 18 82 24 83 31"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M68 23C74 20 80 21 84 26"
        stroke="white"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* Head */}
      <path
        d="M55 47C55 36 62 29 70 29C78 29 85 36 85 47C85 57 78 65 70 65C62 65 55 57 55 47Z"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Broad folded shoulders & crossed arms silhouette */}
      <path
        d="M57 61C34 65 21 78 22 95C23 111 36 121 53 121"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M83 61C106 65 119 78 118 95C117 111 103 121 84 121"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Crossed arms inner arcs */}
      <path
        d="M42 88C54 83 84 82 99 88"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M36 104C52 112 87 112 103 102"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M54 96C64 98 78 103 86 111"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Tapering comet / energy tail */}
      <path
        d="M56 121C58 134 49 144 49 156C49 167 60 176 69 191C70 176 74 166 80 156C85 147 86 135 83 121"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Wide-tracked geometric L Λ N O S wordmark with signature crossbar-less Λ matching Figma.
 */
export function LanosWordmark({ className = "h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 232 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="LANOS"
    >
      {/* L */}
      <path
        d="M4 3V20H21"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Λ (barless A) */}
      <path
        d="M54 20L64 3L74 20"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* N */}
      <path
        d="M107 20V3L125 20V3"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* O */}
      <rect
        x="159"
        y="3"
        width="18"
        height="17"
        rx="6"
        stroke="white"
        strokeWidth="2.4"
      />
      {/* S */}
      <path
        d="M226 6.5C226 4.2 223.8 3 219 3H215C211.2 3 209 4.6 209 7.2C209 9.8 211 11 215.5 11.4L220.5 11.9C224.8 12.3 226.5 13.7 226.5 16.2C226.5 18.8 224.3 20.2 220 20.2H214.5C210.5 20.2 208.5 18.9 208.5 16.8"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
