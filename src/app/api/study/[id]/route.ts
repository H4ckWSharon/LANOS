import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { toStudyGuidePublic } from "@/lib/ai/orchestrator";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM study_guides WHERE id = ? AND student_id = ?")
      .get(id, auth.student.id) as Record<string, unknown> | undefined;

    if (!row) {
      return NextResponse.json({ error: "Study guide not found." }, { status: 404 });
    }

    return NextResponse.json({ guide: toStudyGuidePublic(row) });
  } catch (err) {
    return handleApiError("api_study_get", err);
  }
}
