import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb, parseJsonCol } from "./db";
import { redisDel, redisGetJson, redisSetJson } from "./redis";
import { deriveAgeGroup } from "./pedagogy";
import type {
  ActiveSessionInfo,
  DifficultyLevel,
  ParentalConsentStatus,
  StudentProfile,
  UserRole,
} from "./types";

export const SESSION_COOKIE_NAME = "lanos_session";
const SESSION_TTL_DAYS = 14;
const SESSION_REDIS_TTL_SECONDS = 60;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export type AuthTokenType = "email_verify" | "password_reset" | "parental_consent";

function getSessionSecret(): string {
  const secret = process.env.LANOS_SESSION_SECRET;
  if (!secret && process.env.VERCEL === "1") {
    throw new Error("LANOS_SESSION_SECRET is required in production.");
  }
  return secret || "lanos-dev-fallback-secret-change-in-env";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

export function hashToken(rawToken: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(rawToken).digest("hex");
}

export function hashIp(ip: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(`ip:${ip}`).digest("hex").slice(0, 24);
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

function sessionCacheKey(tokenHash: string): string {
  return `lanos:sess:${tokenHash}`;
}

export async function createSessionForStudent(
  studentId: string,
  meta?: { userAgent?: string; ip?: string }
): Promise<string> {
  const sql = await getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const userAgent = (meta?.userAgent || "Web Browser").slice(0, 200);
  const ipHash = meta?.ip ? hashIp(meta.ip) : null;

  await sql`
    INSERT INTO sessions (id, student_id, token_hash, user_agent, ip_hash, last_seen_at, expires_at, created_at)
    VALUES (
      ${crypto.randomUUID()},
      ${studentId},
      ${tokenHash},
      ${userAgent},
      ${ipHash},
      ${now.toISOString()},
      ${expiresAt.toISOString()},
      ${now.toISOString()}
    )
  `;

  await redisSetJson(
    sessionCacheKey(tokenHash),
    { studentId, expiresAt: expiresAt.toISOString() },
    SESSION_REDIS_TTL_SECONDS
  );

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.LANOS_SECURE_COOKIES === "true" || process.env.VERCEL === "1",
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function clearCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const sql = await getDb();
    await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
    await redisDel(sessionCacheKey(tokenHash));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function revokeAllSessionsForStudent(
  studentId: string,
  exceptCurrentTokenHash?: string
): Promise<number> {
  const sql = await getDb();
  const rows = exceptCurrentTokenHash
    ? await sql`
        SELECT token_hash FROM sessions
        WHERE student_id = ${studentId} AND token_hash <> ${exceptCurrentTokenHash}
      `
    : await sql`SELECT token_hash FROM sessions WHERE student_id = ${studentId}`;

  if (exceptCurrentTokenHash) {
    await sql`
      DELETE FROM sessions
      WHERE student_id = ${studentId} AND token_hash <> ${exceptCurrentTokenHash}
    `;
  } else {
    await sql`DELETE FROM sessions WHERE student_id = ${studentId}`;
  }

  const keys = rows.map((r) => sessionCacheKey(String(r.token_hash)));
  if (keys.length > 0) {
    await redisDel(...keys);
  }
  return rows.length;
}

export async function listActiveSessions(studentId: string): Promise<ActiveSessionInfo[]> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentHash = rawToken ? hashToken(rawToken) : "";
  const sql = await getDb();

  const rows = await sql`
    SELECT id, token_hash, user_agent, last_seen_at, created_at, expires_at
    FROM sessions
    WHERE student_id = ${studentId} AND expires_at > NOW()
    ORDER BY last_seen_at DESC
    LIMIT 15
  `;

  return rows.map((r) => ({
    id: String(r.id),
    userAgent: String(r.user_agent || "Web Browser"),
    lastSeenAt: new Date(String(r.last_seen_at)).toISOString(),
    createdAt: new Date(String(r.created_at)).toISOString(),
    expiresAt: new Date(String(r.expires_at)).toISOString(),
    isCurrent: String(r.token_hash) === currentHash,
  }));
}

export async function revokeSessionById(studentId: string, sessionId: string): Promise<boolean> {
  const sql = await getDb();
  const rows = await sql`
    DELETE FROM sessions
    WHERE id = ${sessionId} AND student_id = ${studentId}
    RETURNING token_hash
  `;
  if (rows.length === 0) return false;
  await redisDel(sessionCacheKey(String(rows[0].token_hash)));
  return true;
}

export async function getCurrentTokenHash(): Promise<string | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return rawToken ? hashToken(rawToken) : null;
}

export async function createAuthToken(params: {
  studentId: string;
  tokenType: AuthTokenType;
  targetEmail: string;
  ttlHours: number;
}): Promise<string> {
  const sql = await getDb();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + params.ttlHours * 3600 * 1000);

  // Invalidate prior unused tokens of same type for this student
  await sql`
    UPDATE auth_tokens
    SET used_at = ${now.toISOString()}
    WHERE student_id = ${params.studentId}
      AND token_type = ${params.tokenType}
      AND used_at IS NULL
  `;

  await sql`
    INSERT INTO auth_tokens (id, student_id, token_type, token_hash, target_email, expires_at, created_at)
    VALUES (
      ${crypto.randomUUID()},
      ${params.studentId},
      ${params.tokenType},
      ${tokenHash},
      ${params.targetEmail.toLowerCase()},
      ${expiresAt.toISOString()},
      ${now.toISOString()}
    )
  `;

  return rawToken;
}

