import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import type { DifficultyLevel, StudentProfile, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "lanos_session";
const SESSION_TTL_DAYS = 14;

function getSessionSecret(): string {
  return process.env.LANOS_SESSION_SECRET || "lanos-dev-fallback-secret-change-in-env";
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

function hashToken(rawToken: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(rawToken).digest("hex");
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function signSessionPayload(studentId: string, expiresAtMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ sid: studentId, exp: expiresAtMs, jti: crypto.randomBytes(12).toString("hex") })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifySignedSession(rawToken: string): { studentId: string; exp: number } | null {
  const parts = rawToken.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sid?: string;
      exp?: number;
    };
    if (!parsed.sid || !parsed.exp || parsed.exp < Date.now()) return null;
    return { studentId: parsed.sid, exp: parsed.exp };
  } catch {
    return null;
  }
}

export async function createSessionForStudent(studentId: string): Promise<string> {
  const db = getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);
  const rawToken = signSessionPayload(studentId, expiresAt.getTime());
  const tokenHash = hashToken(rawToken);

  db.prepare(
    `INSERT INTO sessions (id, student_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), studentId, tokenHash, expiresAt.toISOString(), now.toISOString());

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
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(rawToken));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export function buildStudentProfile(studentId: string): StudentProfile | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, name, email, role, academic_level, board, age_group, parental_consent_verified,
              preferred_language, notifications_enabled, difficulty_level, streak_days,
              subjects_studied_json, topics_attempted_json, created_at
       FROM students WHERE id = ?`
    )
    .get(studentId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const examStats = db
    .prepare(
      `SELECT COUNT(*) as tests_taken, COALESCE(AVG(percentage), 0) as avg_score
       FROM exams WHERE student_id = ? AND status = 'submitted'`
    )
    .get(studentId) as { tests_taken: number; avg_score: number } | undefined;

  const retentionStats = db
    .prepare(
      `SELECT COALESCE(AVG(retention_score), 75) as avg_retention
       FROM retention_records WHERE student_id = ?`
    )
    .get(studentId) as { avg_retention: number } | undefined;

  let subjectsStudied: string[] = [];
  let topicsAttempted: string[] = [];
  try {
    subjectsStudied = JSON.parse(String(row.subjects_studied_json || "[]"));
  } catch {
    subjectsStudied = [];
  }
  try {
    topicsAttempted = JSON.parse(String(row.topics_attempted_json || "[]"));
  } catch {
    topicsAttempted = [];
  }

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    initials: getInitials(String(row.name)),
    role: (row.role as UserRole) || "student",
    academicLevel: String(row.academic_level || "Class 10"),
    board: String(row.board || "CBSE"),
    ageGroup: (row.age_group as StudentProfile["ageGroup"]) || "13_to_15",
    parentalConsentVerified: Boolean(row.parental_consent_verified),
    preferredLanguage: String(row.preferred_language || "English"),
    notificationsEnabled: Boolean(row.notifications_enabled),
    difficultyLevel: (row.difficulty_level as DifficultyLevel) || "standard",
    streakDays: Number(row.streak_days || 1),
    testsTaken: Number(examStats?.tests_taken || 0),
    avgScore: Math.round(Number(examStats?.avg_score || 0)),
    retentionScore: Math.round(Number(retentionStats?.avg_retention || 75)),
    subjectsStudied,
    topicsAttempted,
    createdAt: String(row.created_at),
  };
}

export async function getCurrentStudent(): Promise<StudentProfile | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const session = db
    .prepare("SELECT student_id, expires_at FROM sessions WHERE token_hash = ?")
    .get(tokenHash) as { student_id: string; expires_at: string } | undefined;

  if (session) {
    if (new Date(session.expires_at).getTime() < Date.now()) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      return null;
    }
    return buildStudentProfile(session.student_id);
  }

  // Stateless HMAC fallback for serverless cold starts (e.g. Vercel /tmp SQLite MVP)
  if (process.env.VERCEL === "1") {
    const verified = verifySignedSession(rawToken);
    if (verified) {
      return buildStudentProfile(verified.studentId);
    }
  }

  return null;
}

export function touchStudentActivity(
  studentId: string,
  subject?: string,
  topic?: string
): void {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT streak_days, last_active_date, subjects_studied_json, topics_attempted_json FROM students WHERE id = ?"
    )
    .get(studentId) as
    | {
        streak_days: number;
        last_active_date: string;
        subjects_studied_json: string;
        topics_attempted_json: string;
      }
    | undefined;

  if (!row) return;

  const today = new Date().toISOString().slice(0, 10);
  let streak = Number(row.streak_days || 1);
  if (row.last_active_date !== today) {
    const prev = new Date(row.last_active_date);
    const curr = new Date(today);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    streak = diffDays === 1 ? streak + 1 : 1;
  }

  const subjects = new Set<string>(JSON.parse(row.subjects_studied_json || "[]"));
  const topics = new Set<string>(JSON.parse(row.topics_attempted_json || "[]"));
  if (subject && subject.trim()) subjects.add(subject.trim());
  if (topic && topic.trim()) topics.add(topic.trim());

  db.prepare(
    `UPDATE students
     SET streak_days = ?, last_active_date = ?, subjects_studied_json = ?, topics_attempted_json = ?
     WHERE id = ?`
  ).run(
    streak,
    today,
    JSON.stringify(Array.from(subjects).slice(-25)),
    JSON.stringify(Array.from(topics).slice(-40)),
    studentId
  );
}
