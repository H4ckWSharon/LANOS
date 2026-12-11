import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { consumeAuthToken, inspectAuthToken } from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

const Schema = z.object({
  token: z.string().trim().min(16).max(200),
  guardianName: z.string().trim().min(2).max(80).optional(),
  approved: z.boolean().default(true),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token") || "";
    if (token.length < 16) {
      return NextResponse.json({ error: "Invalid consent link." }, { status: 400 });
    }

    const info = await inspectAuthToken(token, "parental_consent");
    if (!info) {
      return NextResponse.json(
        { error: "This parental consent link is invalid or has expired." },
        { status: 404 }
      );
    }

    const sql = await getDb();
    const rows = await sql`
      SELECT name, age, academic_level, board
      FROM students
      WHERE id = ${info.studentId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: "Student record not found." }, { status: 404 });
    }

    // Minimal privacy-respecting preview (first name only, never exposes full learning data)
    const firstName = String(rows[0].name).trim().split(/\s+/)[0] || "Student";
    return NextResponse.json({
      valid: true,
      studentFirstName: firstName,
      age: Number(rows[0].age),
      academicLevel: String(rows[0].academic_level),
      board: String(rows[0].board),
      guardianEmail: info.targetEmail,
    });
  } catch (err) {
    return handleApiError("auth_verify_consent_get", err);
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:verify-consent:${ip}`, 20, 5 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success || !parsed.data.approved) {
      return NextResponse.json(
        { error: "Explicit parent/guardian confirmation is required." },
        { status: 400 }
      );
    }

    const consumed = await consumeAuthToken(parsed.data.token, "parental_consent");
    if (!consumed) {
      recordAuthMetric("verify_consent", "failure");
      return NextResponse.json(
        { error: "This parental consent link is invalid or has already been used." },
        { status: 400 }
      );
    }

    const sql = await getDb();
    await sql`
      UPDATE students
      SET parental_consent_status = 'verified',
          parental_consent_verified = TRUE,
          parental_consent_verified_at = NOW(),
          updated_at = NOW()
      WHERE id = ${consumed.studentId}
    `;

    recordAuthMetric("verify_consent", "success");
    return NextResponse.json({
      ok: true,
      message: "Parental/guardian consent verified. Thank you for approving safe learning on LANOS AI.",
    });
  } catch (err) {
    return handleApiError("auth_verify_consent_post", err);
  }
}
