import crypto from "node:crypto";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export type SqlClient = NeonQueryFunction<false, false>;

const globalForDb = globalThis as unknown as {
  __lanosNeonSql?: SqlClient;
  __lanosSchemaPromise?: Promise<void>;
};

/**
 * Lazy Neon Postgres client — NEVER called at top-level import so Next.js static builds
 * succeed even before DATABASE_URL is injected.
 */
export function getSql(): SqlClient {
  if (globalForDb.__lanosNeonSql) {
    return globalForDb.__lanosNeonSql;
  }

  const connectionString =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    "";

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Provision Neon Postgres via Vercel Marketplace and sync env vars."
    );
  }

  const sql = neon(connectionString, {
    fetchOptions: {
      cache: "no-store",
    },
  });
  globalForDb.__lanosNeonSql = sql;
  return sql;
}

/**
 * Safely parses a Postgres JSONB/TEXT column into typed data.
 */
export function parseJsonCol<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function execWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const transient =
        msg.includes("fetch failed") ||
        msg.includes("ECONNRESET") ||
        msg.includes("ETIMEDOUT") ||
        msg.includes("socket");
      if (!transient || i === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function runSchemaBootstrap(sql: SqlClient): Promise<void> {
  // Fast-path: if schema is already migrated (via scripts/migrate-db.mjs or prior cold start),
  // skip all DDL in 1 tiny round-trip!
  const check = await execWithRetry(
    () =>
      sql`
        SELECT to_regclass('public.students') AS s,
               to_regclass('public.auth_tokens') AS a,
               to_regclass('public.waitlist_entries') AS w,
               to_regclass('public.ai_logs') AS l
      `
  );
  if (check[0]?.s && check[0]?.a && check[0]?.w && check[0]?.l) {
    return;
  }

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS students (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        user_agent TEXT NOT NULL DEFAULT 'Unknown device',
        ip_hash TEXT,
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS auth_tokens (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        token_type TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        target_email TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS waitlist_entries (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL DEFAULT 'student',
        language TEXT NOT NULL DEFAULT 'de',
        source TEXT NOT NULL DEFAULT 'homepage',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS think_sessions (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS exams (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS exam_questions (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS study_guides (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS knowledge_gaps (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS retention_records (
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
      )
    `
  );

  await execWithRetry(
    () => sql`
      CREATE TABLE IF NOT EXISTS ai_logs (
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
      )
    `
  );

  await Promise.all([
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions(student_id, expires_at DESC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_auth_tokens_student ON auth_tokens(student_id, token_type, expires_at DESC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_think_student ON think_sessions(student_id, updated_at DESC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_exams_student ON exams(student_id, started_at DESC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON exam_questions(exam_id, question_index ASC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_study_student ON study_guides(student_id, updated_at DESC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_gaps_student ON knowledge_gaps(student_id, resolved, last_seen_at DESC)`),
    execWithRetry(() => sql`CREATE INDEX IF NOT EXISTS idx_retention_student ON retention_records(student_id, updated_at DESC)`),
  ]);

  await seedDemoData(sql);
}

export async function seedDemoData(sql: SqlClient): Promise<void> {
  const existing = await execWithRetry(
    () => sql`SELECT id FROM students WHERE email = 'anjali@lanos.edu' LIMIT 1`
  );
  if (existing.length > 0) return;

  const studentId = "student-anjali-demo";
  const now = new Date();
  const iso = (offsetHours: number) =>
    new Date(now.getTime() - offsetHours * 3600 * 1000).toISOString();
  const todayStr = now.toISOString().slice(0, 10);

  await execWithRetry(
    () => sql`
      INSERT INTO students
        (id, name, email, password_hash, role, age, academic_level, board, age_group,
         email_verified, email_verified_at, parent_email, parental_consent_status,
         parental_consent_verified, parental_consent_verified_at,
         preferred_language, notifications_enabled, difficulty_level, streak_days, last_active_date,
         subjects_studied_json, topics_attempted_json, created_at, updated_at)
      VALUES (
        ${studentId},
        'Anjali Nair',
        'anjali@lanos.edu',
        ${hashSeedPassword("LanosDemo2026!")},
        'student',
        15,
        'Class 10 / Klasse 10',
        'SCERT Kerala',
        '13_to_15',
        TRUE,
        ${iso(240)},
        'guardian@lanos.edu',
        'verified',
        TRUE,
        ${iso(240)},
        'Auto',
        TRUE,
        'standard',
        12,
        ${todayStr},
        ${JSON.stringify(["Physics", "Biology", "Chemistry", "Maths"])}::jsonb,
        ${JSON.stringify([
          "Ohm's law",
          "Photosynthesis",
          "Refraction of light",
          "Chemical reactions & equations",
          "Quadratic equations",
        ])}::jsonb,
        ${iso(240)},
        ${now.toISOString()}
      )
      ON CONFLICT (id) DO NOTHING
    `
  );

  const seedThink = [
    {
      id: "think-seed-ohms-law",
      input: "Ohm's law – numerical problem",
      topic: "Ohm's law – numerical problem",
      subject: "Physics",
      academicLabel: "Class 10 · Physics",
      question:
        "If the potential difference across a fixed resistor is doubled while its temperature stays constant, what happens to the electric current flowing through it?",
      options: [
        { id: "A", text: "The electric current doubles because current is directly proportional to potential difference." },
        { id: "B", text: "The electric current halves because higher voltage pushes back more resistance." },
        { id: "C", text: "The electric current stays unchanged because the resistor controls the flow completely." },
        { id: "D", text: "The electric current becomes four times larger because power scales with voltage squared." },
      ],
      correct: "A",
      concept: "Proportionality in Ohm's Law (V = IR)",
      misconceptions: {
        A: "Correct understanding of direct proportionality when R is constant.",
        B: "Confuses inverse proportionality with R for inverse proportionality with V.",
        C: "Assumes resistance fixes current regardless of applied potential difference.",
        D: "Confuses electric power scaling (P = V²/R) with current scaling (I = V/R).",
      },
      hints: [
        "Recall the relationship connecting voltage (V), current (I), and resistance (R) for an ohmic conductor.",
        "If R stays constant in I = V / R, what happens to the fraction when the numerator V becomes 2V?",
        "Compare option A and option D carefully: one describes current (I), while the other describes electrical power (P).",
      ],
      mastery:
        "By Ohm's Law, I = V/R. When resistance R remains constant at constant temperature, doubling V doubles I.",
      updatedAt: iso(2),
    },
    {
      id: "think-seed-photosynthesis",
      input: "Photosynthesis – NCERT Ch. 6",
      topic: "Photosynthesis – NCERT Ch. 6",
      subject: "Biology",
      academicLabel: "Class 10 · Biology",
      question:
        "If a green potted plant is kept in complete darkness for 48 hours while receiving water and carbon dioxide, why does starch production stop?",
      options: [
        { id: "A", text: "Stomata permanently close in darkness and cannot reopen." },
        { id: "B", text: "Light energy is needed by chlorophyll to drive the chemical reactions that synthesize glucose." },
        { id: "C", text: "Roots stop absorbing water whenever sunlight is absent." },
        { id: "D", text: "Carbon dioxide turns into oxygen automatically without sunlight." },
      ],
      correct: "B",
      concept: "Role of light energy and chlorophyll in photosynthesis",
      misconceptions: {
        A: "Stomatal movement changes in darkness, but the primary missing input for glucose synthesis is light energy.",
        B: "Correct conceptual grasp of light-driven energy conversion by chlorophyll.",
        C: "Water transport slows without transpiration, but absence of light energy halts photolysis directly.",
        D: "Reverses the biochemical requirement: splitting water and fixing CO₂ require captured light energy.",
      },
      hints: [
        "Think about the three raw inputs a leaf needs to turn simple molecules into glucose.",
        "Which input is completely missing during 48 hours of darkness, and what molecule inside leaves captures it?",
        "Compare B and C: the plant was still watered — what essential energy source is absent?",
      ],
      mastery:
        "Chlorophyll absorbs light energy to drive the conversion of water and carbon dioxide into glucose, which is stored as starch.",
      updatedAt: iso(5),
    },
  ];

  await Promise.all(
    seedThink.map((t) =>
      execWithRetry(
        () => sql`
          INSERT INTO think_sessions
            (id, student_id, original_input, topic, subject, academic_label, question, options_json,
             correct_option, reasoning_prompt, initial_nudge, difficulty, concept, misconception_map_json,
             progressive_hints_json, mastery_explanation, selected_option, attempts_count, hints_used,
             solved, reveal_answer, messages_json, created_at, updated_at)
          VALUES (
            ${t.id}, ${studentId}, ${t.input}, ${t.topic}, ${t.subject}, ${t.academicLabel},
            ${t.question}, ${JSON.stringify(t.options)}::jsonb, ${t.correct},
            'Before locking in your answer, explain in a sentence why you believe this option makes logical sense.',
            'Compare each option carefully — look for the scientific cause rather than a surface coincidence.',
            'medium', ${t.concept}, ${JSON.stringify(t.misconceptions)}::jsonb,
            ${JSON.stringify(t.hints)}::jsonb, ${t.mastery},
            NULL, 0, 0, FALSE, FALSE, '[]'::jsonb, ${t.updatedAt}, ${t.updatedAt}
          )
          ON CONFLICT (id) DO NOTHING
        `
      )
    )
  );

  // Sample active Physics Exam
  const examId = "exam-seed-optics-10";
  await execWithRetry(
    () => sql`
      INSERT INTO exams
        (id, student_id, exam_title, topic, subject, academic_label, total_questions,
         duration_seconds, status, answers_json, started_at)
      VALUES (
        ${examId}, ${studentId}, 'Refraction & Lenses Examination', 'Optics – Lenses & Refraction',
        'Physics', 'Physics · Class 10', 10, 900, 'in_progress', '{}'::jsonb, ${now.toISOString()}
      )
      ON CONFLICT (id) DO NOTHING
    `
  );

  const opticsQuestions = [
    {
      id: "Q1",
      q: "Which optical phenomenon causes a pencil placed partly in water to appear bent at the surface?",
      opts: { A: "Reflection of light", B: "Refraction of light", C: "Dispersion only", D: "Total internal absorption" },
      ans: "B",
      exp: "Light changes speed and direction when passing obliquely from water into air, which is refraction.",
      diff: "easy",
      concept: "Basic phenomenon of refraction",
    },
    {
      id: "Q2",
      q: "What is the SI unit of the power of a lens?",
      opts: { A: "Metre", B: "Watt", C: "Dioptre", D: "Candela" },
      ans: "C",
      exp: "Power of a lens is measured in dioptres (D), where 1 D = 1 m⁻¹.",
      diff: "easy",
      concept: "SI unit of lens power",
    },
    {
      id: "Q3",
      q: "A convex lens has a focal length of 20 cm. What is its power?",
      opts: { A: "+5 D", B: "-5 D", C: "+0.5 D", D: "+50 D" },
      ans: "A",
      exp: "Convert 20 cm to 0.20 m. For a convex lens f is positive, so P = 1 / (+0.20 m) = +5 D.",
      diff: "medium",
      concept: "Calculating power of a convex lens",
    },
    {
      id: "Q4",
      q: "When a ray of light travels from air into glass obliquely, how does it bend?",
      opts: { A: "Away from the normal", B: "Towards the normal", C: "Along the interface", D: "Straight back to air" },
      ans: "B",
      exp: "Glass is optically denser than air, so light slows down and bends towards the normal.",
      diff: "easy",
      concept: "Direction of bending across optical media",
    },
    {
      id: "Q5",
      q: "Which type of lens always forms a virtual, erect, and diminished image regardless of object distance?",
      opts: { A: "Convex lens", B: "Concave lens", C: "Plano-convex lens", D: "Cylindrical converging lens" },
      ans: "B",
      exp: "A diverging (concave) lens always diverges incoming rays so the image is virtual, upright, and smaller.",
      diff: "medium",
      concept: "Image characteristics of a concave lens",
    },
    {
      id: "Q6",
      q: "Where should an object be placed in front of a convex lens to obtain a real image of the exact same size?",
      opts: { A: "At focus F", B: "Between F and optical centre", C: "At 2F", D: "At infinity" },
      ans: "C",
      exp: "Placing an object at 2F produces a real, inverted image of equal size at 2F on the other side.",
      diff: "medium",
      concept: "Ray diagram positions for convex lens",
    },
    {
      id: "Q7",
      q: "If the refractive index of diamond is 2.42, what does this tell you about the speed of light in diamond?",
      opts: { A: "Light travels 2.42 times faster than in vacuum", B: "Light travels 2.42 times slower than in vacuum", C: "Light cannot enter diamond", D: "Light speed stays identical to vacuum" },
      ans: "B",
      exp: "Refractive index n = c / v, meaning v = c / 2.42, so light slows by a factor of 2.42.",
      diff: "medium",
      concept: "Meaning of refractive index",
    },
    {
      id: "Q8",
      q: "A lens has a power of -2.5 D. What kind of lens is it and what is its focal length?",
      opts: { A: "Convex lens, +40 cm", B: "Concave lens, -40 cm", C: "Concave lens, -25 cm", D: "Convex lens, +25 cm" },
      ans: "B",
      exp: "Negative power indicates a concave lens. f = 1 / (-2.5) = -0.40 m = -40 cm.",
      diff: "hard",
      concept: "Sign convention and focal length from power",
    },
    {
      id: "Q9",
      q: "Which point on a thin lens allows a light ray to pass through without any deviation?",
      opts: { A: "Principal focus", B: "Centre of curvature", C: "Optical centre", D: "Aperture edge" },
      ans: "C",
      exp: "Rays passing through the optical centre of a thin lens emerge undeviated.",
      diff: "easy",
      concept: "Optical centre ray rule",
    },
    {
      id: "Q10",
      q: "Two thin lenses of powers +3.5 D and -1.5 D are placed in contact. What is the combined power?",
      opts: { A: "+5.0 D", B: "+2.0 D", C: "-2.0 D", D: "+1.75 D" },
      ans: "B",
      exp: "Net power of thin lenses in contact is the algebraic sum: P = +3.5 D + (-1.5 D) = +2.0 D.",
      diff: "hard",
      concept: "Combination of thin lenses in contact",
    },
  ];

  await Promise.all(
    opticsQuestions.map((q, idx) =>
      execWithRetry(
        () => sql`
          INSERT INTO exam_questions
            (id, exam_id, question_index, question_id, question_text, options_json,
             correct_answer, explanation, difficulty, concept)
          VALUES (
            ${`eq-seed-${idx + 1}`}, ${examId}, ${idx}, ${q.id}, ${q.q},
            ${JSON.stringify(q.opts)}::jsonb, ${q.ans}, ${q.exp}, ${q.diff}, ${q.concept}
          )
          ON CONFLICT (id) DO NOTHING
        `
      )
    )
  );

  const pastEval = {
    total_questions: 10,
    correct_answers: 8,
    incorrect_answers: 2,
    unanswered_questions: 0,
    total_score: 8,
    percentage: 80,
    topic_wise_performance: [
      { concept: "Basic definition of photosynthesis", correct: 4, total: 4, percentage: 100, status: "strong" },
      { concept: "Role of chlorophyll & light reaction", correct: 2, total: 4, percentage: 50, status: "needs_focus" },
      { concept: "Gas exchange via stomata", correct: 2, total: 2, percentage: 100, status: "strong" },
    ],
    understood_concepts: ["Basic definition of photosynthesis", "Gas exchange via stomata"],
    misunderstood_concepts: ["Role of chlorophyll & light reaction"],
    difficult_question_types: ["Cause-and-effect experimental questions"],
    mistake_root_cause: "Strong factual recall, with mild conceptual confusion on how chlorophyll converts light energy.",
    knowledge_gaps: [
      {
        concept: "Role of chlorophyll & light reaction",
        subject: "Biology",
        topic: "Photosynthesis",
        gap_type: "conceptual_confusion",
        severity: "medium",
        reason: "Mixed up light absorption by chlorophyll with oxygen release mechanism.",
        recommended_study_focus: "Trace step-by-step how chlorophyll captures sunlight to split water molecules.",
      },
    ],
    personalised_improvement_plan:
      "You understand the basic concepts of photosynthesis and stomatal gas exchange, but you need more practice with the role of chlorophyll and sunlight in driving energy conversion.",
    recommended_study_topics: ["Role of chlorophyll and sunlight in photosynthesis"],
    question_reviews: [],
  };

  const refractionSections = {
    title: "Refraction of light",
    subject: "Physics",
    topic: "Refraction of light",
    chapter_label: "NCERT Ch. 9 · 10 sections",
    introduction:
      "Refraction explains why swimming pools look shallower than they really are and how eyeglasses sharpen your vision. Instead of memorizing rules, you will trace what happens to light's speed when it crosses from one transparent material into another.",
    basic_concepts: [
      "Light travels at different speeds in different transparent media (fastest in vacuum/air, slower in water and glass).",
      "Optical density measures how much a material slows light — it is not the same as physical mass density.",
      "The normal is an imaginary line drawn perpendicular (90°) to the boundary where light hits.",
    ],
    important_terms: [
      { term: "Refraction", meaning: "The bending of light as it passes obliquely from one transparent medium into another." },
      { term: "Normal", meaning: "A reference line drawn at 90° to the surface at the point of incidence." },
      { term: "Refractive Index (n)", meaning: "Ratio of the speed of light in vacuum to its speed in a given medium (n = c / v)." },
      { term: "Power of a Lens (P)", meaning: "Reciprocal of focal length in metres (P = 1/f), measured in dioptres (D)." },
    ],
    step_by_step_explanation: [
      {
        step_number: 1,
        title: "Imagine light like a marching band crossing mud",
        explanation:
          "When rows of marchers step diagonally from smooth pavement (air) into thick mud (glass), the first side slows down while the other side still moves quickly, turning the whole path.",
        check_in_thought: "If the band enters straight-on (at 90° to the edge), does one side slow before the other?",
      },
      {
        step_number: 2,
        title: "Rarer to Denser Medium → Bend Towards Normal",
        explanation:
          "Moving from air (optically rarer) into water or glass (optically denser) slows light down, pulling the ray closer to the normal line.",
        check_in_thought: "Is the angle of refraction smaller or larger than the angle of incidence here?",
      },
      {
        step_number: 3,
        title: "Denser to Rarer Medium → Bend Away From Normal",
        explanation:
          "Exiting glass back into air lets light speed up again, so the ray bends away from the normal line.",
        check_in_thought: "How does this explain why a submerged coin looks raised closer to the surface?",
      },
      {
        step_number: 4,
        title: "Connect Bending to Convex Lenses",
        explanation:
          "A convex lens has curved glass faces shaped specifically so parallel rays entering from air bend inward and meet at one focal point F.",
        check_in_thought: "If a lens bends rays more sharply (shorter focal length), is its optical power higher or lower?",
      },
    ],
    conceptual_understanding:
      "Speed change is the root cause; bending is the visible consequence. Greater difference in refractive index produces stronger bending, shorter focal lengths, and higher lens power.",
    guiding_questions: [
      "Why does a light ray hitting glass strictly along the normal (angle of incidence = 0°) not bend even though it slows down?",
      "Two lenses have focal lengths of 10 cm and 50 cm. Without calculating first, which one bends light more sharply, and why?",
      "How would you explain to a younger student why a straw in water looks broken at the waterline?",
    ],
    examples: [
      {
        title: "Apparent depth of a coin in a glass",
        scenario: "Light from a coin at the bottom travels from water into air and bends away from the normal before reaching your eyes.",
        connection: "Your brain traces those rays backward in straight lines, making the coin appear higher than its true depth.",
      },
      {
        title: "Magnifying glass focusing sunlight",
        scenario: "A convex lens with focal length 20 cm (0.2 m) converges parallel rays cleanly at 20 cm, giving P = 1 / 0.2 = +5 D.",
        connection: "Curved glass surfaces apply refraction twice to focus energy onto one point.",
      },
    ],
    practice_activities: [
      {
        id: "act-1",
        prompt: "A ray enters water from air at 40° to the normal. Predict whether the refracted angle is less than, equal to, or greater than 40°, and justify your reasoning.",
        hint: "Compare optical density of air vs water and recall which side slows down first.",
      },
      {
        id: "act-2",
        prompt: "Convert a focal length of 25 cm into metres first, then calculate the power of a convex lens with f = 25 cm.",
        hint: "Remember P = 1 / f requires f in metres, not centimetres.",
      },
    ],
    self_assessment_prompt:
      "In your own words (3–4 sentences), explain WHY light bends when entering glass from air and how that same principle lets a convex lens focus light.",
    knowledge_check: {
      question: "Light moves obliquely from water (n = 1.33) into air (n = 1.00). What happens to its speed and direction?",
      options: {
        A: "It slows down and bends towards the normal",
        B: "It speeds up and bends away from the normal",
        C: "It speeds up and bends towards the normal",
        D: "Its speed stays constant and it bends away",
      },
      concept: "Direction of bending from denser to rarer medium",
    },
  };

  await Promise.all([
    execWithRetry(
      () => sql`
        INSERT INTO exams
          (id, student_id, exam_title, topic, subject, academic_label, total_questions,
           duration_seconds, status, answers_json, evaluation_json, score, percentage, started_at, submitted_at)
        VALUES (
          'exam-seed-bio-past', ${studentId}, 'Photosynthesis Examination', 'Photosynthesis',
          'Biology', 'Biology · Class 10', 10, 900, 'submitted', '{}'::jsonb,
          ${JSON.stringify(pastEval)}::jsonb, 8, 80, ${iso(30)}, ${iso(29)}
        )
        ON CONFLICT (id) DO NOTHING
      `
    ),
    execWithRetry(
      () => sql`
        INSERT INTO study_guides
          (id, student_id, title, topic, subject, chapter_label, difficulty_level, sections_json,
           knowledge_check_answer, knowledge_check_explanation, self_assessments_json,
           knowledge_check_passed, created_at, updated_at)
        VALUES (
          'study-seed-refraction', ${studentId}, 'Refraction of light', 'Refraction of light',
          'Physics', 'NCERT Ch. 9 · 10 sections', 'standard', ${JSON.stringify(refractionSections)}::jsonb,
          'B', 'Air has a lower refractive index than water, so light speeds up on entering air and bends away from the normal.',
          '[]'::jsonb, FALSE, ${iso(3)}, ${iso(3)}
        )
        ON CONFLICT (id) DO NOTHING
      `
    ),
    execWithRetry(
      () => sql`
        INSERT INTO knowledge_gaps
          (id, student_id, subject, topic, concept, gap_type, severity, mistake_count, mastery_score,
           source_mode, recommended_study_focus, resolved, last_seen_at)
        VALUES (
          'gap-seed-chlorophyll', ${studentId}, 'Biology', 'Photosynthesis',
          'Role of chlorophyll & light reaction', 'conceptual_confusion', 'medium', 2, 50, 'exam',
          'Explore how chlorophyll captures sunlight energy to drive glucose synthesis.', FALSE, ${iso(29)}
        )
        ON CONFLICT (id) DO NOTHING
      `
    ),
    execWithRetry(
      () => sql`
        INSERT INTO retention_records
          (id, student_id, subject, topic, correct_count, incorrect_count, repeated_mistakes,
           retention_score, next_review_at, updated_at)
        VALUES
          ('ret-seed-1', ${studentId}, 'Physics', 'Refraction of light', 7, 1, 0, 88, ${iso(-48)}, ${iso(3)}),
          ('ret-seed-2', ${studentId}, 'Biology', 'Photosynthesis', 8, 2, 1, 74, ${iso(-12)}, ${iso(29)})
        ON CONFLICT (student_id, subject, topic) DO NOTHING
      `
    ),
  ]);
}

/**
 * Ensures the Neon Postgres schema is ready once per warm process (1 fast round-trip
 * after migration), returning the SQL client.
 */
export async function getDb(): Promise<SqlClient> {
  const sql = getSql();
  if (!globalForDb.__lanosSchemaPromise) {
    globalForDb.__lanosSchemaPromise = runSchemaBootstrap(sql).catch((err) => {
      globalForDb.__lanosSchemaPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__lanosSchemaPromise;
  return sql;
}
