import { NextResponse } from "next/server";
import { z } from "zod";
import { CentralOrchestrator } from "@/lib/ai/orchestrator";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const AdaptSchema = z.object({
  direction: z.enum(["simplify", "deepen"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:study-adapt:${auth.student.id}`, 30, 600_000);
    if (rl) return rl;

    const { id } = await context.params;
    const body = await req.json();
    const parsed = AdaptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid adaptation direction." }, { status: 400 });
    }

    const result = await CentralOrchestrator.adaptStudyGuide(
      auth.student,
      id,
      parsed.data.direction
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError("api_study_adapt", err);
  }
}
