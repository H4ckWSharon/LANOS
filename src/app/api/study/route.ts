import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { CentralOrchestrator, toStudyGuidePublic } from "@/lib/ai/orchestrator";
import { Agent10_PersonalisationProgress } from "@/lib/ai/agents";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const CreateStudySchema = z.object({
  input: z.string().trim().min(2, "Please enter a topic, concept, or question to study.").max(500),
  sourceGapId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const sql = await getDb();
    const [rows, ctx] = await Promise.all([
      sql`
        SELECT * FROM study_guides
        WHERE student_id = ${auth.student.id}
        ORDER BY updated_at DESC
        LIMIT 40
      `,
      Agent10_PersonalisationProgress.getLearningContext(auth.student),
    ]);

    return NextResponse.json({
      guides: rows.map((r) => toStudyGuidePublic(r)),
      knowledgeGaps: ctx.activeGaps,
    });
  } catch (err) {
    return handleApiError("api_study_list", err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:study:${auth.student.id}`, 25, 600_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = CreateStudySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid study request." },
        { status: 400 }
      );
    }

    const guide = await CentralOrchestrator.generateStudyGuide(
      auth.student,
      parsed.data.input,
      parsed.data.sourceGapId
    );
    return NextResponse.json({ guide }, { status: 201 });
  } catch (err) {
    return handleApiError("api_study_create", err);
  }
}
