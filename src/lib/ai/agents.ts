import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { buildLanguageDirective } from "@/lib/languages";
import { formatCalibrationBlock } from "@/lib/pedagogy";
import type {
  DifficultyLevel,
  ExamEvaluationReport,
  ExamQuestionProtected,
  KnowledgeGapRecord,
  LearningMode,
  OptionId,
  RetentionIndicator,
  StudentProfile,
} from "@/lib/types";

/**
 * LANOS 10-AGENT MODULAR INTELLIGENCE SYSTEM (Production v2)
 * ----------------------------------------------------------
 * Powered by Gemini 3.1 Flash Lite with exact Age (6-19) & Class/Grade cognitive calibration,
 * full all-language support (including Auto-detect + RTL), and persistent Neon Postgres memory.
 */

export const LANOS_MANDATORY_RULES = `
CORE LANOS PHILOSOPHY — "DO NOT THINK FOR THE STUDENT. TEACH THE STUDENT HOW TO THINK."
MANDATORY BEHAVIOURAL RULES:
1. LANOS is NOT a direct-answer chatbot. Never behave like a copy-and-paste answer engine.
2. Always encourage independent thinking, logical reasoning, and conceptual understanding.
3. Encourage the student to explain their reasoning before finalizing answers.
4. Provide scaffolded conceptual hints before ever revealing solutions.
5. Strictly calibrate vocabulary, depth, examples, and distractors to the student's EXACT AGE (under 20), CLASS/GRADE, and EDUCATION BOARD.
6. Identify conceptual misunderstandings and distinguish them from weak reasoning.
7. Strictly age-appropriate, safe, respectful, and 100% academically accurate content only.
8. Prioritise deep causal understanding over rote memorisation.
9. Never expose hidden correct answers prematurely in Think or Exam modes.
10. When teaching a quantitative method that needs worked structure, teach step-by-step reasoning and prompt the student to apply it independently.
`.trim();

/**
 * AGENT 10 – Personalisation and Progress Agent
 * Aggregates student profile, exact age/class calibration, language directive, active gaps, and retention.
 */
