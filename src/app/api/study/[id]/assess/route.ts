import { NextResponse } from "next/server";
import { z } from "zod";
import { CentralOrchestrator } from "@/lib/ai/orchestrator";
import { OptionIdSchema } from "@/lib/ai/validators";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const AssessSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("self_assessment"),
    response: z.string().trim().min(10, "Write at least a sentence in your own words.").max(1500),
  }),
  z.object({
    type: z.literal("knowledge_check"),
    selectedOption: OptionIdSchema,
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:study-assess:${auth.student.id}`, 45, 600_000);
    if (rl) return rl;

    const { id } = await context.params;
    const body = await req.json();
    const parsed = AssessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid assessment input." },
        { status: 400 }
      );
    }

    if (parsed.data.type === "self_assessment") {
      const guide = await CentralOrchestrator.evaluateStudySelfAssessment(
        auth.student,
        id,
        parsed.data.response
      );
      return NextResponse.json({ guide });
    }

    const result = await CentralOrchestrator.evaluateStudyKnowledgeCheck(
      auth.student,
      id,
      parsed.data.selectedOption
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError("api_study_assess", err);
  }
}
