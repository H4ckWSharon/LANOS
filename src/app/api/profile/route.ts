import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { buildStudentProfile, clearCurrentSession } from "@/lib/auth";
import { handleApiError, requireStudent } from "@/lib/api-helpers";
import { deriveAgeGroup } from "@/lib/pedagogy";

export const runtime = "nodejs";

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  age: z.coerce.number().int().min(6).max(19).optional(),
  academicLevel: z.string().trim().min(2).max(60).optional(),
  board: z.string().trim().min(2).max(60).optional(),
  preferredLanguage: z.string().trim().min(2).max(60).optional(),
  parentEmail: z.string().trim().email().max(120).optional().or(z.literal("")),
  notificationsEnabled: z.boolean().optional(),
  difficultyLevel: z.enum(["foundation", "standard", "advanced"]).optional(),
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
    const sql = await getDb();

    const nextAge = d.age ?? auth.student.age;
    const nextAgeGroup = deriveAgeGroup(nextAge);
    const nextParentEmail =
      d.parentEmail !== undefined
        ? d.parentEmail.trim()
          ? d.parentEmail.trim().toLowerCase()
          : null
        : auth.student.parentEmail;

    // Never allow self-verifying parental consent via PATCH; only update status safely if age changes
    let nextConsentStatus = auth.student.parentalConsentStatus;
    let nextConsentVerified = auth.student.parentalConsentVerified;
    if (nextAge < 16 && nextConsentStatus === "not_required") {
      nextConsentStatus = "pending";
      nextConsentVerified = false;
    } else if (nextAge >= 16 && nextConsentStatus === "pending") {
      nextConsentStatus = "not_required";
      nextConsentVerified = true;
    }

    await sql`
      UPDATE students
      SET name = ${d.name ?? auth.student.name},
          age = ${nextAge},
          age_group = ${nextAgeGroup},
          academic_level = ${d.academicLevel ?? auth.student.academicLevel},
          board = ${d.board ?? auth.student.board},
          preferred_language = ${d.preferredLanguage ?? auth.student.preferredLanguage},
          parent_email = ${nextParentEmail},
          parental_consent_status = ${nextConsentStatus},
          parental_consent_verified = ${nextConsentVerified},
          notifications_enabled = ${d.notificationsEnabled ?? auth.student.notificationsEnabled},
          difficulty_level = ${d.difficultyLevel ?? auth.student.difficultyLevel},
          updated_at = NOW()
      WHERE id = ${auth.student.id}
    `;

    const updated = await buildStudentProfile(auth.student.id);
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

    const sql = await getDb();
    await clearCurrentSession();
    await sql`DELETE FROM students WHERE id = ${auth.student.id}`;
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError("api_profile_delete", err);
  }
}
