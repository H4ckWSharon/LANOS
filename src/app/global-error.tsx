"use client";

import React from "react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const clearAndReload = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <html lang="de" className="dark">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          background: "#000",
          color: "#fff",
          fontFamily: "system-ui, -apple-system, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            background: "#0b0b12",
            border: "1px solid #242432",
            borderRadius: 28,
            padding: 28,
            textAlign: "center",
          }}
        >
          <p style={{ letterSpacing: "0.26em", color: "#8f84ff", fontSize: 12, marginBottom: 12 }}>
            LANOS AI
          </p>
          <h1 style={{ fontSize: 20, fontWeight: 500, margin: "0 0 10px" }}>
            Refresh needed for latest update
          </h1>
          <p style={{ fontSize: 13.5, color: "#9a9aae", lineHeight: 1.6, margin: "0 0 22px" }}>
            Your browser had an older cached app version. Tap below to clear stale cache and load
            the newest LANOS AI release.
          </p>
          <button
            type="button"
            onClick={() => void clearAndReload()}
            style={{
              width: "100%",
              padding: "12px 20px",
              borderRadius: 99,
              border: 0,
              background: "#5848ff",
              color: "#fff",
              fontWeight: 600,
              fontSize: 14,
              cursor: "pointer",
              marginBottom: 10,
            }}
          >
            Clear Cache &amp; Reload
          </button>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              width: "100%",
              padding: "10px 20px",
              borderRadius: 99,
              border: "1px solid #2b2b3a",
              background: "transparent",
              color: "#c8c8d8",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
