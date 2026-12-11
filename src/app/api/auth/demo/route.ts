import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildStudentProfile, createSessionForStudent } from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:demo:${ip}`, 30, 5 * 60_000);
    if (limited) return limited;

    const sql = await getDb();
    const rows = await sql`
      SELECT id FROM students WHERE email = 'anjali@lanos.edu' LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Demo student profile unavailable." }, { status: 500 });
    }

    const studentId = String(rows[0].id);
    await createSessionForStudent(studentId, {
      userAgent: req.headers.get("user-agent") || undefined,
      ip,
    });
    const student = await buildStudentProfile(studentId);
    recordAuthMetric("demo", "success");

    return NextResponse.json({ student });
  } catch (err) {
    return handleApiError("auth_demo", err);
  }
}
