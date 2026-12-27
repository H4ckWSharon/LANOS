import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildStudentProfile } from "@/lib/auth";
import { handleApiError, requireStudent } from "@/lib/api-helpers";
import { deriveAgeGroup } from "@/lib/pedagogy";
import { recordAuthMetric } from "@/lib/logger";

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
  onboardingCompleted: z.boolean().optional(),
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
    const supabase = await createClient();

    const nextAge = d.age ?? auth.student.age;
    const nextAgeGroup = deriveAgeGroup(nextAge);
    const nextParentEmail =
      d.parentEmail !== undefined
        ? d.parentEmail.trim()
          ? d.parentEmail.trim().toLowerCase()
          : null
        : auth.student.parentEmail;

    // Never allow self-verifying parental consent via PATCH; Postgres trigger also guards this
    let nextConsentStatus = auth.student.parentalConsentStatus;
    if (nextAge < 16 && nextConsentStatus === "not_required") {
      nextConsentStatus = "pending";
    } else if (nextAge >= 16 && nextConsentStatus === "pending") {
      nextConsentStatus = "not_required";
    }

    const { error: updErr } = await supabase
      .from("students")
      .update({
        name: d.name ?? auth.student.name,
        age: nextAge,
        age_group: nextAgeGroup,
        academic_level: d.academicLevel ?? auth.student.academicLevel,
        board: d.board ?? auth.student.board,
        preferred_language: d.preferredLanguage ?? auth.student.preferredLanguage,
        parent_email: nextParentEmail,
        parental_consent_status: nextConsentStatus,
        notifications_enabled: d.notificationsEnabled ?? auth.student.notificationsEnabled,
        difficulty_level: d.difficultyLevel ?? auth.student.difficultyLevel,
        onboarding_completed: d.onboardingCompleted ?? auth.student.onboardingCompleted,
      })
      .eq("id", auth.student.id);

    if (updErr) throw new Error(updErr.message);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const updated = user ? await buildStudentProfile(supabase, user) : auth.student;
    return NextResponse.json({ student: updated });
  } catch (err) {
    return handleApiError("api_profile_patch", err);
  }
}

export async function DELETE() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const supabase = await createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (session?.access_token && supabaseUrl && supabaseKey) {
      const res = await fetch(`${supabaseUrl}/functions/v1/lanos-delete-account`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        recordAuthMetric("delete_account", "failure");
        throw new Error(errData.error || "Could not permanently delete account.");
      }
    } else {
      // Fallback: delete student profile rows (cascades all learning records)
      await supabase.from("students").delete().eq("id", auth.student.id);
    }

    await supabase.auth.signOut();
    recordAuthMetric("delete_account", "success");
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError("api_profile_delete", err);
  }
}
