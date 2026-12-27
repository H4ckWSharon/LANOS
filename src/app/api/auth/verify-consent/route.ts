import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordAuthMetric } from "@/lib/logger";

export const runtime = "nodejs";

const ApproveSchema = z.object({
  token: z.string().trim().min(20).max(200),
  guardianName: z.string().trim().min(2).max(80).optional(),
  approved: z.boolean().default(true),
});

async function callConsentEdgeFunction(payload: { action: "inspect" | "approve"; token: string }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase URL/key not configured.");
  }
  const res = await fetch(`${url}/functions/v1/lanos-parental-consent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: key,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`verify-consent-get:${ip}`, 30, 15 * 60_000);
    if (limited) return limited;

    const { searchParams } = new URL(req.url);
    const token = (searchParams.get("token") || "").trim();
    if (token.length < 20) {
      return NextResponse.json({ error: "Missing consent token." }, { status: 400 });
    }

    const result = await callConsentEdgeFunction({ action: "inspect", token });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.data.error || "Consent link is invalid or expired." },
        { status: result.status }
      );
    }

    return NextResponse.json(result.data);
  } catch (err) {
    return handleApiError("auth_verify_consent_get", err);
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`verify-consent-post:${ip}`, 20, 15 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = ApproveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid consent approval request." }, { status: 400 });
    }

    if (!parsed.data.approved) {
      return NextResponse.json({
        ok: true,
        approved: false,
        message: "Consent was not granted.",
      });
    }

    const result = await callConsentEdgeFunction({
      action: "approve",
      token: parsed.data.token,
    });

    if (!result.ok) {
      recordAuthMetric("verify_consent", "failure");
      return NextResponse.json(
        { error: result.data.error || "Consent link is invalid or already used." },
        { status: result.status }
      );
    }

    recordAuthMetric("verify_consent", "success");
    return NextResponse.json({
      ok: true,
      approved: true,
      message:
        result.data.message ||
        "Parental / guardian consent recorded. Thank you for keeping learning safe on LANOS AI.",
    });
  } catch (err) {
    return handleApiError("auth_verify_consent_post", err);
  }
}
