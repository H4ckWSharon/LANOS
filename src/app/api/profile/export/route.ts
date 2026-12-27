import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

/**
 * GDPR Data Portability Endpoint — exports ONLY the authenticated student's own records.
 */
export async function GET() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const supabase = await createClient();
    const id = auth.student.id;

    const [thinkRes, examsRes, studyRes, gapsRes] = await Promise.all([
      supabase
        .from("think_sessions")
        .select("id, topic, subject, question, attempts_count, solved, created_at")
        .eq("student_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("exams")
        .select(
          "id, exam_title, topic, subject, total_questions, status, score, percentage, started_at, submitted_at"
        )
        .eq("student_id", id)
        .order("started_at", { ascending: false }),
      supabase
        .from("study_guides")
        .select("id, title, topic, subject, difficulty_level, knowledge_check_passed, created_at")
        .eq("student_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("knowledge_gaps")
        .select("subject, topic, concept, gap_type, severity, mastery_score, resolved, last_seen_at")
        .eq("student_id", id)
        .order("last_seen_at", { ascending: false }),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      platform: "LANOS v3.0 (Supabase)",
      studentProfile: auth.student,
      thinkSessions: thinkRes.data ?? [],
      exams: examsRes.data ?? [],
      studyGuides: studyRes.data ?? [],
      knowledgeGaps: gapsRes.data ?? [],
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="lanos-student-data-${id.slice(0, 8)}.json"`,
      },
    });
  } catch (err) {
    return handleApiError("api_profile_export", err);
  }
}