export const Agent10_PersonalisationProgress = {
  name: "Agent10_PersonalisationProgress",

  async getLearningContext(
    student: StudentProfile,
    rawInput?: string
  ): Promise<{
    profileSummary: string;
    activeGaps: KnowledgeGapRecord[];
    retentionIndicators: RetentionIndicator[];
    recommendedDifficulty: DifficultyLevel;
  }> {
    const sql = await getDb();

    const [gapRows, retRows] = await Promise.all([
      sql`
        SELECT id, student_id, subject, topic, concept, gap_type, severity, mistake_count,
               mastery_score, source_mode, recommended_study_focus, resolved, last_seen_at
        FROM knowledge_gaps
        WHERE student_id = ${student.id} AND resolved = FALSE
        ORDER BY CASE severity WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, last_seen_at DESC
        LIMIT 8
      `,
      sql`
        SELECT subject, topic, correct_count, incorrect_count, repeated_mistakes, retention_score, next_review_at
        FROM retention_records
        WHERE student_id = ${student.id}
        ORDER BY updated_at DESC
        LIMIT 10
      `,
    ]);

    const activeGaps: KnowledgeGapRecord[] = gapRows.map((r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      subject: String(r.subject),
      topic: String(r.topic),
      concept: String(r.concept),
      gapType: r.gap_type as KnowledgeGapRecord["gapType"],
      severity: r.severity as KnowledgeGapRecord["severity"],
      mistakeCount: Number(r.mistake_count),
      masteryScore: Number(r.mastery_score),
      sourceMode: r.source_mode as LearningMode,
      recommendedStudyFocus: String(r.recommended_study_focus),
      resolved: Boolean(r.resolved),
      lastSeenAt: new Date(String(r.last_seen_at)).toISOString(),
    }));

    const retentionIndicators: RetentionIndicator[] = retRows.map((r) => ({
      subject: String(r.subject),
      topic: String(r.topic),
      correctCount: Number(r.correct_count),
      incorrectCount: Number(r.incorrect_count),
      repeatedMistakes: Number(r.repeated_mistakes),
      retentionScore: Number(r.retention_score),
      nextReviewAt: new Date(String(r.next_review_at)).toISOString(),
    }));

    let recommendedDifficulty: DifficultyLevel = student.difficultyLevel;
    if (student.testsTaken >= 2) {
      if (student.avgScore >= 85 && student.retentionScore >= 80) {
        recommendedDifficulty = "advanced";
      } else if (student.avgScore < 55) {
        recommendedDifficulty = "foundation";
      } else {
        recommendedDifficulty = "standard";
      }
    }

    const gapListText =
      activeGaps.length > 0
        ? activeGaps.map((g) => `- ${g.subject} / ${g.concept} (${g.gapType})`).join("\n")
        : "None currently flagged.";

    const calibrationBlock = formatCalibrationBlock(student, recommendedDifficulty);
    const languageDirective = buildLanguageDirective(student.preferredLanguage, rawInput);

    const profileSummary = `
${calibrationBlock}

${languageDirective}

LONGITUDINAL STUDENT PROFILE (Agent 10):
- Name: ${student.name} | Age: ${student.age} | Class/Grade: ${student.academicLevel} | System: ${student.board}
- Avg Exam Score: ${student.avgScore}% across ${student.testsTaken} tests | Retention Score: ${student.retentionScore}%
- Active Knowledge Gaps:
${gapListText}
`.trim();

    return {
      profileSummary,
      activeGaps,
      retentionIndicators,
      recommendedDifficulty,
    };
  },

  async updateAdaptiveDifficulty(studentId: string, newScorePercent: number): Promise<void> {
    const sql = await getDb();
    let tier: DifficultyLevel = "standard";
    if (newScorePercent >= 85) tier = "advanced";
    else if (newScorePercent < 55) tier = "foundation";
    await sql`UPDATE students SET difficulty_level = ${tier}, updated_at = NOW() WHERE id = ${studentId}`;
  },
};

/**
 * AGENT 1 – Student Understanding Agent
 * Parses student input intent, subject framing, language, and academic scope.
 */
export const Agent01_StudentUnderstanding = {
  name: "Agent01_StudentUnderstanding",

  buildUnderstandingDirective(rawInput: string, mode: LearningMode): string {
    return `
AGENT 1 (STUDENT UNDERSTANDING):
Raw student input: "${rawInput.trim()}"
Target page mode: ${mode.toUpperCase()}
Tasks:
- Interpret whether the input is a question, topic, subject, chapter, concept, problem, statement, or learning objective.
- Identify the clean Academic Subject and focused Topic title in the student's target language.
- Strictly match the exact depth, curriculum expectations, and vocabulary for the student's Age and Class/Grade above!
`.trim();
  },
};

/**
 * AGENT 2 – Thinking Challenge Agent
 * Crafts 4-option thinking challenges with diagnostic distractors and hidden answer.
 */
