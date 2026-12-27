import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { handleApiError, requireStudent } from "@/lib/api-helpers";
import { recordHistoryDeleteMetric } from "@/lib/logger";
import type { HistoryItem } from "@/lib/types";

export const runtime = "nodejs";

const DeleteHistorySchema = z.union([
  z.object({
    clearAll: z.literal(true),
    mode: z.enum(["all", "think", "exam", "study"]).default("all"),
  }),
  z.object({
    mode: z.enum(["think", "exam", "study"]),
    id: z.string().uuid("Invalid session ID."),
  }),
]);

export async function GET(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const supabase = await createClient();
    const sid = auth.student.id;

    const [thinksRes, examsRes, studiesRes] = await Promise.all([
      supabase
        .from("think_sessions")
        .select("id, topic, subject, academic_label, solved, attempts_count, created_at, updated_at")
        .eq("student_id", sid)
        .order("updated_at", { ascending: false })
        .limit(50),
      supabase
        .from("exams")
        .select(
          "id, exam_title, topic, subject, academic_label, total_questions, status, percentage, started_at, submitted_at"
        )
        .eq("student_id", sid)
        .order("started_at", { ascending: false })
        .limit(30),
      supabase
        .from("study_guides")
        .select("id, title, topic, subject, chapter_label, knowledge_check_passed, created_at, updated_at")
        .eq("student_id", sid)
        .order("updated_at", { ascending: false })
        .limit(30),
    ]);

    const items: HistoryItem[] = [
      ...(thinksRes.data ?? []).map((t) => ({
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
      ...(examsRes.data ?? []).map((e) => ({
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
      ...(studiesRes.data ?? []).map((s) => ({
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

export async function DELETE(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const parsed = DeleteHistorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid delete request." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const sid = auth.student.id;

    if ("clearAll" in parsed.data) {
      const target = parsed.data.mode;
      const tasks: PromiseLike<unknown>[] = [];
      if (target === "all" || target === "think") {
        tasks.push(supabase.from("think_sessions").delete().eq("student_id", sid));
      }
      if (target === "all" || target === "exam") {
        tasks.push(supabase.from("exams").delete().eq("student_id", sid));
      }
      if (target === "all" || target === "study") {
        tasks.push(supabase.from("study_guides").delete().eq("student_id", sid));
      }
      await Promise.all(tasks);
      recordHistoryDeleteMetric(target, "success");
      return NextResponse.json({ deleted: true, cleared: target });
    }

    const { mode, id } = parsed.data;
    const table =
      mode === "think" ? "think_sessions" : mode === "exam" ? "exams" : "study_guides";

    const { data: removed, error } = await supabase
      .from(table)
      .delete()
      .eq("id", id)
      .eq("student_id", sid)
      .select("id");

    if (error) {
      recordHistoryDeleteMetric(mode, "error");
      throw new Error(error.message);
    }

    if (!removed || removed.length === 0) {
      return NextResponse.json({ error: "History item not found." }, { status: 404 });
    }

    recordHistoryDeleteMetric(mode, "success");
    return NextResponse.json({ deleted: true, mode, id });
  } catch (err) {
    return handleApiError("api_history_delete", err);
  }
}