export async function inspectAuthToken(
  rawToken: string,
  expectedType: AuthTokenType
): Promise<{ studentId: string; targetEmail: string } | null> {
  const sql = await getDb();
  const tokenHash = hashToken(rawToken);
  const rows = await sql`
    SELECT student_id, target_email, expires_at, used_at
    FROM auth_tokens
    WHERE token_hash = ${tokenHash} AND token_type = ${expectedType}
    LIMIT 1
  `;
  if (rows.length === 0) return null;
  const row = rows[0];
  if (row.used_at) return null;
  if (new Date(String(row.expires_at)).getTime() < Date.now()) return null;
  return {
    studentId: String(row.student_id),
    targetEmail: String(row.target_email),
  };
}

export async function consumeAuthToken(
  rawToken: string,
  expectedType: AuthTokenType
): Promise<{ studentId: string; targetEmail: string } | null> {
  const sql = await getDb();
  const tokenHash = hashToken(rawToken);
  const now = new Date().toISOString();

  const rows = await sql`
    UPDATE auth_tokens
    SET used_at = ${now}
    WHERE token_hash = ${tokenHash}
      AND token_type = ${expectedType}
      AND used_at IS NULL
      AND expires_at > NOW()
    RETURNING student_id, target_email
  `;

  if (rows.length === 0) return null;
  return {
    studentId: String(rows[0].student_id),
    targetEmail: String(rows[0].target_email),
  };
}

export async function recordFailedLogin(studentId: string): Promise<{
  lockedUntil: string | null;
  attempts: number;
}> {
  const sql = await getDb();
  const rows = await sql`
    SELECT failed_login_attempts FROM students WHERE id = ${studentId} LIMIT 1
  `;
  const nextAttempts = Number(rows[0]?.failed_login_attempts || 0) + 1;
  const lockedUntil =
    nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
      ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
      : null;

  await sql`
    UPDATE students
    SET failed_login_attempts = ${nextAttempts},
        locked_until = ${lockedUntil},
        updated_at = NOW()
    WHERE id = ${studentId}
  `;

  return { lockedUntil, attempts: nextAttempts };
}

export async function resetFailedLogin(studentId: string): Promise<void> {
  const sql = await getDb();
  await sql`
    UPDATE students
    SET failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
    WHERE id = ${studentId}
  `;
}

