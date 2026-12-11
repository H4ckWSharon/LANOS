import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { toThinkSessionPublic } from "@/lib/ai/orchestrator";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const sql = await getDb();
    const rows = await sql`
      SELECT * FROM think_sessions
      WHERE id = ${id} AND student_id = ${auth.student.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Thinking session not found." }, { status: 404 });
    }

    return NextResponse.json({ session: toThinkSessionPublic(rows[0]) });
  } catch (err) {
    return handleApiError("api_think_get", err);
  }
}