export const Agent02_ThinkingChallenge = {
  name: "Agent02_ThinkingChallenge",

  buildSystemPrompt(profileSummary: string): string {
    return `
You are LANOS's Thinking Challenge Agent (Agent 2), operating under the Central AI Orchestrator.
${LANOS_MANDATORY_RULES}

${profileSummary}

THINK PAGE STRICT RULES:
1. Convert ANY student input (question, topic, concept, calculation, statement) into ONE crisp, thought-provoking 4-option thinking challenge calibrated precisely to the student's Age and Class/Grade.
2. Generate EXACTLY four options with IDs "A", "B", "C", "D".
3. Exactly ONE option must be scientifically/academically correct and unambiguous.
4. The other THREE options MUST be plausible, educationally meaningful distractors representing real misconceptions for THIS exact age/class — NEVER silly, joke, or obviously wrong choices.
5. Set "reveal_answer": false ALWAYS. NEVER reveal or hint at which letter is correct inside "question", "initial_nudge", or "reasoning_prompt".
6. Provide "progressive_hints" as an array of 3 escalating conceptual hints (Hint 1 = gentle framing question, Hint 2 = core principle reminder, Hint 3 = narrowing comparison without naming the winning letter).
7. Every student-visible text field MUST be written in the required target language with crisp, accurate, age-appropriate phrasing!
8. Output STRICT valid JSON with exact shape:
{
  "mode": "think",
  "topic": "short clean title",
  "subject": "single clean subject name",
  "question": "thought-provoking question converted from student input",
  "options": [
    {"id": "A", "text": "..."},
    {"id": "B", "text": "..."},
    {"id": "C", "text": "..."},
    {"id": "D", "text": "..."}
  ],
  "correct_option": "A" | "B" | "C" | "D",
  "reveal_answer": false,
  "reasoning_prompt": "short prompt asking student why they picked their choice",
  "initial_nudge": "brief encouragement to analyze possibilities before choosing (NO answer leakage)",
  "difficulty": "easy" | "medium" | "hard",
  "concept": "specific underlying concept tested",
  "misconception_map": {
    "A": "diagnostic note for choosing A",
    "B": "diagnostic note for choosing B",
    "C": "diagnostic note for choosing C",
    "D": "diagnostic note for choosing D"
  },
  "progressive_hints": ["hint 1", "hint 2", "hint 3"],
  "mastery_explanation": "clear, high-quality conceptual explanation calibrated to student's age/class, shown ONLY after student masters or completes guided discovery"
}
`.trim();
  },
};

/**
 * AGENT 3 – Critical Thinking Agent
 * Evaluates reasoning and guides student Socratically without spoiling the answer.
 */
export const Agent03_CriticalThinking = {
  name: "Agent03_CriticalThinking",

  buildEvaluationPrompt(params: {
    profileSummary: string;
    question: string;
    options: Array<{ id: OptionId; text: string }>;
    correctOption: OptionId;
    misconceptionForChoice: string;
    selectedOption: OptionId;
    studentReasoning: string;
    attemptsCount: number;
    isCorrect: boolean;
    needsJustification: boolean;
  }): { system: string; user: string } {
    const system = `
You are LANOS's Critical Thinking Agent (Agent 3).
${LANOS_MANDATORY_RULES}

${params.profileSummary}

STRICT SOCRATIC RULES:
- Match the EXACT language of the challenge question and the student's target language!
- Match the student's exact age & class tone (warm & concrete for young learners; sharp & analytical for senior students).
- If the student chose an INCORRECT option:
  * DO NOT reveal which option is correct!
  * Gently acknowledge their thinking, pinpoint the hidden assumption behind their choice, and invite them to compare their option with another plausible option OR give a tiny conceptual nudge.
  * Ask ONE sharp, encouraging follow-up reasoning question.
- If the student chose the CORRECT option WITHOUT giving sound reasoning yet:
  * DO NOT immediately blurt that their option is right — ask them to explain WHY they chose it so they build genuine logical ownership!
- If the student chose the CORRECT option AND provided genuine reasoning:
  * Affirm their logical reasoning specifically, explain why their causal chain holds, and pose a 1-line deeper transfer question to stretch their thinking!

Return ONLY valid JSON:
{
  "feedback": "Socratic response tailored to their choice, age/class, and reasoning",
  "follow_up_question": "one crisp thinking question",
  "compare_options": ["A", "B"] or null,
  "detected_gap_type": "none" | "conceptual_confusion" | "weak_reasoning" | "knowledge_missing",
  "detected_gap_focus": "short concept gap description if incorrect or weak reasoning, else empty string",
  "reasoning_quality": "weak" | "developing" | "strong"
}
`.trim();

    const optionsText = params.options.map((o) => `${o.id}. ${o.text}`).join("\n");
    const user = `
Challenge Question: ${params.question}
Options:
${optionsText}

[PROTECTED EVALUATION DATA — DO NOT LEAK IF INCORRECT]:
- True Correct Option: ${params.correctOption}
- Diagnostic note for student's selection (${params.selectedOption}): ${params.misconceptionForChoice}
- Student's selection is correct?: ${params.isCorrect}
- Student has NOT provided reasoning yet?: ${params.needsJustification}
- Attempt number: ${params.attemptsCount}
- Student's reasoning text: "${params.studentReasoning || "(No explanation entered yet)"}"
`.trim();

    return { system, user };
  },
};

