import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildStudentProfile, createSessionForStudent } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function POST() {
  try {
    const db = getDb();
    const demo = db
      .prepare("SELECT id FROM students WHERE email = ?")
      .get("anjali@lanos.edu") as { id: string } | undefined;

    if (!demo) {
      return NextResponse.json({ error: "Demo profile unavailable." }, { status: 404 });
    }

    await createSessionForStudent(demo.id);
    const student = buildStudentProfile(demo.id);
    return NextResponse.json({ student });
  } catch (err) {
    return handleApiError("api_auth_demo", err);
  }
}
