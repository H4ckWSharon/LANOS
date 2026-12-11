import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  getCurrentTokenHash,
  hashPassword,
  revokeAllSessionsForStudent,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/auth";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

const Schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  try {
    const { student, errorResponse } = await requireStudent();
    if (errorResponse) return errorResponse;

    const limited = await enforceRateLimit(`auth:change-pw:${student.id}`, 8, 15 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please fill in current and new passwords." }, { status: 400 });
    }

    const pwErr = validatePasswordStrength(parsed.data.newPassword);
    if (pwErr) {
      return NextResponse.json({ error: pwErr }, { status: 400 });
    }

    const sql = await getDb();
    const rows = await sql`
      SELECT password_hash FROM students WHERE id = ${student.id} LIMIT 1
    `;
    if (rows.length === 0 || !verifyPassword(parsed.data.currentPassword, String(rows[0].password_hash))) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }

    await sql`
      UPDATE students
      SET password_hash = ${hashPassword(parsed.data.newPassword)}, updated_at = NOW()
      WHERE id = ${student.id}
    `;

    const currentHash = await getCurrentTokenHash();
    await revokeAllSessionsForStudent(student.id, currentHash ?? undefined);

    return NextResponse.json({
      ok: true,
      message: "Password updated and other devices signed out.",
    });
  } catch (err) {
    return handleApiError("auth_change_password", err);
  }
}
