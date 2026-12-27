import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import { parseJsonCol } from "./db";
import { deriveAgeGroup } from "./pedagogy";
import type {
  DifficultyLevel,
  ParentalConsentStatus,
  StudentProfile,
  UserRole,
} from "./types";

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getBaseUrl(req?: Request): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  if (req) {
    const proto = req.headers.get("x-forwarded-proto") || "http";
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (host) return `${proto}://${host}`;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
}

async function ensureStudentRow(
  supabase: SupabaseClient,
  user: User
): Promise<Record<string, unknown> | null> {
  const { data: existing, error: fetchErr } = await supabase
    .from("students")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) {
    return existing as Record<string, unknown>;
  }

  if (fetchErr) {
    // Attempt self-healing profile creation if trigger didn't run
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const provider = String(user.app_metadata?.provider || "email");
  const rawName =
    (typeof meta.name === "string" && meta.name.trim()) ||
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (user.email ? user.email.split("@")[0] : "LANOS Student");
  const rawAge = Number(meta.age);
  const age = Number.isFinite(rawAge) ? Math.max(6, Math.min(19, Math.round(rawAge))) : 15;
  const ageGroup = deriveAgeGroup(age);
  const academicLevel =
    typeof meta.academic_level === "string" && meta.academic_level.trim()
      ? meta.academic_level.trim()
      : "Class 10 / Klasse 10";
  const board =
    typeof meta.board === "string" && meta.board.trim() ? meta.board.trim() : "CBSE";
  const preferredLanguage =
    typeof meta.preferred_language === "string" && meta.preferred_language.trim()
      ? meta.preferred_language.trim()
      : "Auto";
  const parentEmail =
    typeof meta.parent_email === "string" && meta.parent_email.trim()
      ? meta.parent_email.trim().toLowerCase()
      : null;
  const avatarUrl =
    (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
    (typeof meta.picture === "string" && meta.picture.trim()) ||
    null;

  const { data: inserted } = await supabase
    .from("students")
    .upsert(
      {
        id: user.id,
        name: rawName.slice(0, 80),
        email: (user.email || "").toLowerCase(),
        avatar_url: avatarUrl,
        auth_provider: provider,
        age,
        academic_level: academicLevel.slice(0, 60),
        board: board.slice(0, 60),
        age_group: ageGroup,
        email_verified: Boolean(user.email_confirmed_at),
        email_verified_at: user.email_confirmed_at ?? null,
        parent_email: parentEmail,
        parental_consent_status: age < 16 ? "pending" : "not_required",
        parental_consent_verified: age >= 16,
        preferred_language: preferredLanguage.slice(0, 60),
        onboarding_completed: Boolean(meta.onboarding_completed),
      },
      { onConflict: "id" }
    )
    .select("*")
    .maybeSingle();

  return (inserted as Record<string, unknown> | null) ?? null;
}

export async function buildStudentProfile(
  supabase: SupabaseClient,
  user: User
): Promise<StudentProfile | null> {
  const row = await ensureStudentRow(supabase, user);
  if (!row) return null;

  const studentId = user.id;

  const [examsRes, retentionRes] = await Promise.all([
    supabase
      .from("exams")
      .select("percentage")
      .eq("student_id", studentId)
      .eq("status", "submitted"),
    supabase
      .from("retention_records")
      .select("retention_score")
      .eq("student_id", studentId),
  ]);

  const submittedExams = examsRes.data ?? [];
  const testsTaken = submittedExams.length;
  const avgScore =
    testsTaken > 0
      ? Math.round(
          submittedExams.reduce((sum, e) => sum + Number(e.percentage || 0), 0) / testsTaken
        )
      : 0;

  const retRows = retentionRes.data ?? [];
  const retentionScore =
    retRows.length > 0
      ? Math.round(
          retRows.reduce((sum, r) => sum + Number(r.retention_score || 75), 0) / retRows.length
        )
      : 75;

  const age = Math.max(6, Math.min(19, Number(row.age || 15)));
  const subjectsStudied = parseJsonCol<string[]>(row.subjects_studied_json, []);
  const topicsAttempted = parseJsonCol<string[]>(row.topics_attempted_json, []);

  return {
    id: String(row.id),
    name: String(row.name || "LANOS Student"),
    email: String(row.email || user.email || ""),
    initials: getInitials(String(row.name || user.email || "ST")),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    authProvider: String(row.auth_provider || user.app_metadata?.provider || "email"),
    onboardingCompleted: Boolean(row.onboarding_completed),
    role: (row.role as UserRole) || "student",
    age,
    academicLevel: String(row.academic_level || "Class 10 / Klasse 10"),
    board: String(row.board || "CBSE"),
    ageGroup: (row.age_group as StudentProfile["ageGroup"]) || deriveAgeGroup(age),
    emailVerified: Boolean(user.email_confirmed_at) || Boolean(row.email_verified),
    parentEmail: row.parent_email ? String(row.parent_email) : null,
    parentalConsentStatus:
      (row.parental_consent_status as ParentalConsentStatus) || "not_required",
    parentalConsentVerified: Boolean(row.parental_consent_verified),
    preferredLanguage: String(row.preferred_language || "Auto"),
    notificationsEnabled: row.notifications_enabled !== false,
    difficultyLevel: (row.difficulty_level as DifficultyLevel) || "standard",
    streakDays: Number(row.streak_days || 1),
    testsTaken,
    avgScore,
    retentionScore,
    subjectsStudied,
    topicsAttempted,
    createdAt: new Date(String(row.created_at || new Date().toISOString())).toISOString(),
  };
}

export async function getCurrentStudent(): Promise<StudentProfile | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;
  return buildStudentProfile(supabase, user);
}

export async function touchStudentActivity(
  studentId: string,
  subject?: string,
  topic?: string
): Promise<void> {
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("students")
    .select("streak_days, last_active_date, subjects_studied_json, topics_attempted_json")
    .eq("id", studentId)
    .maybeSingle();

  if (!row) return;

  const today = new Date().toISOString().slice(0, 10);
  let streak = Number(row.streak_days || 1);
  const lastDate = String(row.last_active_date || today).slice(0, 10);
  if (lastDate !== today) {
    const prev = new Date(lastDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    streak = diffDays === 1 ? streak + 1 : 1;
  }

  const subjects = new Set<string>(parseJsonCol<string[]>(row.subjects_studied_json, []));
  const topics = new Set<string>(parseJsonCol<string[]>(row.topics_attempted_json, []));
  if (subject && subject.trim()) subjects.add(subject.trim());
  if (topic && topic.trim()) topics.add(topic.trim());

  await supabase
    .from("students")
    .update({
      streak_days: streak,
      last_active_date: today,
      subjects_studied_json: Array.from(subjects).slice(-25),
      topics_attempted_json: Array.from(topics).slice(-40),
    })
    .eq("id", studentId);
}
