import { metric } from "@vercel/functions";
import { createClient } from "./supabase/server";

export interface AiLogEntry {
  studentId: string | null;
  mode: string;
  action: string;
  agentsUsed: string[];
  latencyMs: number;
  tokensIn?: number;
  tokensOut?: number;
  validationPassed: boolean;
  cached?: boolean;
  errorMessage?: string;
}

export function logServerEvent(
  level: "info" | "warn" | "error",
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    service: "lanos-backend",
    event,
    ...(meta ?? {}),
  };
  if (level === "error") {
    console.error(JSON.stringify(payload));
  } else if (level === "warn") {
    console.warn(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}

export function recordAuthMetric(
  event:
    | "register"
    | "login"
    | "google_oauth"
    | "verify_email"
    | "verify_consent"
    | "password_reset"
    | "logout"
    | "delete_account",
  outcome: "success" | "failure" | "locked"
): void {
  try {
    metric("lanos.auth.events", 1, { event, outcome });
  } catch {
    // Safe no-op outside Vercel Observability runtime
  }
}

export function recordWaitlistMetric(
  role: string,
  outcome: "created" | "duplicate" | "error"
): void {
  try {
    metric("lanos.waitlist.signups", 1, { role, outcome });
  } catch {
    // Safe no-op
  }
}

export function recordHistoryDeleteMetric(
  mode: "think" | "exam" | "study" | "all",
  outcome: "success" | "error"
): void {
  try {
    metric("lanos.history.deletes", 1, { mode, outcome });
  } catch {
    // Safe no-op
  }
}

export async function recordAiTelemetry(entry: AiLogEntry): Promise<void> {
  // Emit Vercel Custom Metrics (low-cardinality tags only — never attach student IDs)
  try {
    metric("lanos.ai.calls", 1, {
      mode: entry.mode,
      action: entry.action,
      outcome: entry.validationPassed ? "success" : "error",
    });
    metric("lanos.ai.latency_ms", Math.round(entry.latencyMs), {
      mode: entry.mode,
      action: entry.action,
    });
  } catch {
    // Safe no-op
  }

  if (!entry.studentId) return;

  try {
    const supabase = await createClient();
    await supabase.from("ai_logs").insert({
      student_id: entry.studentId,
      mode: entry.mode,
      action: entry.action,
      agents_used: entry.agentsUsed,
      latency_ms: Math.round(entry.latencyMs),
      tokens_in: entry.tokensIn ?? 0,
      tokens_out: entry.tokensOut ?? 0,
      validation_passed: entry.validationPassed,
      cached: Boolean(entry.cached),
      error_message: entry.errorMessage ?? null,
    });
  } catch (err) {
    logServerEvent("warn", "ai_telemetry_write_failed", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
