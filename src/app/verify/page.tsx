"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck, AlertCircle, Lock, ArrowLeft } from "lucide-react";

function VerifyContent() {
  const params = useSearchParams();
  const type = params.get("type") || "email";
  const token = params.get("token") || "";

  const [status, setStatus] = useState<"loading" | "ready" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const [consentInfo, setConsentInfo] = useState<{
    studentFirstName: string;
    age: number;
    academicLevel: string;
    board: string;
    guardianEmail: string;
  } | null>(null);

  const [guardianName, setGuardianName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing verification token. Please use the full link from LANOS.");
      return;
    }

    if (type === "email") {
      fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || "Email verification failed.");
          setStatus("success");
          setMessage(data.message || "Email verified successfully!");
        })
        .catch((err) => {
          setStatus("error");
          setMessage(err instanceof Error ? err.message : "Email verification failed.");
        });
    } else if (type === "consent") {
      fetch(`/api/auth/verify-consent?token=${encodeURIComponent(token)}`)
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || "Consent link expired or invalid.");
          setConsentInfo(data);
          setStatus("ready");
        })
        .catch((err) => {
          setStatus("error");
          setMessage(err instanceof Error ? err.message : "Consent link invalid.");
        });
    } else if (type === "reset") {
      setStatus("ready");
    } else {
      setStatus("error");
      setMessage("Unknown verification link type.");
    }
  }, [type, token]);

  const handleApproveConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage("");
    try {
      const res = await fetch("/api/auth/verify-consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          guardianName: guardianName.trim() || undefined,
          approved: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not verify consent.");
      setStatus("success");
      setMessage(data.message);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Could not verify consent.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setMessage("");
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Password reset failed.");
      setStatus("success");
      setMessage(data.message);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-black text-white flex items-center justify-center p-5">
      <div className="w-full max-w-[440px] rounded-[28px] bg-[#0B0B11] border border-[#242432] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.9)]">
        <div className="flex items-center justify-between mb-6">
          <span className="text-[12px] tracking-[0.28em] text-[#8F84FF] font-semibold">
            LANOS AI · SECURITY
          </span>
          <Link
            href="/app"
            className="text-[12px] text-[#9A9AAE] hover:text-white inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            App
          </Link>
        </div>

        {status === "loading" && (
          <div className="py-10 flex flex-col items-center gap-3 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#5848FF]" />
            <p className="text-[13.5px] text-[#9A9AAE]">Verifying secure token…</p>
          </div>
        )}

        {status === "success" && (
          <div className="py-4 text-center">
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto mb-3" />
            <h1 className="text-[20px] font-semibold mb-2">Verified</h1>
            <p className="text-[13.5px] text-[#B8B8C8] leading-relaxed mb-6">{message}</p>
            <Link
              href="/app"
              className="inline-flex items-center justify-center w-full py-3 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] transition-colors"
            >
              Continue to LANOS App
            </Link>
          </div>
        )}

        {status === "error" && (
          <div className="py-4 text-center">
            <AlertCircle className="w-11 h-11 text-red-400 mx-auto mb-3" />
            <h1 className="text-[20px] font-semibold mb-2">Verification Unavailable</h1>
            <p className="text-[13.5px] text-[#B8B8C8] leading-relaxed mb-6">{message}</p>
            <Link
              href="/app"
              className="inline-flex items-center justify-center w-full py-3 rounded-full bg-[#1C1C26] hover:bg-[#262635] text-white font-medium text-[14px] transition-colors"
            >
              Return to LANOS
            </Link>
          </div>
        )}

        {status === "ready" && type === "consent" && consentInfo && (
          <form onSubmit={handleApproveConsent} className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#8F84FF]">
              <ShieldCheck className="w-6 h-6 shrink-0" />
              <h1 className="text-[19px] font-semibold text-white">
                Parental / Guardian Consent
              </h1>
            </div>

            <div className="rounded-2xl bg-[#13131D] border border-[#252536] p-4 space-y-1.5 text-[13px] text-[#C6C6D6]">
              <div>
                <span className="text-[#88889C]">Student: </span>
                <strong className="text-white">{consentInfo.studentFirstName}</strong> (Age{" "}
                {consentInfo.age})
              </div>
              <div>
                <span className="text-[#88889C]">Class & Curriculum: </span>
                <strong className="text-white">
                  {consentInfo.academicLevel} · {consentInfo.board}
                </strong>
              </div>
              <div>
                <span className="text-[#88889C]">Guardian Email: </span>
                <strong className="text-white">{consentInfo.guardianEmail}</strong>
              </div>
            </div>

            <p className="text-[12.5px] text-[#9A9AAE] leading-relaxed">
              LANOS AI is a child-safe independent thinking platform (no direct copy-paste answers,
              no ads, private encrypted records, GDPR-compliant export & deletion at any time). By
              confirming below, you consent as parent or legal guardian to this student&apos;s
              learning account.
            </p>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#8C8C9E] mb-1.5">
                Parent / Guardian Full Name (optional)
              </label>
              <input
                type="text"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="e.g. Maria Weber / Priya Nair"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#14141D] border border-[#262636] text-[13.5px] text-white outline-none focus:border-[#5848FF]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Approve Learning Account
            </button>
          </form>
        )}

        {status === "ready" && type === "reset" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#8F84FF]">
              <Lock className="w-5 h-5 shrink-0" />
              <h1 className="text-[19px] font-semibold text-white">Set a New Password</h1>
            </div>
            <p className="text-[12.5px] text-[#9A9AAE]">
              Choose a strong password (at least 8 characters with letters and numbers). All active
              sessions on other devices will be signed out.
            </p>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#8C8C9E] mb-1.5">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 chars, letters & numbers"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#14141D] border border-[#262636] text-[13.5px] text-white outline-none focus:border-[#5848FF]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#8C8C9E] mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#14141D] border border-[#262636] text-[13.5px] text-white outline-none focus:border-[#5848FF]"
              />
            </div>

            {message && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2 text-[12.5px] text-red-300">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-[#5848FF] hover:bg-[#6A5CFF] text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Update Password
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100dvh] bg-black text-white flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#5848FF]" />
        </main>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
