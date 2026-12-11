import crypto from "node:crypto";
import { metric } from "@vercel/functions";
import { getDb } from "./db";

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
  event: "register" | "login" | "demo" | "verify_email" | "verify_consent" | "password_reset" | "logout",
  outcome: "success" | "failure" | "locked"
): void {
  try {
    metric("lanos.auth.events", 1, { event, outcome });
  } catch {
    // Safe no-op outside Vercel Observability runtime
  }
}

export function recordWaitlistMetric(role: string, outcome: "created" | "duplicate" | "error"): void {
  try {
    metric("lanos.waitlist.signups", 1, { role, outcome });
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

  try {
    const sql = await getDb();
    await sql`
      INSERT INTO ai_logs
        (id, student_id, mode, action, agents_used, latency_ms, tokens_in, tokens_out,
         validation_passed, cached, error_message, created_at)
      VALUES (
        ${crypto.randomUUID()},
        ${entry.studentId},
        ${entry.mode},
        ${entry.action},
        ${JSON.stringify(entry.agentsUsed)}::jsonb,
        ${Math.round(entry.latencyMs)},
        ${entry.tokensIn ?? 0},
        ${entry.tokensOut ?? 0},
        ${entry.validationPassed},
        ${Boolean(entry.cached)},
        ${entry.errorMessage ?? null},
        ${new Date().toISOString()}
      )
    `;
  } catch (err) {
    logServerEvent("warn", "ai_telemetry_write_failed", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
