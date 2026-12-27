import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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

    const supabase = await createClient();
    const [guidesRes, ctx] = await Promise.all([
      supabase
        .from("study_guides")
        .select("*")
        .eq("student_id", auth.student.id)
        .order("updated_at", { ascending: false })
        .limit(40),
      Agent10_PersonalisationProgress.getLearningContext(auth.student),
    ]);

    if (guidesRes.error) throw new Error(guidesRes.error.message);

    return NextResponse.json({
      guides: (guidesRes.data ?? []).map((r) =>
        toStudyGuidePublic(r as Record<string, unknown>)
      ),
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
