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

    const sql = await getDb();
    const existing = await sql`
      SELECT status FROM exams WHERE id = ${id} AND student_id = ${auth.student.id} LIMIT 1
    `;

    if (existing.length === 0) {
      return NextResponse.json({ error: "Examination not found." }, { status: 404 });
    }
    if (existing[0].status === "submitted") {
      return NextResponse.json({ error: "Exam already submitted." }, { status: 400 });
    }

    await sql`
      UPDATE exams
      SET answers_json = ${JSON.stringify(parsed.data.answers)}::jsonb
      WHERE id = ${id} AND student_id = ${auth.student.id}
    `;

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError("api_exam_patch", err);
  }
}
