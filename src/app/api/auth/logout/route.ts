import { NextResponse } from "next/server";
import { clearCurrentSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function POST() {
  try {
    await clearCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError("api_auth_logout", err);
  }
}
