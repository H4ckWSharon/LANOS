import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toStudyGuidePublic } from "@/lib/ai/orchestrator";
import { handleApiError, requireStudent } from "@/lib/api-helpers";
import { recordHistoryDeleteMetric } from "@/lib/logger";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const supabase = await createClient();
    const { data: row } = await supabase
      .from("study_guides")
      .select("*")
      .eq("id", id)
      .eq("student_id", auth.student.id)
      .maybeSingle();

    if (!row) {
      return NextResponse.json({ error: "Study guide not found." }, { status: 404 });
    }

    return NextResponse.json({ guide: toStudyGuidePublic(row as Record<string, unknown>) });
  } catch (err) {
    return handleApiError("api_study_get", err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const supabase = await createClient();
    const { data: deleted, error } = await supabase
      .from("study_guides")
      .delete()
      .eq("id", id)
      .eq("student_id", auth.student.id)
      .select("id");

    if (error) {
      recordHistoryDeleteMetric("study", "error");
      throw new Error(error.message);
    }

    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ error: "Study guide not found." }, { status: 404 });
    }

    recordHistoryDeleteMetric("study", "success");
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleApiError("api_study_delete", err);
  }
}
