import { NextResponse } from "next/server";
import { z } from "zod";
import { CentralOrchestrator } from "@/lib/ai/orchestrator";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const TempThinkSchema = z.object({
  input: z.string().trim().min(2, "Please enter a question, concept, or topic.").max(500),
});

/**
 * TEMPORARY CHAT — Ephemeral 4-option LANOS thinking challenge.
 * Never persisted to Supabase think_sessions or History.
 * Hidden answer key stays strictly encrypted server-side inside ephemeralToken.
 */
export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:think-temp:${auth.student.id}`, 30, 600_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = TempThinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const session = await CentralOrchestrator.createTemporaryThinkChallenge(
      auth.student,
      parsed.data.input
    );
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    return handleApiError("api_think_temp_create", err);
  }
}
