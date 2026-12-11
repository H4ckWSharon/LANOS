import { NextResponse } from "next/server";
import { z } from "zod";
import { CentralOrchestrator } from "@/lib/ai/orchestrator";
import { OptionIdSchema } from "@/lib/ai/validators";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const SubmitExamSchema = z.object({
  answers: z.record(z.string(), OptionIdSchema).default({}),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:exam-submit:${auth.student.id}`, 20, 600_000);
    if (rl) return rl;

    const { id } = await context.params;
    const body = await req.json();
    const parsed = SubmitExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid exam submission payload." }, { status: 400 });
    }

    const exam = await CentralOrchestrator.submitExam(
      auth.student,
      id,
      parsed.data.answers
    );
    return NextResponse.json({ exam });
  } catch (err) {
    return handleApiError("api_exam_submit", err);
  }
}
