import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";
import { Agent10_PersonalisationProgress } from "@/lib/ai/agents";
import { handleApiError } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function GET() {
  try {
    const student = await getCurrentStudent();
    if (!student) {
      return NextResponse.json({ student: null, knowledgeGaps: [], retentionIndicators: [] });
    }

    const ctx = Agent10_PersonalisationProgress.getLearningContext(student);
    return NextResponse.json({
      student,
      knowledgeGaps: ctx.activeGaps,
      retentionIndicators: ctx.retentionIndicators,
      recommendedDifficulty: ctx.recommendedDifficulty,
    });
  } catch (err) {
    return handleApiError("api_auth_me", err);
  }
}