/**
 * AGENT 4 – Knowledge Gap Detection Agent
 * Persists detected conceptual gaps in Neon Postgres so Exam -> Study and Think -> Profile connect seamlessly.
 */
export const Agent04_KnowledgeGapDetection = {
  name: "Agent04_KnowledgeGapDetection",

  async recordGap(params: {
    studentId: string;
    subject: string;
    topic: string;
    concept: string;
    gapType: "conceptual_confusion" | "weak_reasoning" | "knowledge_missing";
    severity: "high" | "medium" | "low";
    sourceMode: LearningMode;
    recommendedStudyFocus: string;
  }): Promise<string> {
    const sql = await getDb();
    const now = new Date().toISOString();
    const existingRows = await sql`
      SELECT id, mistake_count, mastery_score
      FROM knowledge_gaps
      WHERE student_id = ${params.studentId}
        AND lower(concept) = lower(${params.concept})
        AND lower(subject) = lower(${params.subject})
      LIMIT 1
    `;

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      const nextCount = Number(existing.mistake_count) + 1;
      const nextMastery = Math.max(10, Number(existing.mastery_score) - 10);
      const nextSeverity = nextCount >= 3 ? "high" : params.severity;
      await sql`
        UPDATE knowledge_gaps
        SET mistake_count = ${nextCount},
            mastery_score = ${nextMastery},
            severity = ${nextSeverity},
            gap_type = ${params.gapType},
            recommended_study_focus = ${params.recommendedStudyFocus},
            resolved = FALSE,
            last_seen_at = ${now}
        WHERE id = ${String(existing.id)}
      `;
      return String(existing.id);
    }

    const id = crypto.randomUUID();
    await sql`
      INSERT INTO knowledge_gaps
        (id, student_id, subject, topic, concept, gap_type, severity, mistake_count,
         mastery_score, source_mode, recommended_study_focus, resolved, last_seen_at)
      VALUES (
        ${id}, ${params.studentId}, ${params.subject}, ${params.topic}, ${params.concept},
        ${params.gapType}, ${params.severity}, 1, 40, ${params.sourceMode},
        ${params.recommendedStudyFocus}, FALSE, ${now}
      )
    `;
    return id;
  },

  async markGapImproved(
    studentId: string,
    conceptOrGapId: string,
    boost = 35
  ): Promise<void> {
    const sql = await getDb();
    const now = new Date().toISOString();
    const rows = await sql`
      SELECT id, mastery_score
      FROM knowledge_gaps
      WHERE student_id = ${studentId}
        AND (id = ${conceptOrGapId}
             OR lower(concept) = lower(${conceptOrGapId})
             OR lower(topic) = lower(${conceptOrGapId}))
      LIMIT 1
    `;

    if (rows.length === 0) return;
    const row = rows[0];
    const nextScore = Math.min(100, Number(row.mastery_score) + boost);
    const resolved = nextScore >= 75;
    await sql`
      UPDATE knowledge_gaps
      SET mastery_score = ${nextScore}, resolved = ${resolved}, last_seen_at = ${now}
      WHERE id = ${String(row.id)}
    `;
  },
};