export async function buildStudentProfile(studentId: string): Promise<StudentProfile | null> {
  const sql = await getDb();
  const rows = await sql`
    SELECT id, name, email, role, age, academic_level, board, age_group,
           email_verified, parent_email, parental_consent_status, parental_consent_verified,
           preferred_language, notifications_enabled, difficulty_level, streak_days,
           subjects_studied_json, topics_attempted_json, created_at
    FROM students
    WHERE id = ${studentId}
    LIMIT 1
  `;

  if (rows.length === 0) return null;
  const row = rows[0];

  const [examStatsRows, retentionStatsRows] = await Promise.all([
    sql`
      SELECT COUNT(*)::int AS tests_taken, COALESCE(AVG(percentage), 0)::float AS avg_score
      FROM exams
      WHERE student_id = ${studentId} AND status = 'submitted'
    `,
    sql`
      SELECT COALESCE(AVG(retention_score), 75)::float AS avg_retention
      FROM retention_records
      WHERE student_id = ${studentId}
    `,
  ]);

  const examStats = examStatsRows[0] as { tests_taken?: number; avg_score?: number } | undefined;
  const retentionStats = retentionStatsRows[0] as { avg_retention?: number } | undefined;

  const age = Math.max(6, Math.min(19, Number(row.age || 15)));
  const subjectsStudied = parseJsonCol<string[]>(row.subjects_studied_json, []);
  const topicsAttempted = parseJsonCol<string[]>(row.topics_attempted_json, []);

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    initials: getInitials(String(row.name)),
    role: (row.role as UserRole) || "student",
    age,
    academicLevel: String(row.academic_level || "Class 10 / Klasse 10"),
    board: String(row.board || "CBSE"),
    ageGroup: (row.age_group as StudentProfile["ageGroup"]) || deriveAgeGroup(age),
    emailVerified: Boolean(row.email_verified),
    parentEmail: row.parent_email ? String(row.parent_email) : null,
    parentalConsentStatus:
      (row.parental_consent_status as ParentalConsentStatus) || "not_required",
    parentalConsentVerified: Boolean(row.parental_consent_verified),
    preferredLanguage: String(row.preferred_language || "Auto"),
    notificationsEnabled: Boolean(row.notifications_enabled),
    difficultyLevel: (row.difficulty_level as DifficultyLevel) || "standard",
    streakDays: Number(row.streak_days || 1),
    testsTaken: Number(examStats?.tests_taken || 0),
    avgScore: Math.round(Number(examStats?.avg_score || 0)),
    retentionScore: Math.round(Number(retentionStats?.avg_retention || 75)),
    subjectsStudied,
    topicsAttempted,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function getCurrentStudent(): Promise<StudentProfile | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);

  // Fast-path: check short-lived Redis session cache (always invalidated on logout/revocation)
  const cached = await redisGetJson<{ studentId: string; expiresAt: string }>(
    sessionCacheKey(tokenHash)
  );
  if (cached && new Date(cached.expiresAt).getTime() > Date.now()) {
    return buildStudentProfile(cached.studentId);
  }

  const sql = await getDb();
  const rows = await sql`
    SELECT student_id, expires_at
    FROM sessions
    WHERE token_hash = ${tokenHash}
    LIMIT 1
  `;

  if (rows.length === 0) return null;
  const session = rows[0];
  const expiresMs = new Date(String(session.expires_at)).getTime();

  if (expiresMs < Date.now()) {
    await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
    await redisDel(sessionCacheKey(tokenHash));
    return null;
  }

  const studentId = String(session.student_id);
  // Refresh last_seen_at & populate Redis cache
  await Promise.all([
    sql`UPDATE sessions SET last_seen_at = NOW() WHERE token_hash = ${tokenHash}`,
    redisSetJson(
      sessionCacheKey(tokenHash),
      { studentId, expiresAt: new Date(expiresMs).toISOString() },
      SESSION_REDIS_TTL_SECONDS
    ),
  ]);

  return buildStudentProfile(studentId);
}

export async function touchStudentActivity(
  studentId: string,
  subject?: string,
  topic?: string
): Promise<void> {
  const sql = await getDb();
  const rows = await sql`
    SELECT streak_days, last_active_date, subjects_studied_json, topics_attempted_json
    FROM students
    WHERE id = ${studentId}
    LIMIT 1
  `;

  if (rows.length === 0) return;
  const row = rows[0];

  const today = new Date().toISOString().slice(0, 10);
  let streak = Number(row.streak_days || 1);
  const lastDate = String(row.last_active_date || today);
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

  await sql`
    UPDATE students
    SET streak_days = ${streak},
        last_active_date = ${today},
        subjects_studied_json = ${JSON.stringify(Array.from(subjects).slice(-25))}::jsonb,
        topics_attempted_json = ${JSON.stringify(Array.from(topics).slice(-40))}::jsonb,
        updated_at = NOW()
    WHERE id = ${studentId}
  `;
}
