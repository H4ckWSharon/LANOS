import { NextResponse } from "next/server";
import { z } from "zod";
import { CentralOrchestrator } from "@/lib/ai/orchestrator";
import { OptionIdSchema } from "@/lib/ai/validators";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const InteractSchema = z.object({
  action: z.enum(["evaluate", "hint", "guided_walkthrough"]).default("evaluate"),
  selectedOption: OptionIdSchema.optional(),
  reasoning: z.string().trim().max(800).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:think-interact:${auth.student.id}`, 60, 600_000);
    if (rl) return rl;

    const { id } = await context.params;
    const body = await req.json();
    const parsed = InteractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid interaction payload." },
        { status: 400 }
      );
    }

    const session = await CentralOrchestrator.evaluateThinkInteraction(
      auth.student,
      id,
      parsed.data
    );
    return NextResponse.json({ session });
  } catch (err) {
    return handleApiError("api_think_interact", err);
  }
}
