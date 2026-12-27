import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { loadExamSessionPublic } from "@/lib/ai/orchestrator";
import { OptionIdSchema } from "@/lib/ai/validators";
import { handleApiError, requireStudent } from "@/lib/api-helpers";
import { recordHistoryDeleteMetric } from "@/lib/logger";

export const runtime = "nodejs";

const SaveDraftSchema = z.object({
  answers: z.record(z.string(), OptionIdSchema),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const exam = await loadExamSessionPublic(id, auth.student.id);
    if (!exam) {
      return NextResponse.json({ error: "Examination not found." }, { status: 404 });
    }
    return NextResponse.json({ exam });
  } catch (err) {
    return handleApiError("api_exam_get", err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const parsed = SaveDraftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid answers draft." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("exams")
      .select("status")
      .eq("id", id)
      .eq("student_id", auth.student.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Examination not found." }, { status: 404 });
    }
    if (existing.status === "submitted") {
      return NextResponse.json({ error: "Exam already submitted." }, { status: 400 });
    }

    await supabase
      .from("exams")
      .update({ answers_json: parsed.data.answers })
      .eq("id", id)
      .eq("student_id", auth.student.id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError("api_exam_patch", err);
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
      .from("exams")
      .delete()
      .eq("id", id)
      .eq("student_id", auth.student.id)
      .select("id");

    if (error) {
      recordHistoryDeleteMetric("exam", "error");
      throw new Error(error.message);
    }

    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ error: "Examination not found." }, { status: 404 });
    }

    recordHistoryDeleteMetric("exam", "success");
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleApiError("api_exam_delete", err);
  }
}
