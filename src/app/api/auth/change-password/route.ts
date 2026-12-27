import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { validatePasswordStrength } from "@/lib/auth";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

export const runtime = "nodejs";

const ChangePasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const limited = await enforceRateLimit(`change-pw:${auth.student.id}`, 8, 15 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = ChangePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a strong new password (at least 8 characters)." },
        { status: 400 }
      );
    }

    const pwError = validatePasswordStrength(parsed.data.newPassword);
    if (pwError) {
      return NextResponse.json({ error: pwError }, { status: 400 });
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (error) {
      recordAuthMetric("password_reset", "failure");
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    recordAuthMetric("password_reset", "success");
    return NextResponse.json({
      ok: true,
      message: "Password updated securely.",
    });
  } catch (err) {
    return handleApiError("auth_change_password", err);
  }
}
