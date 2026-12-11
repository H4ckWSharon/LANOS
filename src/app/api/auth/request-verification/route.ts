import { NextResponse } from "next/server";
import { z } from "zod";
import { createAuthToken, getBaseUrl } from "@/lib/auth";
import { enforceRateLimit, handleApiError, requireStudent } from "@/lib/api-helpers";
import { sendTransactionalEmail } from "@/lib/email";

const Schema = z.object({
  type: z.enum(["email", "consent"]),
});

export async function POST(req: Request) {
  try {
    const { student, errorResponse } = await requireStudent();
    if (errorResponse) return errorResponse;

    const limited = await enforceRateLimit(`auth:req-verify:${student.id}`, 6, 10 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    }

    const baseUrl = getBaseUrl(req);

    if (parsed.data.type === "email") {
      if (student.emailVerified) {
        return NextResponse.json({ ok: true, alreadyVerified: true });
      }
      const token = await createAuthToken({
        studentId: student.id,
        tokenType: "email_verify",
        targetEmail: student.email,
        ttlHours: 48,
      });
      const url = `${baseUrl}/verify?type=email&token=${encodeURIComponent(token)}`;
      const res = await sendTransactionalEmail({
        to: student.email,
        subject: "Verify your LANOS AI email address",
        title: `Verify your email, ${student.name}`,
        bodyHtml: "<p>Click below to verify your email address for your LANOS learning account.</p>",
        ctaLabel: "Verify Email",
        ctaUrl: url,
        footnote: "This link expires in 48 hours.",
      });
      return NextResponse.json({
        ok: true,
        delivered: res.delivered,
        verifyUrl: res.delivered ? null : url,
      });
    }

    // Parental consent link regeneration
    if (!student.parentEmail) {
      return NextResponse.json(
        { error: "Please save a parent or guardian email in your profile first." },
        { status: 400 }
      );
    }

    const token = await createAuthToken({
      studentId: student.id,
      tokenType: "parental_consent",
      targetEmail: student.parentEmail,
      ttlHours: 168,
    });
    const url = `${baseUrl}/verify?type=consent&token=${encodeURIComponent(token)}`;
    const res = await sendTransactionalEmail({
      to: student.parentEmail,
      subject: `Parental Consent Request — ${student.name} on LANOS AI`,
      title: "Parent / Guardian Approval Required",
      bodyHtml: `<p><strong>${student.name}</strong> (age ${student.age}) requested your consent to use LANOS AI.</p>`,
      ctaLabel: "Review & Approve Consent",
      ctaUrl: url,
      footnote: "This link expires in 7 days.",
    });

    return NextResponse.json({
      ok: true,
      delivered: res.delivered,
      verifyUrl: url, // Safe to show to the authenticated minor/family so parent can open on their device
    });
  } catch (err) {
    return handleApiError("auth_request_verification", err);
  }
}