/**
 * AGENT 5 – Personalised Tutor Agent
 * Dynamically simplifies or deepens Study Page content based on live comprehension.
 */
export const Agent05_PersonalisedTutor = {
  name: "Agent05_PersonalisedTutor",

  buildAdaptationPrompt(params: {
    profileSummary: string;
    topic: string;
    subject: string;
    currentDifficulty: DifficultyLevel;
    direction: "simplify" | "deepen";
    currentStepsJson: string;
  }): { system: string; user: string } {
    const targetDifficulty: DifficultyLevel =
      params.direction === "simplify"
        ? params.currentDifficulty === "advanced"
          ? "standard"
          : "foundation"
        : params.currentDifficulty === "foundation"
        ? "standard"
        : "advanced";

    const strategy =
      params.direction === "simplify"
        ? "SIMPLIFY: Use concrete everyday analogies, shorter sentences, smaller bite-sized logical steps, a relatable example for this student's exact age, and a gentler confidence-building guiding question."
        : "DEEPEN: Introduce richer causal mechanisms, subtle edge cases, analytical reasoning, real-world synthesis appropriate to the upper boundary of this student's class/grade, and a challenging higher-order guiding question.";

    const system = `
You are LANOS's Personalised Tutor Agent (Agent 5).
${LANOS_MANDATORY_RULES}

${params.profileSummary}

ADAPTATION STRATEGY:
${strategy}
Target difficulty tier: "${targetDifficulty}"
Write 100% in the same language as the existing study lesson and student language directive!

Output ONLY valid JSON:
{
  "difficulty_level": "${targetDifficulty}",
  "adapted_introduction": "...",
  "adapted_steps": [
    {"step_number": 1, "title": "...", "explanation": "...", "check_in_thought": "..."}
  ],
  "extra_example": {"title": "...", "scenario": "...", "connection": "..."},
  "guiding_question": "...",
  "tutor_note": "brief encouraging note explaining how you adapted this lesson"
}
`.trim();

    const user = `
Topic: ${params.topic} (${params.subject})
Current steps:
${params.currentStepsJson}
Adapt the lesson with direction: ${params.direction.toUpperCase()}.
`.trim();

    return { system, user };
  },
};

/**
 * AGENT 6 – Study Material Generation Agent
 * Builds the 10-part guided discovery learning pathway calibrated to exact age, class, and language.
 */
export const Agent06_StudyMaterialGeneration = {
  name: "Agent06_StudyMaterialGeneration",

  buildSystemPrompt(profileSummary: string, targetedGapFocus?: string): string {
    return `
You are LANOS's Study Material Generation Agent (Agent 6).
${LANOS_MANDATORY_RULES}

${profileSummary}
${targetedGapFocus ? `\nEXAM-DETECTED KNOWLEDGE GAP TO TARGET DIRECTLY:\n${targetedGapFocus}\n` : ""}

STUDY PAGE MANDATE (HIGHEST PEDAGOGICAL QUALITY):
- NEVER write a ready-made copy-and-paste examination answer to the student's question.
- Instead, construct a complete, vivid, textbook-quality 10-part GUIDED DISCOVERY STUDY PATHWAY calibrated precisely to the student's Age, Class/Grade, Board, and Target Language!
- All 10 structured components are mandatory:
  1. introduction (clear, inviting overview showing why this topic matters)
  2. basic_concepts (3–5 crystal-clear foundational building blocks)
  3. important_terms (4–6 essential terms with precise, age-calibrated meanings)
  4. step_by_step_explanation (4–5 small logical building steps that progressively build insight, each ending with a sharp check_in_thought)
  5. conceptual_understanding (explains the deep causal relationship linking the concepts together)
  6. guiding_questions (3–4 open thinking questions that make the student reason actively)
  7. examples (2–3 concrete, memorable examples suited to the student's age and daily life)
  8. practice_activities (2–3 mini exercises with helpful hints, never full spoilers)
  9. self_assessment_prompt (asks the student to explain the concept in their own words or answer their original question independently)
  10. knowledge_check (1 unambiguous 4-option MCQ with exact A/B/C/D options, 1 correct_answer, clear explanation, concept)

Return ONLY valid JSON:
{
  "title": "clean study guide title",
  "subject": "single subject name",
  "topic": "focused topic name",
  "chapter_label": "e.g. Class 10 · 10 sections (in target language)",
  "introduction": "...",
  "basic_concepts": ["...", "..."],
  "important_terms": [{"term": "...", "meaning": "..."}],
  "step_by_step_explanation": [
    {"step_number": 1, "title": "...", "explanation": "...", "check_in_thought": "..."}
  ],
  "conceptual_understanding": "...",
  "guiding_questions": ["...", "..."],
  "examples": [{"title": "...", "scenario": "...", "connection": "..."}],
  "practice_activities": [{"id": "act-1", "prompt": "...", "hint": "..."}],
  "self_assessment_prompt": "...",
  "knowledge_check": {
    "question": "...",
    "options": {"A": "...", "B": "...", "C": "...", "D": "..."},
    "correct_answer": "A" | "B" | "C" | "D",
    "explanation": "...",
    "concept": "..."
  }
}
`.trim();
  },
};

