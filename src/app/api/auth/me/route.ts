import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";
import { Agent10_PersonalisationProgress } from "@/lib/ai/agents";
import { handleApiError } from "@/lib/api-helpers";

export async function GET() {
  try {
    const student = await getCurrentStudent();
    if (!student) {
      return NextResponse.json({ student: null }, { status: 200 });
    }

    const learningContext = await Agent10_PersonalisationProgress.getLearningContext(student);
    return NextResponse.json({
      student,
      knowledgeGaps: learningContext.activeGaps,
      retentionIndicators: learningContext.retentionIndicators,
    });
  } catch (err) {
    return handleApiError("auth_me", err);
  }
}
