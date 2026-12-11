import fs from "node:fs";
import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";

// Load .env.local cleanly
if (fs.existsSync(".env.local")) {
  const raw = fs.readFileSync(".env.local", "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("Missing DATABASE_URL");
  process.exit(1);
}

const sql = neon(url);

const ddl = [
  `CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student',
    age INTEGER NOT NULL DEFAULT 15,
    academic_level TEXT NOT NULL DEFAULT 'Class 10 / Klasse 10',
    board TEXT NOT NULL DEFAULT 'CBSE',
    age_group TEXT NOT NULL DEFAULT '13_to_15',
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified_at TIMESTAMPTZ,
    parent_email TEXT,
    parental_consent_status TEXT NOT NULL DEFAULT 'not_required',
    parental_consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    parental_consent_verified_at TIMESTAMPTZ,
    preferred_language TEXT NOT NULL DEFAULT 'Auto',
    notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    difficulty_level TEXT NOT NULL DEFAULT 'standard',
    streak_days INTEGER NOT NULL DEFAULT 1,
    last_active_date TEXT NOT NULL,
    subjects_studied_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    topics_attempted_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT NOT NULL DEFAULT 'Unknown device',
    ip_hash TEXT,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS auth_tokens (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    token_type TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    target_email TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS waitlist_entries (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'student',
    language TEXT NOT NULL DEFAULT 'de',
    source TEXT NOT NULL DEFAULT 'homepage',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS think_sessions (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    original_input TEXT NOT NULL,
    topic TEXT NOT NULL,
    subject TEXT NOT NULL,
    academic_label TEXT NOT NULL,
    question TEXT NOT NULL,
    options_json JSONB NOT NULL,
    correct_option TEXT NOT NULL,
    reasoning_prompt TEXT NOT NULL,
    initial_nudge TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'medium',
    concept TEXT NOT NULL,
    misconception_map_json JSONB NOT NULL,
    progressive_hints_json JSONB NOT NULL,
    mastery_explanation TEXT NOT NULL,
    selected_option TEXT,
    attempts_count INTEGER NOT NULL DEFAULT 0,
    hints_used INTEGER NOT NULL DEFAULT 0,
    solved BOOLEAN NOT NULL DEFAULT FALSE,
    reveal_answer BOOLEAN NOT NULL DEFAULT FALSE,
    messages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    exam_title TEXT NOT NULL,
    topic TEXT NOT NULL,
    subject TEXT NOT NULL,
    academic_label TEXT NOT NULL,
    total_questions INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    evaluation_json JSONB,
    score INTEGER,
    percentage DOUBLE PRECISION,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submitted_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS exam_questions (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    question_index INTEGER NOT NULL,
    question_id TEXT NOT NULL,
    question_text TEXT NOT NULL,
    options_json JSONB NOT NULL,
    correct_answer TEXT NOT NULL,
    explanation TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    concept TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS study_guides (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    topic TEXT NOT NULL,
    subject TEXT NOT NULL,
    chapter_label TEXT NOT NULL,
    difficulty_level TEXT NOT NULL DEFAULT 'standard',
    sections_json JSONB NOT NULL,
    knowledge_check_answer TEXT NOT NULL,
    knowledge_check_explanation TEXT NOT NULL,
    self_assessments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    knowledge_check_passed BOOLEAN NOT NULL DEFAULT FALSE,
    knowledge_check_selected TEXT,
    knowledge_check_feedback TEXT,
    source_gap_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS knowledge_gaps (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    topic TEXT NOT NULL,
    concept TEXT NOT NULL,
    gap_type TEXT NOT NULL DEFAULT 'conceptual_confusion',
    severity TEXT NOT NULL DEFAULT 'medium',
    mistake_count INTEGER NOT NULL DEFAULT 1,
    mastery_score DOUBLE PRECISION NOT NULL DEFAULT 35,
    source_mode TEXT NOT NULL,
    recommended_study_focus TEXT NOT NULL,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS retention_records (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    topic TEXT NOT NULL,
    correct_count INTEGER NOT NULL DEFAULT 0,
    incorrect_count INTEGER NOT NULL DEFAULT 0,
    repeated_mistakes INTEGER NOT NULL DEFAULT 0,
    retention_score DOUBLE PRECISION NOT NULL DEFAULT 50,
    next_review_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(student_id, subject, topic)
  )`,
  `CREATE TABLE IF NOT EXISTS ai_logs (
    id TEXT PRIMARY KEY,
    student_id TEXT,
    mode TEXT NOT NULL,
    action TEXT NOT NULL,
    agents_used JSONB NOT NULL,
    latency_ms INTEGER NOT NULL,
    tokens_in INTEGER NOT NULL DEFAULT 0,
    tokens_out INTEGER NOT NULL DEFAULT 0,
    validation_passed BOOLEAN NOT NULL DEFAULT TRUE,
    cached BOOLEAN NOT NULL DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions(student_id, expires_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_auth_tokens_student ON auth_tokens(student_id, token_type, expires_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_think_student ON think_sessions(student_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_exams_student ON exams(student_id, started_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON exam_questions(exam_id, question_index ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_study_student ON study_guides(student_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_gaps_student ON knowledge_gaps(student_id, resolved, last_seen_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_retention_student ON retention_records(student_id, updated_at DESC)`,
];

console.log("Migrating Neon Postgres schema...");
for (const stmt of ddl) {
  await sql.query(stmt);
}

// Ensure demo student exists
const existing = await sql`SELECT id FROM students WHERE email = 'anjali@lanos.edu' LIMIT 1`;
if (existing.length === 0) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = `${salt}:${crypto.scryptSync("LanosDemo2026!", salt, 64).toString("hex")}`;
  const now = new Date();
  const iso = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  await sql`
    INSERT INTO students
      (id, name, email, password_hash, role, age, academic_level, board, age_group,
       email_verified, email_verified_at, parent_email, parental_consent_status,
       parental_consent_verified, parental_consent_verified_at,
       preferred_language, notifications_enabled, difficulty_level, streak_days, last_active_date,
       subjects_studied_json, topics_attempted_json, created_at, updated_at)
    VALUES (
      'student-anjali-demo', 'Anjali Nair', 'anjali@lanos.edu', ${hash}, 'student',
      15, 'Class 10 / Klasse 10', 'SCERT Kerala', '13_to_15',
      TRUE, ${iso(240)}, 'guardian@lanos.edu', 'verified', TRUE, ${iso(240)},
      'Auto', TRUE, 'standard', 12, ${now.toISOString().slice(0, 10)},
      '["Physics","Biology","Chemistry","Maths"]'::jsonb,
      '["Ohm''s law","Photosynthesis","Refraction of light"]'::jsonb,
      ${iso(240)}, ${now.toISOString()}
    )
    ON CONFLICT (id) DO NOTHING
  `;
  console.log("Seeded demo student account (anjali@lanos.edu).");
}

const tables = await sql`
  SELECT table_name FROM information_schema.tables
  WHERE table_schema = 'public' ORDER BY table_name
`;
console.log("MIGRATION_COMPLETE. Tables:", tables.map((t) => t.table_name).join(", "));
