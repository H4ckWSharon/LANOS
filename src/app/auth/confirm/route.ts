import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordAuthMetric } from "@/lib/logger";

function sanitizeNextPath(raw: string | null, type: EmailOtpType | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  if (type === "recovery") {
    return "/verify?type=reset";
  }
  return "/app?verified=1";
}

/**
 * Handles Supabase token_hash email verification & password recovery links.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = sanitizeNextPath(searchParams.get("next"), type);

  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";
  const resolvedOrigin = !isLocalEnv && forwardedHost ? `https://${forwardedHost}` : origin;

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });

    if (!error) {
      recordAuthMetric("verify_email", "success");
      return NextResponse.redirect(`${resolvedOrigin}${next}`);
    }

    recordAuthMetric("verify_email", "failure");
    return NextResponse.redirect(
      `${resolvedOrigin}/app?auth_error=${encodeURIComponent(error.message || "Verification link expired or invalid.")}`
    );
  }

  return NextResponse.redirect(
    `${resolvedOrigin}/app?auth_error=${encodeURIComponent("Invalid verification link.")}`
  );
}
