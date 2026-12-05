import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { CentralOrchestrator, toThinkSessionPublic } from "@/lib/ai/orchestrator";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const CreateThinkSchema = z.object({
  input: z.string().trim().min(2, "Please enter a question, concept, or topic.").max(500),
});

export async function GET() {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const db = getDb();
    const rows = db
      .prepare(
        "SELECT * FROM think_sessions WHERE student_id = ? ORDER BY updated_at DESC LIMIT 30"
      )
      .all(auth.student.id) as Array<Record<string, unknown>>;

    return NextResponse.json({ sessions: rows.map(toThinkSessionPublic) });
  } catch (err) {
    return handleApiError("api_think_list", err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = enforceRateLimit(`ai:think:${auth.student.id}`, 30, 600_000);
    if (rl) return rl;

    const body = await req.json();
    const parsed = CreateThinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const session = await CentralOrchestrator.createThinkChallenge(
      auth.student,
      parsed.data.input
    );
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    return handleApiError("api_think_create", err);
  }
}
