import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { buildStudentProfile, createSessionForStudent, hashPassword } from "@/lib/auth";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";

export const runtime = "nodejs";

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(6).max(100),
  academicLevel: z.string().trim().min(2).max(40).default("Class 10"),
  board: z.string().trim().min(2).max(60).default("CBSE"),
  ageGroup: z.enum(["under_13", "13_to_15", "16_to_19"]).default("13_to_15"),
  parentalConsentVerified: z.boolean().default(false),
  preferredLanguage: z.string().trim().min(2).max(40).default("English"),
});

export async function POST(req: Request) {
  try {
    const rl = enforceRateLimit("auth:register", 15, 60_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.ageGroup === "under_13" && !data.parentalConsentVerified) {
      return NextResponse.json(
        {
          error:
            "Parental or guardian consent confirmation is required for students under 13 years of age.",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const emailLower = data.email.toLowerCase();
    const existing = db
      .prepare("SELECT id FROM students WHERE lower(email) = ?")
      .get(emailLower);

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in instead." },
        { status: 409 }
      );
    }

    const studentId = crypto.randomUUID();
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    db.prepare(
      `INSERT INTO students
        (id, name, email, password_hash, role, academic_level, board, age_group,
         parental_consent_verified, preferred_language, notifications_enabled, difficulty_level,
         streak_days, last_active_date, subjects_studied_json, topics_attempted_json, created_at)
       VALUES (?, ?, ?, ?, 'student', ?, ?, ?, ?, ?, 1, 'standard', 1, ?, '[]', '[]', ?)`
    ).run(
      studentId,
      data.name,
      emailLower,
      hashPassword(data.password),
      data.academicLevel,
      data.board,
      data.ageGroup,
      data.parentalConsentVerified || data.ageGroup !== "under_13" ? 1 : 0,
      data.preferredLanguage,
      todayStr,
      now.toISOString()
    );

    await createSessionForStudent(studentId);
    const student = buildStudentProfile(studentId);
    return NextResponse.json({ student }, { status: 201 });
  } catch (err) {
    return handleApiError("api_auth_register", err);
  }
}
