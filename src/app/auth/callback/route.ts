import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordAuthMetric } from "@/lib/logger";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/app";
  }
  return raw;
}

/**
 * Handles PKCE code exchange for:
 * - Google OAuth sign-up / sign-in
 * - Email signup verification links
 * - Password reset links
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNextPath(searchParams.get("next"));
  const oauthError = searchParams.get("error_description") || searchParams.get("error");

  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";
  const resolvedOrigin = !isLocalEnv && forwardedHost ? `https://${forwardedHost}` : origin;

  if (oauthError) {
    recordAuthMetric("login", "failure");
    return NextResponse.redirect(
      `${resolvedOrigin}/app?auth_error=${encodeURIComponent(oauthError)}`
    );
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data?.user) {
      const provider = data.user.app_metadata?.provider || "email";
      recordAuthMetric(provider === "google" ? "google_oauth" : "verify_email", "success");
      return NextResponse.redirect(`${resolvedOrigin}${next}`);
    }

    recordAuthMetric("login", "failure");
    const msg = error?.message || "Could not complete sign-in. Please try again.";
    return NextResponse.redirect(
      `${resolvedOrigin}/app?auth_error=${encodeURIComponent(msg)}`
    );
  }

  return NextResponse.redirect(
    `${resolvedOrigin}/app?auth_error=${encodeURIComponent("Missing authentication code. Please sign in again.")}`
  );
}
