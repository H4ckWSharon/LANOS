import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const globalForDb = globalThis as unknown as {
  __lanosSqliteDb?: DatabaseSync;
};

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      academic_level TEXT NOT NULL DEFAULT 'Class 10',
      board TEXT NOT NULL DEFAULT 'SCERT Kerala',
      age_group TEXT NOT NULL DEFAULT '13_to_15',
      parental_consent_verified INTEGER NOT NULL DEFAULT 1,
      preferred_language TEXT NOT NULL DEFAULT 'English',
      notifications_enabled INTEGER NOT NULL DEFAULT 1,
      difficulty_level TEXT NOT NULL DEFAULT 'standard',
      streak_days INTEGER NOT NULL DEFAULT 1,
      last_active_date TEXT NOT NULL,
      subjects_studied_json TEXT NOT NULL DEFAULT '[]',
      topics_attempted_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS think_sessions (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      original_input TEXT NOT NULL,
      topic TEXT NOT NULL,
      subject TEXT NOT NULL,
      academic_label TEXT NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_option TEXT NOT NULL,
      reasoning_prompt TEXT NOT NULL,
      initial_nudge TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      concept TEXT NOT NULL,
      misconception_map_json TEXT NOT NULL,
      progressive_hints_json TEXT NOT NULL,
      mastery_explanation TEXT NOT NULL,
      selected_option TEXT,
      attempts_count INTEGER NOT NULL DEFAULT 0,
      hints_used INTEGER NOT NULL DEFAULT 0,
      solved INTEGER NOT NULL DEFAULT 0,
      reveal_answer INTEGER NOT NULL DEFAULT 0,
      messages_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      exam_title TEXT NOT NULL,
      topic TEXT NOT NULL,
      subject TEXT NOT NULL,
      academic_label TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      duration_seconds INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      answers_json TEXT NOT NULL DEFAULT '{}',
      evaluation_json TEXT,
      score INTEGER,
      percentage REAL,
      started_at TEXT NOT NULL,
      submitted_at TEXT,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_questions (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL,
      question_index INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      question_text TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      explanation TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      concept TEXT NOT NULL,
      FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_guides (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      title TEXT NOT NULL,
      topic TEXT NOT NULL,
      subject TEXT NOT NULL,
      chapter_label TEXT NOT NULL,
      difficulty_level TEXT NOT NULL DEFAULT 'standard',
      sections_json TEXT NOT NULL,
      knowledge_check_answer TEXT NOT NULL,
      knowledge_check_explanation TEXT NOT NULL,
      self_assessments_json TEXT NOT NULL DEFAULT '[]',
      knowledge_check_passed INTEGER NOT NULL DEFAULT 0,
      knowledge_check_selected TEXT,
      knowledge_check_feedback TEXT,
      source_gap_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS knowledge_gaps (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      concept TEXT NOT NULL,
      gap_type TEXT NOT NULL DEFAULT 'conceptual_confusion',
      severity TEXT NOT NULL DEFAULT 'medium',
      mistake_count INTEGER NOT NULL DEFAULT 1,
      mastery_score REAL NOT NULL DEFAULT 35,
      source_mode TEXT NOT NULL,
      recommended_study_focus TEXT NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      last_seen_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS retention_records (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      correct_count INTEGER NOT NULL DEFAULT 0,
      incorrect_count INTEGER NOT NULL DEFAULT 0,
      repeated_mistakes INTEGER NOT NULL DEFAULT 0,
      retention_score REAL NOT NULL DEFAULT 50,
      next_review_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(student_id, subject, topic),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_cache (
      cache_key TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_logs (
      id TEXT PRIMARY KEY,
      student_id TEXT,
      mode TEXT NOT NULL,
      action TEXT NOT NULL,
      agents_used TEXT NOT NULL,
      latency_ms INTEGER NOT NULL,
      tokens_in INTEGER NOT NULL DEFAULT 0,
      tokens_out INTEGER NOT NULL DEFAULT 0,
      validation_passed INTEGER NOT NULL DEFAULT 1,
      cached INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_think_student ON think_sessions(student_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_exams_student ON exams(student_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_study_student ON study_guides(student_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gaps_student ON knowledge_gaps(student_id, resolved, last_seen_at DESC);
  `);
}

function seedDemoData(db: DatabaseSync): void {
  const existing = db
    .prepare("SELECT id FROM students WHERE email = ?")
    .get("anjali@lanos.edu") as { id: string } | undefined;

  if (existing) return;

  const studentId = "student-anjali-demo";
  const now = new Date();
  const iso = (offsetHours: number) =>
    new Date(now.getTime() - offsetHours * 3600 * 1000).toISOString();
  const todayStr = now.toISOString().slice(0, 10);

  db.prepare(
    `INSERT INTO students
      (id, name, email, password_hash, role, academic_level, board, age_group, parental_consent_verified,
       preferred_language, notifications_enabled, difficulty_level, streak_days, last_active_date,
       subjects_studied_json, topics_attempted_json, created_at)
     VALUES (?, ?, ?, ?, 'student', ?, ?, ?, 1, ?, 1, 'standard', 12, ?, ?, ?, ?)`
  ).run(
    studentId,
    "Anjali Nair",
    "anjali@lanos.edu",
    hashSeedPassword("lanos-demo"),
    "Class 10",
    "SCERT Kerala",
    "13_to_15",
    "English",
    todayStr,
    JSON.stringify(["Physics", "Biology", "Chemistry", "Maths"]),
    JSON.stringify([
      "Ohm's law",
      "Photosynthesis",
      "Refraction of light",
      "Chemical reactions & equations",
      "Quadratic equations",
    ]),
    iso(240)
  );

  // Seed Think sessions matching Figma History aesthetics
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
        D: "Reverses the biochemical requirement: splitting water and fixing CO2 require captured light energy.",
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
    {
      id: "think-seed-rotational",
      input: "Rotational motion doubts",
      topic: "Rotational motion doubts",
      subject: "Physics",
      academicLabel: "Class 10 · Physics",
      question:
        "Why is a door handle placed as far away from the hinges as possible instead of near the middle of the door?",
      options: [
        { id: "A", text: "Because the metal handle becomes lighter further from the hinges." },
        { id: "B", text: "Because increasing the perpendicular distance from the pivot increases the turning effect (torque) for the same force." },
        { id: "C", text: "Because air resistance is lower at the outer edge of the door." },
        { id: "D", text: "Because hinges only rotate when pulled from the edge." },
      ],
      correct: "B",
      concept: "Torque and lever arm distance",
      misconceptions: {
        A: "Mass does not depend on distance from hinges.",
        B: "Correctly connects lever arm length with rotational turning moment.",
        C: "Air resistance is actually slightly higher where linear speed is larger.",
        D: "Hinges can rotate from any push, just requiring greater force closer to the axis.",
      },
      hints: [
        "Try imagining pushing a heavy door right next to its hinges versus at its outer edge.",
        "How does distance from the pivot change the turning effect produced by the same push?",
        "Think of the lever rule: Turning effect = Force × perpendicular distance from pivot.",
      ],
      mastery:
        "Torque equals force multiplied by perpendicular distance from the axis of rotation, so maximizing distance minimizes required effort.",
      updatedAt: iso(26),
    },
  ];

  const insertThink = db.prepare(`
    INSERT INTO think_sessions
      (id, student_id, original_input, topic, subject, academic_label, question, options_json,
       correct_option, reasoning_prompt, initial_nudge, difficulty, concept, misconception_map_json,
       progressive_hints_json, mastery_explanation, selected_option, attempts_count, hints_used,
       solved, reveal_answer, messages_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'medium', ?, ?, ?, ?, NULL, 0, 0, 0, 0, '[]', ?, ?)
  `);

  for (const t of seedThink) {
    insertThink.run(
      t.id,
      studentId,
      t.input,
      t.topic,
      t.subject,
      t.academicLabel,
      t.question,
      JSON.stringify(t.options),
      t.correct,
      "Before locking in your answer, explain in a sentence why you believe this option makes logical sense.",
      "Compare each option carefully — look for the scientific cause rather than a surface coincidence.",
      t.concept,
      JSON.stringify(t.misconceptions),
      JSON.stringify(t.hints),
      t.mastery,
      t.updatedAt,
      t.updatedAt
    );
  }

  // Seed a sample active Physics Exam matching the Figma Exam screen ("A convex lens has a focal length of 20 cm...")
  const examId = "exam-seed-optics-10";
  db.prepare(
    `INSERT INTO exams
      (id, student_id, exam_title, topic, subject, academic_label, total_questions, duration_seconds, status, answers_json, started_at)
     VALUES (?, ?, ?, ?, ?, ?, 10, 900, 'in_progress', '{}', ?)`
  ).run(
    examId,
    studentId,
    "Refraction & Lenses Examination",
    "Optics – Lenses & Refraction",
    "Physics",
    "Physics · Class 10",
    now.toISOString()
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

  const insertQ = db.prepare(`
    INSERT INTO exam_questions
      (id, exam_id, question_index, question_id, question_text, options_json, correct_answer, explanation, difficulty, concept)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  opticsQuestions.forEach((q, idx) => {
    insertQ.run(
      `eq-seed-${idx + 1}`,
      examId,
      idx,
      q.id,
      q.q,
      JSON.stringify(q.opts),
      q.ans,
      q.exp,
      q.diff,
      q.concept
    );
  });

  // Seed 1 historical submitted exam so Profile Avg Score & Tests Taken have real grounded history
  const pastExamId = "exam-seed-bio-past";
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

  db.prepare(
    `INSERT INTO exams
      (id, student_id, exam_title, topic, subject, academic_label, total_questions, duration_seconds, status, answers_json, evaluation_json, score, percentage, started_at, submitted_at)
     VALUES (?, ?, 'Photosynthesis Examination', 'Photosynthesis', 'Biology', 'Biology · Class 10', 10, 900, 'submitted', '{}', ?, 8, 80, ?, ?)`
  ).run(pastExamId, studentId, JSON.stringify(pastEval), iso(30), iso(29));

  // Seed Study Guides matching Figma 04 · Notes screen exactly!
  const seedStudies = [
    {
      id: "study-seed-refraction",
      title: "Refraction of light",
      topic: "Refraction of light",
      subject: "Physics",
      chapterLabel: "NCERT Ch. 9 · 10 sections",
      updatedAt: iso(3),
      sections: {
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
      },
      kcAnswer: "B",
      kcExp: "Air has a lower refractive index than water, so light speeds up on entering air and bends away from the normal.",
    },
    {
      id: "study-seed-chem-reactions",
      title: "Chemical reactions & equations",
      topic: "Chemical reactions & equations",
      subject: "Chemistry",
      chapterLabel: "NCERT Ch. 1 · 10 sections",
      updatedAt: iso(25),
      sections: {
        title: "Chemical reactions & equations",
        subject: "Chemistry",
        topic: "Chemical reactions & equations",
        chapter_label: "NCERT Ch. 1 · 10 sections",
        introduction:
          "Whenever milk turns sour, iron rusts, or wood burns, atoms rearrange into brand-new substances. Here you will discover how to spot a chemical change and why balancing equations is really about respecting conservation of matter.",
        basic_concepts: [
          "Reactants are starting substances; products are new substances formed after bonds break and reform.",
          "Atoms are never created or destroyed in a chemical reaction — only rearranged.",
          "Coefficients in front of formulas adjust molecule counts without changing chemical identity.",
        ],
        important_terms: [
          { term: "Reactants", meaning: "Substances that undergo chemical change on the left side of an equation." },
          { term: "Products", meaning: "New substances formed on the right side of an equation." },
          { term: "Law of Conservation of Mass", meaning: "Total mass and atom count of every element must remain equal before and after a reaction." },
          { term: "Oxidation", meaning: "Gain of oxygen or loss of hydrogen/electrons by a substance." },
        ],
        step_by_step_explanation: [
          {
            step_number: 1,
            title: "Spot evidence of a chemical change",
            explanation: "Look for color change, gas evolution, precipitate formation, or temperature shift rather than simple melting or tearing.",
            check_in_thought: "Is melting ice a chemical reaction or a physical change? Why?",
          },
          {
            step_number: 2,
            title: "Write the skeletal equation",
            explanation: "Translate names into accurate chemical formulas first (for example, Mg + O2 -> MgO).",
            check_in_thought: "Why aren't we allowed to change O2 into O just to make the numbers match?",
          },
          {
            step_number: 3,
            title: "Balance atom counts using coefficients",
            explanation: "Count each element on both sides and place whole numbers in front of formulas until both sides match (2Mg + O2 -> 2MgO).",
            check_in_thought: "In 2MgO, how many magnesium atoms and how many oxygen atoms are present?",
          },
        ],
        conceptual_understanding:
          "Balancing equations isn't an arbitrary maths puzzle — it is the bookkeeping proof that every single atom present before the reaction still exists afterward.",
        guiding_questions: [
          "Why does changing a subscript like H2O to H2O2 break the chemistry of an equation?",
          "How can you distinguish a combination reaction from a displacement reaction by inspecting the reactants?",
        ],
        examples: [
          {
            title: "Burning magnesium ribbon",
            scenario: "2Mg(s) + O2(g) -> 2MgO(s) produces dazzling white light and white ash.",
            connection: "Two reactants combine into a single product — a classic combination and oxidation reaction.",
          },
        ],
        practice_activities: [
          {
            id: "chem-act-1",
            prompt: "Count the Fe, H, and O atoms on both sides of Fe + H2O -> Fe3O4 + H2, then find the coefficients that balance all three elements.",
            hint: "Start with the compound containing the most atoms (Fe3O4).",
          },
        ],
        self_assessment_prompt:
          "Explain in your own words why we must balance chemical equations and why we change coefficients instead of subscripts.",
        knowledge_check: {
          question: "Why must a chemical equation be balanced?",
          options: {
            A: "To make both sides look neat",
            B: "To satisfy the law of conservation of mass so atom counts remain equal",
            C: "To create extra atoms for products",
            D: "To increase the speed of the reaction",
          },
          concept: "Law of conservation of mass in balancing equations",
        },
      },
      kcAnswer: "B",
      kcExp: "Matter cannot be created or destroyed in chemical reactions, so every element must have identical atom counts on both sides.",
    },
    {
      id: "study-seed-quadratics",
      title: "Quadratic equations",
      topic: "Quadratic equations",
      subject: "Maths",
      chapterLabel: "NCERT Ch. 4 · 10 sections",
      updatedAt: iso(50),
      sections: {
        title: "Quadratic equations",
        subject: "Maths",
        topic: "Quadratic equations",
        chapter_label: "NCERT Ch. 4 · 10 sections",
        introduction:
          "Quadratic equations appear wherever change accelerates — from the arc of a thrown basketball to optimizing the area of a garden. Learn how the structure ax² + bx + c = 0 lets you predict solutions before even solving.",
        basic_concepts: [
          "Standard form is ax² + bx + c = 0 where a ≠ 0.",
          "Roots (solutions) are the x-values where the parabola crosses the x-axis.",
          "The discriminant D = b² - 4ac reveals how many real roots exist.",
        ],
        important_terms: [
          { term: "Quadratic Equation", meaning: "A degree-2 polynomial equation of the form ax² + bx + c = 0 (a ≠ 0)." },
          { term: "Roots", meaning: "Values of x that make the equation equal to zero." },
          { term: "Discriminant (D)", meaning: "The expression b² - 4ac inside the square root of the quadratic formula." },
        ],
        step_by_step_explanation: [
          {
            step_number: 1,
            title: "Recognize standard form",
            explanation: "Move all terms to one side so you can clearly identify a, b, and c with their signs.",
            check_in_thought: "If a = 0, why is the equation no longer quadratic?",
          },
          {
            step_number: 2,
            title: "Inspect the discriminant D = b² - 4ac",
            explanation: "If D > 0, there are 2 distinct real roots; D = 0 gives 1 repeated real root; D < 0 means no real roots.",
            check_in_thought: "Why does D < 0 prevent real-number roots?",
          },
          {
            step_number: 3,
            title: "Choose Factorisation or Quadratic Formula",
            explanation: "Split the middle term when factors are clean integers, or apply x = (-b ± √D) / (2a) for any quadratic.",
            check_in_thought: "Why can splitting the middle term save time on x² - 5x + 6 = 0?",
          },
        ],
        conceptual_understanding:
          "Factorising, completing the square, and the quadratic formula are three paths to the exact same geometric points where a parabola meets y = 0.",
        guiding_questions: [
          "How does changing the sign of b² - 4ac change the graph of y = ax² + bx + c?",
          "Why does setting (x - 2)(x - 3) = 0 tell us immediately that either x - 2 = 0 or x - 3 = 0?",
        ],
        examples: [
          {
            title: "Solving x² - 5x + 6 = 0",
            scenario: "Find two numbers multiplying to +6 and adding to -5: -2 and -3, giving (x - 2)(x - 3) = 0.",
            connection: "Each factor equals zero at x = 2 and x = 3.",
          },
        ],
        practice_activities: [
          {
            id: "math-act-1",
            prompt: "Compute the discriminant D for 2x² - 4x + 2 = 0 and explain what it tells you about the roots before solving.",
            hint: "Substitute a = 2, b = -4, c = 2 carefully into b² - 4ac.",
          },
        ],
        self_assessment_prompt:
          "Explain in your own words what the discriminant D = b² - 4ac tells us and why we check it first.",
        knowledge_check: {
          question: "If a quadratic equation has discriminant D = 0, what is true about its roots?",
          options: {
            A: "It has two distinct real roots",
            B: "It has two equal (repeated) real roots",
            C: "It has no real roots",
            D: "It has three real roots",
          },
          concept: "Nature of roots from discriminant",
        },
      },
      kcAnswer: "B",
      kcExp: "When D = 0, ±√D becomes 0, so both roots collapse to the single repeated real value -b / (2a).",
    },
  ];

  const insertStudy = db.prepare(`
    INSERT INTO study_guides
      (id, student_id, title, topic, subject, chapter_label, difficulty_level, sections_json,
       knowledge_check_answer, knowledge_check_explanation, self_assessments_json,
       knowledge_check_passed, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'standard', ?, ?, ?, '[]', 0, ?, ?)
  `);

  for (const s of seedStudies) {
    insertStudy.run(
      s.id,
      studentId,
      s.title,
      s.topic,
      s.subject,
      s.chapterLabel,
      JSON.stringify(s.sections),
      s.kcAnswer,
      s.kcExp,
      s.updatedAt,
      s.updatedAt
    );
  }

  // Seed 1 active knowledge gap linking Exam -> Study
  db.prepare(
    `INSERT INTO knowledge_gaps
      (id, student_id, subject, topic, concept, gap_type, severity, mistake_count, mastery_score,
       source_mode, recommended_study_focus, resolved, last_seen_at)
     VALUES (?, ?, 'Biology', 'Photosynthesis', 'Role of chlorophyll & light reaction',
             'conceptual_confusion', 'medium', 2, 50, 'exam',
             'Explore how chlorophyll captures sunlight energy to drive glucose synthesis.', 0, ?)`
  ).run("gap-seed-chlorophyll", studentId, iso(29));

  // Seed retention records
  const insertRet = db.prepare(`
    INSERT INTO retention_records
      (id, student_id, subject, topic, correct_count, incorrect_count, repeated_mistakes, retention_score, next_review_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertRet.run("ret-seed-1", studentId, "Physics", "Refraction of light", 7, 1, 0, 88, iso(-48), iso(3));
  insertRet.run("ret-seed-2", studentId, "Biology", "Photosynthesis", 8, 2, 1, 74, iso(-12), iso(29));
  insertRet.run("ret-seed-3", studentId, "Chemistry", "Chemical reactions & equations", 6, 1, 0, 85, iso(-72), iso(25));
}

export function getDb(): DatabaseSync {
  if (globalForDb.__lanosSqliteDb) {
    return globalForDb.__lanosSqliteDb;
  }

  const defaultDbPath =
    process.env.VERCEL === "1" ? "/tmp/lanos.db" : "./data/lanos.db";
  const dbPath = path.resolve(
    process.cwd(),
    process.env.LANOS_DB_PATH || defaultDbPath
  );
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  initSchema(db);
  seedDemoData(db);

  globalForDb.__lanosSqliteDb = db;
  return db;
}
