import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getBaseUrl } from "@/lib/auth";
import { sha256Hex } from "@/lib/crypto";
import { sendTransactionalEmail } from "@/lib/email";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";

export const runtime = "nodejs";

const RequestSchema = z.object({
  type: z.enum(["email", "consent"]),
  parentEmail: z.string().trim().email().max(120).optional(),
});

export async function POST(req: Request) {
  try {
    const auth = await requireStudent();
    if (auth.errorResponse) return auth.errorResponse;

    const limited = await enforceRateLimit(`verify-req:${auth.student.id}`, 8, 15 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    }

    const baseUrl = getBaseUrl(req);
    const supabase = await createClient();

    if (parsed.data.type === "email") {
      if (auth.student.emailVerified) {
        return NextResponse.json({ ok: true, alreadyVerified: true });
      }
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: auth.student.email,
        options: {
          emailRedirectTo: `${baseUrl}/auth/callback?next=/app`,
        },
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        delivered: true,
        message: "Verification email sent! Check your inbox and spam folder.",
      });
    }

    // Parental consent flow (under 16)
    if (auth.student.parentalConsentStatus === "not_required") {
      return NextResponse.json({ ok: true, alreadyVerified: true });
    }

    const targetEmail = (parsed.data.parentEmail || auth.student.parentEmail || "")
      .trim()
      .toLowerCase();
    if (!targetEmail) {
      return NextResponse.json(
        { error: "Please provide a parent or guardian email address first." },
        { status: 400 }
      );
    }

    if (parsed.data.parentEmail) {
      await supabase
        .from("students")
        .update({ parent_email: targetEmail })
        .eq("id", auth.student.id);
    }

    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();

    const { error: insertErr } = await supabase.from("parental_consent_tokens").insert({
      student_id: auth.student.id,
      token_hash: tokenHash,
      guardian_email: targetEmail,
      expires_at: expiresAt,
    });

    if (insertErr) {
      throw new Error(insertErr.message);
    }

    const consentUrl = `${baseUrl}/verify?type=consent&token=${encodeURIComponent(rawToken)}`;
    const sent = await sendTransactionalEmail({
      to: targetEmail,
      subject: `Parent/Guardian consent requested for ${auth.student.name} on LANOS AI`,
      title: "Approve your child's LANOS AI learning account",
      bodyHtml: `<p><strong>${auth.student.name}</strong> (Age ${auth.student.age}, ${auth.student.academicLevel}) requested your consent to learn on LANOS AI.</p><p>LANOS AI is a minor-safe independent thinking platform (no direct copy-paste answers, private profiles, GDPR compliant).</p>`,
      ctaLabel: "Review & Approve Account",
      ctaUrl: consentUrl,
      footnote: "This parental consent link expires in 72 hours.",
    });

    return NextResponse.json({
      ok: true,
      delivered: sent.delivered,
      verifyUrl: consentUrl,
    });
  } catch (err) {
    return handleApiError("auth_request_verification", err);
  }
}
