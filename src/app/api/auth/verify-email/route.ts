import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { consumeAuthToken } from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

const Schema = z.object({
  token: z.string().trim().min(16).max(200),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:verify-email:${ip}`, 20, 5 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification token." }, { status: 400 });
    }

    const consumed = await consumeAuthToken(parsed.data.token, "email_verify");
    if (!consumed) {
      recordAuthMetric("verify_email", "failure");
      return NextResponse.json(
        { error: "This verification link is invalid or has already expired." },
        { status: 400 }
      );
    }

    const sql = await getDb();
    await sql`
      UPDATE students
      SET email_verified = TRUE, email_verified_at = NOW(), updated_at = NOW()
      WHERE id = ${consumed.studentId}
    `;

    recordAuthMetric("verify_email", "success");
    return NextResponse.json({
      ok: true,
      message: "Email address verified successfully! Your LANOS profile is now secured.",
    });
  } catch (err) {
    return handleApiError("auth_verify_email", err);
  }
}
