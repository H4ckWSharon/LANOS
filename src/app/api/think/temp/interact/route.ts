import { NextResponse } from "next/server";
import { z } from "zod";
import { CentralOrchestrator } from "@/lib/ai/orchestrator";
import { OptionIdSchema } from "@/lib/ai/validators";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const TempInteractSchema = z.object({
  ephemeralToken: z.string().min(20),
  action: z.enum(["evaluate", "hint", "guided_walkthrough"]).default("evaluate"),
  selectedOption: OptionIdSchema.optional(),
  reasoning: z.string().trim().max(800).optional(),
});

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:think-temp-interact:${auth.student.id}`, 60, 600_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = TempInteractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid temporary chat interaction." },
        { status: 400 }
      );
    }

    const session = await CentralOrchestrator.evaluateTemporaryThinkInteraction(
      auth.student,
      parsed.data.ephemeralToken,
      {
        action: parsed.data.action,
        selectedOption: parsed.data.selectedOption,
        reasoning: parsed.data.reasoning,
      }
    );

    return NextResponse.json({ session });
  } catch (err) {
    return handleApiError("api_think_temp_interact", err);
  }
}