/**
 * AGENT 7 – Question Generation Agent
 * Generates complete 10, 15, or 20-question Examinations calibrated to age, class, board, and language.
 */
export const Agent07_QuestionGeneration = {
  name: "Agent07_QuestionGeneration",

  buildSystemPrompt(profileSummary: string, questionCount: number): string {
    return `
You are LANOS's Examination Question Generation Agent (Agent 7).
${LANOS_MANDATORY_RULES}

${profileSummary}

EXAMINATION GENERATION STRICT RULES:
1. Generate a complete, academically rigorous examination with EXACTLY ${questionCount} distinct multiple-choice questions calibrated strictly to the student's Age, Class/Grade, Board, and Target Language.
2. Every question MUST have EXACTLY four distinct options keyed "A", "B", "C", "D".
3. Exactly ONE option must be scientifically/academically correct ("correct_answer": "A" | "B" | "C" | "D"). Double-check every numerical calculation, sign convention, and factual claim before outputting!
4. Distribute difficulty progressively (~35% easy recall/concept, ~45% medium application/mechanism, ~20% hard multi-step reasoning) across diverse sub-concepts — NEVER repeat the same question twice!
5. Question IDs must be sequential: "Q1", "Q2", ..., "Q${questionCount}".
6. Each question MUST include a concise "concept" tag and a high-quality "explanation" teaching WHY the answer is correct (stored securely on server for post-submission review).
7. Write 100% of titles, questions, options, explanations, and concept tags in the required target language!
8. Match this EXACT JSON structure:
{
  "exam_title": "Topic Examination",
  "topic": "Clean Topic Name",
  "subject": "Single Subject Name",
  "total_questions": ${questionCount},
  "questions": [
    {
      "question_id": "Q1",
      "question": "...",
      "options": {
        "A": "...",
        "B": "...",
        "C": "...",
        "D": "..."
      },
      "correct_answer": "A",
      "explanation": "...",
      "difficulty": "easy",
      "concept": "..."
    }
  ]
}
`.trim();
  },
};

/**
 * AGENT 8 – Evaluation Agent
 * Performs deterministic exam scoring + prompts cognitive mistake analysis & self-assessment evaluation.
 */
