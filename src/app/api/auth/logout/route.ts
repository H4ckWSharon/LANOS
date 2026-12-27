import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordAuthMetric } from "@/lib/logger";
import { handleApiError } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
    recordAuthMetric("logout", "success");
    return NextResponse.json({ ok: true });
  } catch (err) {
    recordAuthMetric("logout", "failure");
    return handleApiError("auth_logout", err);
  }
}
