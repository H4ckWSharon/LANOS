import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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

    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from("exams")
      .select(
        "id, exam_title, topic, subject, academic_label, total_questions, status, score, percentage, started_at, submitted_at"
      )
      .eq("student_id", auth.student.id)
      .order("started_at", { ascending: false })
      .limit(20);

    if (error) throw new Error(error.message);
    const list = rows ?? [];
    const activeRow = list.find((r) => r.status === "in_progress") ?? list[0];
    const activeExam = activeRow
      ? await loadExamSessionPublic(String(activeRow.id), auth.student.id)
      : null;

    return NextResponse.json({
      activeExam,
      exams: list.map((r) => ({
        id: String(r.id),
        exam_title: String(r.exam_title),
        topic: String(r.topic),
        subject: String(r.subject),
        academic_label: String(r.academic_label),
        total_questions: Number(r.total_questions),
        status: String(r.status),
        score: r.score !== null && r.score !== undefined ? Number(r.score) : null,
        percentage:
          r.percentage !== null && r.percentage !== undefined ? Number(r.percentage) : null,
        started_at: new Date(String(r.started_at)).toISOString(),
        submitted_at: r.submitted_at ? new Date(String(r.submitted_at)).toISOString() : null,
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

    const rl = await enforceRateLimit(`ai:exam:${auth.student.id}`, 15, 600_000);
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
