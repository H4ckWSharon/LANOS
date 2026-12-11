import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  buildStudentProfile,
  createAuthToken,
  createSessionForStudent,
  getBaseUrl,
  hashPassword,
  validatePasswordStrength,
} from "@/lib/auth";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { sendTransactionalEmail } from "@/lib/email";
import { recordAuthMetric } from "@/lib/logger";
import { deriveAgeGroup } from "@/lib/pedagogy";

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Please enter a valid email address.").max(120),
  password: z.string().min(8, "Password must be at least 8 characters.").max(100),
  age: z.coerce.number().int().min(6, "LANOS supports students aged 6 to 19.").max(19, "LANOS is designed for students under 20."),
  academicLevel: z.string().trim().min(2).max(60).default("Class 10 / Klasse 10"),
  board: z.string().trim().min(2).max(60).default("CBSE"),
  preferredLanguage: z.string().trim().min(2).max(60).default("Auto"),
  parentEmail: z.string().trim().email().max(120).optional().or(z.literal("")),
  parentalConsentAccepted: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`auth:register:${ip}`, 12, 10 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
        { status: 400 }
      );
    }

    const {
      name,
      email,
      password,
      age,
      academicLevel,
      board,
      preferredLanguage,
      parentEmail,
      parentalConsentAccepted,
    } = parsed.data;

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      return NextResponse.json({ error: pwError }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase();
    const normalizedParentEmail = parentEmail ? parentEmail.toLowerCase() : null;
    const requiresParentalConsent = age < 16; // GDPR Art. 8 (Germany 16) + COPPA (<13)

    if (requiresParentalConsent) {
      if (!normalizedParentEmail) {
        return NextResponse.json(
          {
            error:
              "For students under 16, a parent or guardian email is required for verifiable minor-safety consent.",
          },
          { status: 400 }
        );
      }
      if (normalizedParentEmail === normalizedEmail) {
        return NextResponse.json(
          { error: "Parent/guardian email must be different from the student's email." },
          { status: 400 }
        );
      }
      if (!parentalConsentAccepted) {
        return NextResponse.json(
          { error: "Please confirm that a parent or guardian is aware of this registration." },
          { status: 400 }
        );
      }
    }

    const sql = await getDb();
    const existing = await sql`SELECT id FROM students WHERE email = ${normalizedEmail} LIMIT 1`;
    if (existing.length > 0) {
      recordAuthMetric("register", "failure");
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in instead." },
        { status: 409 }
      );
    }

    const studentId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const ageGroup = deriveAgeGroup(age);
    const consentStatus = requiresParentalConsent ? "pending" : "not_required";

    await sql`
      INSERT INTO students
        (id, name, email, password_hash, role, age, academic_level, board, age_group,
         email_verified, parent_email, parental_consent_status, parental_consent_verified,
         preferred_language, notifications_enabled, difficulty_level, streak_days, last_active_date,
         subjects_studied_json, topics_attempted_json, created_at, updated_at)
      VALUES (
        ${studentId},
        ${name},
        ${normalizedEmail},
        ${hashPassword(password)},
        'student',
        ${age},
        ${academicLevel},
        ${board},
        ${ageGroup},
        FALSE,
        ${normalizedParentEmail},
        ${consentStatus},
        ${!requiresParentalConsent},
        ${preferredLanguage},
        TRUE,
        'standard',
        1,
        ${todayStr},
        '[]'::jsonb,
        '[]'::jsonb,
        ${nowIso},
        ${nowIso}
      )
    `;

    const baseUrl = getBaseUrl(req);
    const emailToken = await createAuthToken({
      studentId,
      tokenType: "email_verify",
      targetEmail: normalizedEmail,
      ttlHours: 48,
    });
    const emailVerifyUrl = `${baseUrl}/verify?type=email&token=${encodeURIComponent(emailToken)}`;

    const emailRes = await sendTransactionalEmail({
      to: normalizedEmail,
      subject: "Verify your LANOS AI learning account",
      title: `Welcome to LANOS, ${name}`,
      bodyHtml: `<p>Confirm your email address to secure your personal LANOS learning profile (${academicLevel}, Age ${age}).</p>`,
      ctaLabel: "Verify Email Address",
      ctaUrl: emailVerifyUrl,
      footnote: "If you did not create a LANOS account, you can safely ignore this message.",
    });

    let parentalConsentUrl: string | null = null;
    let consentEmailDelivered = false;
    if (requiresParentalConsent && normalizedParentEmail) {
      const consentToken = await createAuthToken({
        studentId,
        tokenType: "parental_consent",
        targetEmail: normalizedParentEmail,
        ttlHours: 168, // 7 days
      });
      parentalConsentUrl = `${baseUrl}/verify?type=consent&token=${encodeURIComponent(consentToken)}`;
      const consentRes = await sendTransactionalEmail({
        to: normalizedParentEmail,
        subject: `Parental Consent Request — ${name} on LANOS AI`,
        title: "Parent / Guardian Approval Required",
        bodyHtml: `<p><strong>${name}</strong> (age ${age}, ${academicLevel}) has created a learning account on LANOS AI — an independent thinking platform built for students under 20.</p><p>Under European GDPR Art. 8 and minor-safety standards, please review and approve this learning profile.</p>`,
        ctaLabel: "Review & Approve Consent",
        ctaUrl: parentalConsentUrl,
        footnote: "No student records are ever shared publicly. You may request export or deletion at any time.",
      });
      consentEmailDelivered = consentRes.delivered;
    }

    await createSessionForStudent(studentId, {
      userAgent: req.headers.get("user-agent") || undefined,
      ip,
    });

    const student = await buildStudentProfile(studentId);
    recordAuthMetric("register", "success");

    return NextResponse.json(
      {
        student,
        verification: {
          emailDelivered: emailRes.delivered,
          emailVerifyUrl: emailRes.delivered ? null : emailVerifyUrl,
          parentalConsentRequired: requiresParentalConsent,
          parentalConsentDelivered: consentEmailDelivered,
          parentalConsentUrl,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError("auth_register", err);
  }
}
