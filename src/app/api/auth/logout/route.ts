import { NextResponse } from "next/server";
import { clearCurrentSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

export async function POST() {
  try {
    await clearCurrentSession();
    recordAuthMetric("logout", "success");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError("auth_logout", err);
  }
}
