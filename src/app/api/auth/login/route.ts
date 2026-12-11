import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  buildStudentProfile,
  createSessionForStudent,
  recordFailedLogin,
  resetFailedLogin,
  verifyPassword,
} from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:login:${ip}`, 20, 5 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid email and password." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const emailLimit = await enforceRateLimit(`auth:login:email:${email}`, 12, 5 * 60_000);
    if (emailLimit) return emailLimit;

    const sql = await getDb();
    const rows = await sql`
      SELECT id, password_hash, locked_until
      FROM students
      WHERE email = ${email}
      LIMIT 1
    `;

    if (rows.length === 0) {
      recordAuthMetric("login", "failure");
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const row = rows[0];
    const studentId = String(row.id);

    if (row.locked_until && new Date(String(row.locked_until)).getTime() > Date.now()) {
      const waitMin = Math.max(
        1,
        Math.ceil((new Date(String(row.locked_until)).getTime() - Date.now()) / 60000)
      );
      recordAuthMetric("login", "locked");
      return NextResponse.json(
        {
          error: `Account temporarily locked after repeated failed sign-ins. Please try again in ${waitMin} minute(s) or reset your password.`,
        },
        { status: 423 }
      );
    }

    if (!verifyPassword(parsed.data.password, String(row.password_hash))) {
      const lockInfo = await recordFailedLogin(studentId);
      recordAuthMetric("login", lockInfo.lockedUntil ? "locked" : "failure");
      return NextResponse.json(
        {
          error: lockInfo.lockedUntil
            ? "Too many failed attempts. Account locked for 15 minutes for security."
            : "Invalid email or password.",
        },
        { status: lockInfo.lockedUntil ? 423 : 401 }
      );
    }

    await resetFailedLogin(studentId);
    await createSessionForStudent(studentId, {
      userAgent: req.headers.get("user-agent") || undefined,
      ip,
    });
    const student = await buildStudentProfile(studentId);
    recordAuthMetric("login", "success");

    return NextResponse.json({ student });
  } catch (err) {
    return handleApiError("auth_login", err);
  }
}