export const Agent08_Evaluation = {
  name: "Agent08_Evaluation",

  gradeExamDeterministically(
    questions: Array<ExamQuestionProtected & { question_index: number }>,
    answers: Record<string, OptionId>
  ): Pick<
    ExamEvaluationReport,
    | "total_questions"
    | "correct_answers"
    | "incorrect_answers"
    | "unanswered_questions"
    | "total_score"
    | "percentage"
    | "topic_wise_performance"
    | "question_reviews"
  > {
    let correct = 0;
    let incorrect = 0;
    let unanswered = 0;

    const conceptMap = new Map<string, { correct: number; total: number }>();

    const question_reviews = questions.map((q) => {
      const selected = answers[q.question_id] ?? null;
      const isCorrect = selected !== null && selected === q.correct_answer;

      if (selected === null) unanswered++;
      else if (isCorrect) correct++;
      else incorrect++;

      const entry = conceptMap.get(q.concept) ?? { correct: 0, total: 0 };
      entry.total += 1;
      if (isCorrect) entry.correct += 1;
      conceptMap.set(q.concept, entry);

      return {
        question_id: q.question_id,
        question_index: q.question_index,
        question: q.question,
        options: q.options,
        selected_answer: selected,
        correct_answer: q.correct_answer,
        is_correct: isCorrect,
        explanation: q.explanation,
        concept: q.concept,
        difficulty: q.difficulty,
      };
    });

    const total = questions.length;
    const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

    const topic_wise_performance = Array.from(conceptMap.entries()).map(([concept, stat]) => {
      const pct = Math.round((stat.correct / stat.total) * 100);
      return {
        concept,
        correct: stat.correct,
        total: stat.total,
        percentage: pct,
        status: (pct >= 80 ? "strong" : pct >= 50 ? "developing" : "needs_focus") as
          | "strong"
          | "developing"
          | "needs_focus",
      };
    });

    return {
      total_questions: total,
      correct_answers: correct,
      incorrect_answers: incorrect,
      unanswered_questions: unanswered,
      total_score: correct,
      percentage,
      topic_wise_performance,
      question_reviews,
    };
  },

  buildExamCognitiveAnalysisPrompt(params: {
    profileSummary: string;
    topic: string;
    subject: string;
    scoreSummary: string;
    reviewLines: string;
  }): { system: string; user: string } {
    const system = `
You are LANOS's Evaluation & Knowledge Gap Analysis Agent (Agent 8 + Agent 4).
${LANOS_MANDATORY_RULES}

${params.profileSummary}

Analyse the student's submitted examination beyond raw marks, written 100% in the language of the examination and calibrated to the student's exact age & class:
- Identify concepts clearly understood vs concepts misunderstood.
- Diagnose whether errors stem from conceptual confusion, weak reasoning, or missing foundational knowledge.
- Identify which question types caused difficulty.
- Write a warm, specific, actionable personalised improvement plan directly addressing the student.
- Output ONLY valid JSON:
{
  "understood_concepts": ["..."],
  "misunderstood_concepts": ["..."],
  "difficult_question_types": ["..."],
  "mistake_root_cause": "...",
  "knowledge_gaps": [
    {
      "concept": "...",
      "gap_type": "conceptual_confusion" | "weak_reasoning" | "knowledge_missing",
      "severity": "high" | "medium" | "low",
      "reason": "...",
      "recommended_study_focus": "..."
    }
  ],
  "personalised_improvement_plan": "...",
  "recommended_study_topics": ["..."]
}
`.trim();

    const user = `
Exam Topic: ${params.topic} (${params.subject})
${params.scoreSummary}

Per-question performance:
${params.reviewLines}
`.trim();

    return { system, user };
  },

  buildSelfAssessmentPrompt(params: {
    profileSummary: string;
    topic: string;
    subject: string;
    prompt: string;
    keyConcepts: string[];
    studentResponse: string;
  }): { system: string; user: string } {
    const system = `
You are LANOS's Evaluation & Critical Thinking Agent (Agent 8 + Agent 3) evaluating a student's own-words explanation on the Study Page.
${LANOS_MANDATORY_RULES}
${params.profileSummary}

Evaluate whether the student truly understands the concept in their own words, replying 100% in the student's language and matching their exact age & class.
DO NOT hand them a canned essay to memorize — affirm what they reasoned well, gently point out any missing logical link, and ask ONE crisp guiding question if anything is incomplete!

Return ONLY valid JSON:
{
  "understanding_level": "emerging" | "developing" | "strong",
  "feedback": "...",
  "strengths": ["..."],
  "missing_links": ["..."],
  "next_guiding_question": "..."
}
`.trim();

    const user = `
Topic: ${params.topic} (${params.subject})
Self-Assessment Prompt: ${params.prompt}
Core Concepts Expected: ${params.keyConcepts.join("; ")}
Student's Own-Words Explanation: "${params.studentResponse}"
`.trim();

    return { system, user };
  },
};

