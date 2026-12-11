"use client";

import { useCallback, useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

export interface PwaState {
  isStandalone: boolean;
  isOffline: boolean;
  canPromptInstall: boolean;
  isIosSafari: boolean;
  swRegistered: boolean;
  updateReady: boolean;
  installApp: () => Promise<"accepted" | "dismissed" | "ios_guide" | "unavailable">;
  applyUpdate: () => void;
}

export function clearSwUserCache(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready
    .then((reg) => {
      reg.active?.postMessage({ type: "CLEAR_USER_CACHE" });
    })
    .catch(() => {});
}

export async function purgeStaleCachesAndReload(): Promise<void> {
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => {})));
    }
  } catch {
    // ignore cleanup failures
  }
  window.location.reload();
}

export function usePwa(): PwaState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [swRegistered, setSwRegistered] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);
    setIsOffline(!window.navigator.onLine);

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Chrome/.test(ua);
    setIsIosSafari(isIos && isSafari && !standalone);

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    // Auto-recover ONCE if a returning user hits a stale Next.js chunk after a fresh deploy
    const handleChunkMismatch = (msg: string) => {
      if (!/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i.test(msg)) {
        return;
      }
      try {
        const key = "lanos_chunk_reload_ts";
        const last = Number(sessionStorage.getItem(key) || "0");
        if (Date.now() - last > 15000) {
          sessionStorage.setItem(key, String(Date.now()));
          void purgeStaleCachesAndReload();
        }
      } catch {
        // ignore storage errors
      }
    };

    const onWindowError = (e: ErrorEvent) => handleChunkMismatch(e.message || "");
    const onRejection = (e: PromiseRejectionEvent) =>
      handleChunkMismatch(String(e.reason?.message || e.reason || ""));

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onRejection);

    // Register & actively refresh Service Worker so old v1/v2 caches purge promptly
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          setSwRegistered(true);
          reg.update().catch(() => {});
          if (reg.waiting) setWaitingWorker(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                setWaitingWorker(installing);
              }
            });
          });
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  const installApp = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setIsStandalone(true);
      }
      return choice.outcome;
    }
    if (isIosSafari) {
      return "ios_guide";
    }
    return "unavailable";
  }, [deferredPrompt, isIosSafari]);

  const applyUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
      window.location.reload();
    }
  }, [waitingWorker]);

  return {
    isStandalone,
    isOffline,
    canPromptInstall: Boolean(deferredPrompt),
    isIosSafari,
    swRegistered,
    updateReady: Boolean(waitingWorker),
    installApp,
    applyUpdate,
  };
}
