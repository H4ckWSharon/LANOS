import { NextResponse } from "next/server";
import {
  getCurrentTokenHash,
  listActiveSessions,
  revokeAllSessionsForStudent,
  revokeSessionById,
} from "@/lib/auth";
import { handleApiError, requireStudent } from "@/lib/api-helpers";

export async function GET() {
  try {
    const { student, errorResponse } = await requireStudent();
    if (errorResponse) return errorResponse;
    const sessions = await listActiveSessions(student.id);
    return NextResponse.json({ sessions });
  } catch (err) {
    return handleApiError("auth_sessions_list", err);
  }
}

export async function DELETE(req: Request) {
  try {
    const { student, errorResponse } = await requireStudent();
    if (errorResponse) return errorResponse;

    const url = new URL(req.url);
    const sessionId = url.searchParams.get("sessionId");

    if (sessionId) {
      const revoked = await revokeSessionById(student.id, sessionId);
      const sessions = await listActiveSessions(student.id);
      return NextResponse.json({ ok: revoked, sessions });
    }

    const currentHash = await getCurrentTokenHash();
    const revokedCount = await revokeAllSessionsForStudent(
      student.id,
      currentHash ?? undefined
    );
    const sessions = await listActiveSessions(student.id);
    return NextResponse.json({ ok: true, revokedCount, sessions });
  } catch (err) {
    return handleApiError("auth_sessions_delete", err);
  }
}
