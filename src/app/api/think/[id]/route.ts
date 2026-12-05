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
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM think_sessions WHERE id = ? AND student_id = ?")
      .get(id, auth.student.id) as Record<string, unknown> | undefined;

    if (!row) {
      return NextResponse.json({ error: "Thinking session not found." }, { status: 404 });
    }

    return NextResponse.json({ session: toThinkSessionPublic(row) });
  } catch (err) {
    return handleApiError("api_think_get", err);
  }
}
