"use client";

import React, { useEffect } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { purgeStaleCachesAndReload } from "@/lib/pwa";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Auto-heal once if this is a stale chunk after a new production deploy
    const msg = error?.message || "";
    if (/ChunkLoadError|Loading chunk|dynamically imported module/i.test(msg)) {
      try {
        const key = "lanos_err_reload_ts";
        const last = Number(sessionStorage.getItem(key) || "0");
        if (Date.now() - last > 15000) {
          sessionStorage.setItem(key, String(Date.now()));
          void purgeStaleCachesAndReload();
        }
      } catch {
        // ignore
      }
    }
  }, [error]);

  return (
    <main className="min-h-[100dvh] bg-black text-white flex items-center justify-center p-5">
      <div className="w-full max-w-[420px] rounded-[28px] bg-[#0B0B11] border border-[#242432] p-7 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#5848FF]/18 border border-[#5848FF]/35 flex items-center justify-center mx-auto text-[#A59BFF]">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-[19px] font-semibold">Updating LANOS AI</h1>
        <p className="text-[13px] text-[#9A9AAE] leading-relaxed">
          A fresh version of LANOS AI was deployed or an unexpected display issue occurred. Click
          below to clear cached files and reload cleanly.
        </p>
        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => void purgeStaleCachesAndReload()}
            className="w-full h-11 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh &amp; Clear Cache
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="w-full h-10 rounded-full bg-[#16161F] border border-[#2A2A38] text-[#C8C8D8] text-[13px] cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    </main>
  );
}
