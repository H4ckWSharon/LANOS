import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { buildStudentProfile, createSessionForStudent, verifyPassword } from "@/lib/auth";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";

export const runtime = "nodejs";

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const rl = enforceRateLimit("auth:login", 25, 60_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email and password." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT id, password_hash FROM students WHERE lower(email) = ?")
      .get(parsed.data.email.toLowerCase()) as
      | { id: string; password_hash: string }
      | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    await createSessionForStudent(row.id);
    const student = buildStudentProfile(row.id);
    return NextResponse.json({ student });
  } catch (err) {
    return handleApiError("api_auth_login", err);
  }
}