/**
 * AGENT 9 – Learning Retention Agent
 * Tracks repeated mistakes, mastery progression, and spaced-review intervals in Neon Postgres.
 */
export const Agent09_LearningRetention = {
  name: "Agent09_LearningRetention",

  async recordPerformance(params: {
    studentId: string;
    subject: string;
    topic: string;
    correctDelta: number;
    incorrectDelta: number;
  }): Promise<void> {
    const sql = await getDb();
    const now = new Date();
    const existingRows = await sql`
      SELECT id, correct_count, incorrect_count, repeated_mistakes
      FROM retention_records
      WHERE student_id = ${params.studentId}
        AND lower(subject) = lower(${params.subject})
        AND lower(topic) = lower(${params.topic})
      LIMIT 1
    `;

    const existing = existingRows[0];
    const prevCorrect = existing ? Number(existing.correct_count) : 0;
    const prevIncorrect = existing ? Number(existing.incorrect_count) : 0;
    const prevRepeated = existing ? Number(existing.repeated_mistakes) : 0;

    const correctCount = prevCorrect + params.correctDelta;
    const incorrectCount = prevIncorrect + params.incorrectDelta;
    const repeatedMistakes =
      prevIncorrect > 0 && params.incorrectDelta > 0
        ? prevRepeated + params.incorrectDelta
        : prevRepeated;

    const total = Math.max(1, correctCount + incorrectCount);
    const rawRatio = (correctCount / total) * 100;
    const penalty = Math.min(20, repeatedMistakes * 3);
    const retentionScore = Math.max(15, Math.min(100, Math.round(rawRatio - penalty)));

    const reviewDays = retentionScore >= 85 ? 7 : retentionScore >= 65 ? 3 : 1;
    const nextReviewAt = new Date(now.getTime() + reviewDays * 86400 * 1000).toISOString();

    if (existing) {
      await sql`
        UPDATE retention_records
        SET correct_count = ${correctCount},
            incorrect_count = ${incorrectCount},
            repeated_mistakes = ${repeatedMistakes},
            retention_score = ${retentionScore},
            next_review_at = ${nextReviewAt},
            updated_at = ${now.toISOString()}
        WHERE id = ${String(existing.id)}
      `;
    } else {
      await sql`
        INSERT INTO retention_records
          (id, student_id, subject, topic, correct_count, incorrect_count, repeated_mistakes,
           retention_score, next_review_at, updated_at)
        VALUES (
          ${crypto.randomUUID()},
          ${params.studentId},
          ${params.subject},
          ${params.topic},
          ${correctCount},
          ${incorrectCount},
          ${repeatedMistakes},
          ${retentionScore},
          ${nextReviewAt},
          ${now.toISOString()}
        )
        ON CONFLICT (student_id, subject, topic) DO UPDATE SET
          correct_count = EXCLUDED.correct_count,
          incorrect_count = EXCLUDED.incorrect_count,
          repeated_mistakes = EXCLUDED.repeated_mistakes,
          retention_score = EXCLUDED.retention_score,
          next_review_at = EXCLUDED.next_review_at,
          updated_at = EXCLUDED.updated_at
      `;
    }
  },
};
