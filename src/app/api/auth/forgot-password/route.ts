import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { createAuthToken, getBaseUrl } from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { sendTransactionalEmail } from "@/lib/email";
import { recordAuthMetric } from "@/lib/logger";

const Schema = z.object({
  email: z.string().trim().email().max(120),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:forgot:${ip}`, 8, 15 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const sql = await getDb();
    const rows = await sql`
      SELECT id, name FROM students WHERE email = ${email} LIMIT 1
    `;

    let devPreviewUrl: string | undefined;

    if (rows.length > 0) {
      const studentId = String(rows[0].id);
      const name = String(rows[0].name);
      const token = await createAuthToken({
        studentId,
        tokenType: "password_reset",
        targetEmail: email,
        ttlHours: 1,
      });

      const resetUrl = `${getBaseUrl(req)}/verify?type=reset&token=${encodeURIComponent(token)}`;
      const res = await sendTransactionalEmail({
        to: email,
        subject: "Reset your LANOS AI password",
        title: "Password Reset Request",
        bodyHtml: `<p>Hello ${name}, click the button below within 1 hour to set a new password for your LANOS learning account.</p>`,
        ctaLabel: "Reset Password",
        ctaUrl: resetUrl,
        footnote: "If you did not request a password reset, you can safely ignore this email.",
      });

      // Security: NEVER leak password reset links in production HTTP responses!
      if (!res.delivered && process.env.NODE_ENV !== "production") {
        devPreviewUrl = resetUrl;
      }
      recordAuthMetric("password_reset", "success");
    }

    // Always return identical non-enumerating message regardless of whether account exists
    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email address, a password reset link has been sent.",
      ...(devPreviewUrl ? { devPreviewUrl } : {}),
    });
  } catch (err) {
    return handleApiError("auth_forgot_password", err);
  }
}
