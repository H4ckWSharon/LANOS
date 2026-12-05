import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { loadExamSessionPublic } from "@/lib/ai/orchestrator";
import { OptionIdSchema } from "@/lib/ai/validators";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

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
    const exam = loadExamSessionPublic(id, auth.student.id);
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

    const db = getDb();
    const existing = db
      .prepare("SELECT status FROM exams WHERE id = ? AND student_id = ?")
      .get(id, auth.student.id) as { status: string } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Examination not found." }, { status: 404 });
    }
    if (existing.status === "submitted") {
      return NextResponse.json({ error: "Exam already submitted." }, { status: 400 });
    }

    db.prepare("UPDATE exams SET answers_json = ? WHERE id = ? AND student_id = ?").run(
      JSON.stringify(parsed.data.answers),
      id,
      auth.student.id
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError("api_exam_patch", err);
  }
}
