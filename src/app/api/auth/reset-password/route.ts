import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  consumeAuthToken,
  hashPassword,
  resetFailedLogin,
  revokeAllSessionsForStudent,
  validatePasswordStrength,
} from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

const Schema = z.object({
  token: z.string().trim().min(16).max(200),
  newPassword: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:reset:${ip}`, 10, 10 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid password reset request." }, { status: 400 });
    }

    const pwErr = validatePasswordStrength(parsed.data.newPassword);
    if (pwErr) {
      return NextResponse.json({ error: pwErr }, { status: 400 });
    }

    const consumed = await consumeAuthToken(parsed.data.token, "password_reset");
    if (!consumed) {
      recordAuthMetric("password_reset", "failure");
      return NextResponse.json(
        { error: "This password reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    const sql = await getDb();
    await sql`
      UPDATE students
      SET password_hash = ${hashPassword(parsed.data.newPassword)}, updated_at = NOW()
      WHERE id = ${consumed.studentId}
    `;

    await resetFailedLogin(consumed.studentId);
    // Revoke all active sessions after password reset
    await revokeAllSessionsForStudent(consumed.studentId);
    recordAuthMetric("password_reset", "success");

    return NextResponse.json({
      ok: true,
      message: "Password updated successfully. Please sign in with your new password.",
    });
  } catch (err) {
    return handleApiError("auth_reset_password", err);
  }
}
