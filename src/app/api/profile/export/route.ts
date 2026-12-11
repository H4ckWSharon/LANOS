import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

/**
 * GDPR Data Portability Endpoint — exports ONLY the authenticated student's own records.
 */
export async function GET() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const sql = await getDb();
    const id = auth.student.id;

    const [thinkSessions, exams, studyGuides, knowledgeGaps] = await Promise.all([
      sql`
        SELECT id, topic, subject, question, attempts_count, solved, created_at
        FROM think_sessions WHERE student_id = ${id} ORDER BY created_at DESC
      `,
      sql`
        SELECT id, exam_title, topic, subject, total_questions, status, score, percentage, started_at, submitted_at
        FROM exams WHERE student_id = ${id} ORDER BY started_at DESC
      `,
      sql`
        SELECT id, title, topic, subject, difficulty_level, knowledge_check_passed, created_at
        FROM study_guides WHERE student_id = ${id} ORDER BY created_at DESC
      `,
      sql`
        SELECT subject, topic, concept, gap_type, severity, mastery_score, resolved, last_seen_at
        FROM knowledge_gaps WHERE student_id = ${id} ORDER BY last_seen_at DESC
      `,
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      platform: "LANOS v2.0",
      studentProfile: auth.student,
      thinkSessions,
      exams,
      studyGuides,
      knowledgeGaps,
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
