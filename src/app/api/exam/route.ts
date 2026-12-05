import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { CentralOrchestrator, loadExamSessionPublic } from "@/lib/ai/orchestrator";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const CreateExamSchema = z.object({
  input: z.string().trim().min(2, "Please enter an exam topic, subject, or chapter.").max(400),
  questionCount: z.union([z.literal(10), z.literal(15), z.literal(20)]).default(10),
});

export async function GET() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, exam_title, topic, subject, academic_label, total_questions, status,
                score, percentage, started_at, submitted_at
         FROM exams WHERE student_id = ? ORDER BY started_at DESC LIMIT 20`
      )
      .all(auth.student.id) as Array<Record<string, unknown>>;

    // Prefer latest in-progress exam, else latest submitted exam
    const activeRow = rows.find((r) => r.status === "in_progress") ?? rows[0];
    const activeExam = activeRow
      ? loadExamSessionPublic(String(activeRow.id), auth.student.id)
      : null;

    return NextResponse.json({
      activeExam,
      exams: rows.map((r) => ({
        id: String(r.id),
        exam_title: String(r.exam_title),
        topic: String(r.topic),
        subject: String(r.subject),
        academic_label: String(r.academic_label),
        total_questions: Number(r.total_questions),
        status: String(r.status),
        score: r.score !== null ? Number(r.score) : null,
        percentage: r.percentage !== null ? Number(r.percentage) : null,
        started_at: String(r.started_at),
        submitted_at: r.submitted_at ? String(r.submitted_at) : null,
      })),
    });
  } catch (err) {
    return handleApiError("api_exam_list", err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = enforceRateLimit(`ai:exam:${auth.student.id}`, 15, 600_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = CreateExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid exam parameters." },
        { status: 400 }
      );
    }

    const exam = await CentralOrchestrator.generateExam(
      auth.student,
      parsed.data.input,
      parsed.data.questionCount
    );
    return NextResponse.json({ exam }, { status: 201 });
  } catch (err) {
    return handleApiError("api_exam_create", err);
  }
}
