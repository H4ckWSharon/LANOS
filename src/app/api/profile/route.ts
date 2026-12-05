import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { buildStudentProfile, clearCurrentSession } from "@/lib/auth";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  academicLevel: z.string().trim().min(2).max(40).optional(),
  board: z.string().trim().min(2).max(60).optional(),
  preferredLanguage: z.string().trim().min(2).max(40).optional(),
  notificationsEnabled: z.boolean().optional(),
  difficultyLevel: z.enum(["foundation", "standard", "advanced"]).optional(),
  parentalConsentVerified: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const parsed = UpdateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile fields." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    db.prepare(
      `UPDATE students
       SET name = COALESCE(?, name),
           academic_level = COALESCE(?, academic_level),
           board = COALESCE(?, board),
           preferred_language = COALESCE(?, preferred_language),
           notifications_enabled = COALESCE(?, notifications_enabled),
           difficulty_level = COALESCE(?, difficulty_level),
           parental_consent_verified = COALESCE(?, parental_consent_verified)
       WHERE id = ?`
    ).run(
      d.name ?? null,
      d.academicLevel ?? null,
      d.board ?? null,
      d.preferredLanguage ?? null,
      d.notificationsEnabled === undefined ? null : d.notificationsEnabled ? 1 : 0,
      d.difficultyLevel ?? null,
      d.parentalConsentVerified === undefined ? null : d.parentalConsentVerified ? 1 : 0,
      auth.student.id
    );

    const updated = buildStudentProfile(auth.student.id);
    return NextResponse.json({ student: updated });
  } catch (err) {
    return handleApiError("api_profile_patch", err);
  }
}

export async function DELETE() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    if (auth.student.email === "anjali@lanos.edu") {
      return NextResponse.json(
        { error: "The shared demo account cannot be deleted. Sign out or create a personal account." },
        { status: 400 }
      );
    }

    const db = getDb();
    db.prepare("DELETE FROM students WHERE id = ?").run(auth.student.id);
    await clearCurrentSession();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError("api_profile_delete", err);
  }
}
