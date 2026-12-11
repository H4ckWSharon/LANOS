import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { handleApiError, requireStudent } from "@/lib/api-helpers";
import type { HistoryItem } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const sql = await getDb();
    const sid = auth.student.id;

    const [thinks, exams, studies] = await Promise.all([
      sql`
        SELECT id, topic, subject, academic_label, solved, attempts_count, created_at, updated_at
        FROM think_sessions WHERE student_id = ${sid} ORDER BY updated_at DESC LIMIT 50
      `,
      sql`
        SELECT id, exam_title, topic, subject, academic_label, total_questions, status, percentage, started_at, submitted_at
        FROM exams WHERE student_id = ${sid} ORDER BY started_at DESC LIMIT 30
      `,
      sql`
        SELECT id, title, topic, subject, chapter_label, knowledge_check_passed, created_at, updated_at
        FROM study_guides WHERE student_id = ${sid} ORDER BY updated_at DESC LIMIT 30
      `,
    ]);

    const items: HistoryItem[] = [
      ...thinks.map((t) => ({
        id: String(t.id),
        mode: "think" as const,
        title: String(t.topic),
        subject: String(t.subject),
        academicLabel: String(t.academic_label),
        subtitle: `${String(t.academic_label)} · Think`,
        badge: Boolean(t.solved) ? "Mastered" : "Thinking",
        createdAt: new Date(String(t.created_at)).toISOString(),
        updatedAt: new Date(String(t.updated_at)).toISOString(),
      })),
      ...exams.map((e) => ({
        id: String(e.id),
        mode: "exam" as const,
        title: String(e.exam_title),
        subject: String(e.subject),
        academicLabel: String(e.academic_label),
        subtitle: `${String(e.academic_label)} · ${Number(e.total_questions)}Q Exam`,
        badge:
          e.status === "submitted" ? `${Math.round(Number(e.percentage || 0))}%` : "In Progress",
        createdAt: new Date(String(e.started_at)).toISOString(),
        updatedAt: new Date(String(e.submitted_at || e.started_at)).toISOString(),
      })),
      ...studies.map((s) => ({
        id: String(s.id),
        mode: "study" as const,
        title: String(s.title),
        subject: String(s.subject),
        academicLabel: `${auth.student.academicLevel} · ${String(s.subject)}`,
        subtitle: `${String(s.chapter_label)} · Study`,
        badge: Boolean(s.knowledge_check_passed) ? "Completed" : "Guided",
        createdAt: new Date(String(s.created_at)).toISOString(),
        updatedAt: new Date(String(s.updated_at)).toISOString(),
      })),
    ];

    const filtered = q
      ? items.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.subject.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q) ||
            item.mode.includes(q)
        )
      : items;

    filtered.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    return NextResponse.json({ items: filtered });
  } catch (err) {
    return handleApiError("api_history_get", err);
  }
}
