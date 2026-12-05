import crypto from "node:crypto";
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

export function recordAiTelemetry(entry: AiLogEntry): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO ai_logs
        (id, student_id, mode, action, agents_used, latency_ms, tokens_in, tokens_out, validation_passed, cached, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      entry.studentId,
      entry.mode,
      entry.action,
      JSON.stringify(entry.agentsUsed),
      Math.round(entry.latencyMs),
      entry.tokensIn ?? 0,
      entry.tokensOut ?? 0,
      entry.validationPassed ? 1 : 0,
      entry.cached ? 1 : 0,
      entry.errorMessage ?? null,
      new Date().toISOString()
    );
  } catch (err) {
    logServerEvent("warn", "ai_telemetry_write_failed", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
