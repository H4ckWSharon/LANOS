import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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

    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from("think_sessions")
      .select("*")
      .eq("student_id", auth.student.id)
      .order("updated_at", { ascending: false })
      .limit(30);

    if (error) throw new Error(error.message);

    return NextResponse.json({
      sessions: (rows ?? []).map((r) => toThinkSessionPublic(r as Record<string, unknown>)),
    });
  } catch (err) {
    return handleApiError("api_think_list", err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = await enforceRateLimit(`ai:think:${auth.student.id}`, 30, 600_000);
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
