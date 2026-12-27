import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const FeedbackSchema = z.object({
  category: z.enum(["general", "bug", "feature", "content"]).default("general"),
  message: z
    .string()
    .trim()
    .min(5, "Please share a few words of feedback.")
    .max(2000, "Feedback must be under 2,000 characters."),
});

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`feedback:${auth.student.id}`, 10, 15 * 60_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = FeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid feedback." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { error } = await supabase.from("feedback_entries").insert({
      student_id: auth.student.id,
      category: parsed.data.category,
      message: parsed.data.message,
    });

    if (error) throw new Error(error.message);

    return NextResponse.json(
      { ok: true, message: "Thank you! Your feedback was saved for the LANOS team." },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError("api_feedback_post", err);
  }
}
