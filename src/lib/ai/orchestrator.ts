import crypto from "node:crypto";
import { getDb, parseJsonCol } from "@/lib/db";
import { touchStudentActivity } from "@/lib/auth";
import { recordAiTelemetry, logServerEvent } from "@/lib/logger";
import { generateStructuredJson } from "./gemini-client";
import {
  buildExamPayloadSchema,
  ExamCognitiveAnalysisSchema,
  sanitizeSocraticLeak,
  StudyAdaptationSchema,
  StudyGuideSchema,
  StudySelfAssessmentEvalSchema,
  ThinkChallengeSchema,
  ThinkSocraticReplySchema,
} from "./validators";
import {
  Agent01_StudentUnderstanding,
  Agent02_ThinkingChallenge,
  Agent03_CriticalThinking,
  Agent04_KnowledgeGapDetection,
  Agent05_PersonalisedTutor,
  Agent06_StudyMaterialGeneration,
  Agent07_QuestionGeneration,
  Agent08_Evaluation,
  Agent09_LearningRetention,
  Agent10_PersonalisationProgress,
} from "./agents";
import type {
  DifficultyLevel,
  ExamEvaluationReport,
  ExamQuestionProtected,
  ExamQuestionPublic,
  ExamSessionPublic,
  OptionId,
  StudentProfile,
  StudyGuidePublic,
  StudySectionsProtected,
  StudySectionsPublic,
  StudySelfAssessmentEntry,
  ThinkInteractionMessage,
  ThinkOption,
  ThinkSessionPublic,
} from "@/lib/types";

/**
 * Strip protected evaluation fields before returning Think session to client.
 */
export function toThinkSessionPublic(row: Record<string, unknown>): ThinkSessionPublic {
  const revealAnswer = Boolean(row.reveal_answer);
  const solved = Boolean(row.solved);
  return {
    id: String(row.id),
    mode: "think",
    originalInput: String(row.original_input),
    topic: String(row.topic),
    subject: String(row.subject),
    academicLabel: String(row.academic_label),
    question: String(row.question),
    options: parseJsonCol<ThinkOption[]>(row.options_json, []),
    reasoningPrompt: String(row.reasoning_prompt),
    initialNudge: String(row.initial_nudge),
    difficulty: (row.difficulty as ThinkSessionPublic["difficulty"]) || "medium",
    revealAnswer,
    ...(revealAnswer || solved
      ? {
          revealedCorrectOption: row.correct_option as OptionId,
          masteryExplanation: String(row.mastery_explanation),
        }
      : {}),
    selectedOption: row.selected_option ? (row.selected_option as OptionId) : undefined,
    attemptsCount: Number(row.attempts_count || 0),
    hintsUsed: Number(row.hints_used || 0),
    solved,
    messages: parseJsonCol<ThinkInteractionMessage[]>(row.messages_json, []),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

/**
 * Strip protected correct_answer & explanation from Study sections before sending to client.
 */
export function toStudyGuidePublic(row: Record<string, unknown>): StudyGuidePublic {
  const rawSections = parseJsonCol<StudySectionsProtected>(
    row.sections_json,
    {} as StudySectionsProtected
  );
  const publicSections: StudySectionsPublic = {
    ...rawSections,
    knowledge_check: {
      question: rawSections.knowledge_check.question,
      options: rawSections.knowledge_check.options,
      concept: rawSections.knowledge_check.concept,
    },
  };

  return {
    id: String(row.id),
    title: String(row.title),
    topic: String(row.topic),
    subject: String(row.subject),
    chapterLabel: String(row.chapter_label),
    difficultyLevel: (row.difficulty_level as DifficultyLevel) || "standard",
    sections: publicSections,
    selfAssessments: parseJsonCol<StudySelfAssessmentEntry[]>(row.self_assessments_json, []),
    knowledgeCheckPassed: Boolean(row.knowledge_check_passed),
    knowledgeCheckSelected: row.knowledge_check_selected
      ? (row.knowledge_check_selected as OptionId)
      : undefined,
    knowledgeCheckFeedback: row.knowledge_check_feedback
      ? String(row.knowledge_check_feedback)
      : undefined,
    sourceGapId: row.source_gap_id ? String(row.source_gap_id) : null,
    sectionCount: 10,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

/**
 * Strip protected answer key from Exam questions before returning to client.
 */
export async function loadExamSessionPublic(
  examId: string,
  studentId: string
): Promise<ExamSessionPublic | null> {
  const sql = await getDb();
  const examRows = await sql`
    SELECT * FROM exams WHERE id = ${examId} AND student_id = ${studentId} LIMIT 1
  `;

  if (examRows.length === 0) return null;
  const examRow = examRows[0];

  const qRows = await sql`
    SELECT question_index, question_id, question_text, options_json, difficulty, concept
    FROM exam_questions
    WHERE exam_id = ${examId}
    ORDER BY question_index ASC
  `;

  const questions: ExamQuestionPublic[] = qRows.map((q) => ({
    question_id: String(q.question_id),
    question_index: Number(q.question_index),
    question: String(q.question_text),
    options: parseJsonCol<Record<OptionId, string>>(q.options_json, {
      A: "",
      B: "",
      C: "",
      D: "",
    }),
    difficulty: q.difficulty as ExamQuestionPublic["difficulty"],
    concept: String(q.concept),
  }));

  return {
    id: String(examRow.id),
    exam_title: String(examRow.exam_title),
    topic: String(examRow.topic),
    subject: String(examRow.subject),
    academic_label: String(examRow.academic_label),
    total_questions: Number(examRow.total_questions),
    duration_seconds: Number(examRow.duration_seconds),
    status: examRow.status as ExamSessionPublic["status"],
    started_at: new Date(String(examRow.started_at)).toISOString(),
    submitted_at: examRow.submitted_at ? new Date(String(examRow.submitted_at)).toISOString() : null,
    answers: parseJsonCol<Record<string, OptionId>>(examRow.answers_json, {}),
    questions,
    evaluation: examRow.evaluation_json
      ? parseJsonCol<ExamEvaluationReport | null>(examRow.evaluation_json, null)
      : null,
  };
}

/**
 * CENTRAL AI ORCHESTRATOR (Production v2)
 * Coordinates all 10 agents, validates outputs, enforces mode boundaries,
 * separates protected evaluation data from student-visible DTOs, and persists in Neon Postgres.
 */
export const CentralOrchestrator = {
  /**
   * 1. THINK PAGE — Generate a 4-option Thinking Challenge (answer strictly hidden)
   */
  async createThinkChallenge(
    student: StudentProfile,
    rawInput: string
  ): Promise<ThinkSessionPublic> {
    const start = Date.now();
    const agentsUsed = [
      Agent10_PersonalisationProgress.name,
      Agent01_StudentUnderstanding.name,
      Agent02_ThinkingChallenge.name,
    ];

    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      rawInput
    );
    const systemInstruction = Agent02_ThinkingChallenge.buildSystemPrompt(profileSummary);
    const userPrompt = Agent01_StudentUnderstanding.buildUnderstandingDirective(rawInput, "think");

    try {
      const result = await generateStructuredJson({
        systemInstruction,
        userPrompt,
        schema: ThinkChallengeSchema,
        temperature: 0.4,
        maxOutputTokens: 3072,
        thinkingLevel: "low",
        label: "think_challenge",
      });

      const challenge = result.data;
      const orderedOptions: ThinkOption[] = (["A", "B", "C", "D"] as OptionId[]).map((id) => {
        const found = challenge.options.find((o) => o.id === id)!;
        return { id, text: found.text };
      });

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const academicLabel = `${student.academicLevel} · ${challenge.subject}`;

      const sql = await getDb();
      const inserted = await sql`
        INSERT INTO think_sessions
          (id, student_id, original_input, topic, subject, academic_label, question, options_json,
           correct_option, reasoning_prompt, initial_nudge, difficulty, concept, misconception_map_json,
           progressive_hints_json, mastery_explanation, selected_option, attempts_count, hints_used,
           solved, reveal_answer, messages_json, created_at, updated_at)
        VALUES (
          ${id}, ${student.id}, ${rawInput.trim()}, ${challenge.topic}, ${challenge.subject},
          ${academicLabel}, ${challenge.question}, ${JSON.stringify(orderedOptions)}::jsonb,
          ${challenge.correct_option}, ${challenge.reasoning_prompt}, ${challenge.initial_nudge},
          ${challenge.difficulty}, ${challenge.concept},
          ${JSON.stringify(challenge.misconception_map)}::jsonb,
          ${JSON.stringify(challenge.progressive_hints)}::jsonb,
          ${challenge.mastery_explanation},
          NULL, 0, 0, FALSE, FALSE, '[]'::jsonb, ${now}, ${now}
        )
        RETURNING *
      `;

      await Promise.all([
        touchStudentActivity(student.id, challenge.subject, challenge.topic),
        recordAiTelemetry({
          studentId: student.id,
          mode: "think",
          action: "create_challenge",
          agentsUsed,
          latencyMs: Date.now() - start,
          tokensIn: result.tokensIn,
          tokensOut: result.tokensOut,
          validationPassed: true,
        }),
      ]);

      return toThinkSessionPublic(inserted[0]);
    } catch (err) {
      await recordAiTelemetry({
        studentId: student.id,
        mode: "think",
        action: "create_challenge",
        agentsUsed,
        latencyMs: Date.now() - start,
        validationPassed: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  /**
   * 2. THINK PAGE — Evaluate student selection/reasoning Socratically or provide progressive hints
   */
  async evaluateThinkInteraction(
    student: StudentProfile,
    sessionId: string,
    payload: {
      action: "evaluate" | "hint" | "guided_walkthrough";
      selectedOption?: OptionId;
      reasoning?: string;
    }
  ): Promise<ThinkSessionPublic> {
    const start = Date.now();
    const sql = await getDb();
    const rows = await sql`
      SELECT * FROM think_sessions
      WHERE id = ${sessionId} AND student_id = ${student.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      throw new Error("Thinking session not found.");
    }
    const row = rows[0];

    const options = parseJsonCol<ThinkOption[]>(row.options_json, []);
    const correctOption = row.correct_option as OptionId;
    const misconceptionMap = parseJsonCol<Record<OptionId, string>>(
      row.misconception_map_json,
      { A: "", B: "", C: "", D: "" }
    );
    const progressiveHints = parseJsonCol<[string, string, string]>(
      row.progressive_hints_json,
      ["", "", ""]
    );
    const messages = parseJsonCol<ThinkInteractionMessage[]>(row.messages_json, []);
    let attemptsCount = Number(row.attempts_count || 0);
    let hintsUsed = Number(row.hints_used || 0);
    let solved = Boolean(row.solved);
    let revealAnswer = Boolean(row.reveal_answer);
    const selectedOption = (payload.selectedOption ?? row.selected_option ?? undefined) as
      | OptionId
      | undefined;

    const now = new Date().toISOString();

    // Progressive Hint Path (zero extra LLM cost — instant scaffolded hint!)
    if (payload.action === "hint") {
      const nextHintIdx = Math.min(progressiveHints.length - 1, hintsUsed);
      const hintText = progressiveHints[nextHintIdx];
      hintsUsed = Math.min(progressiveHints.length, hintsUsed + 1);

      messages.push({
        id: crypto.randomUUID(),
        role: "lanos",
        text: hintText,
        hintLevel: hintsUsed,
        status: "hint",
        createdAt: now,
      });

      const updated = await sql`
        UPDATE think_sessions
        SET hints_used = ${hintsUsed},
            messages_json = ${JSON.stringify(messages)}::jsonb,
            updated_at = ${now}
        WHERE id = ${sessionId}
        RETURNING *
      `;

      await recordAiTelemetry({
        studentId: student.id,
        mode: "think",
        action: "progressive_hint",
        agentsUsed: [Agent03_CriticalThinking.name],
        latencyMs: Date.now() - start,
        validationPassed: true,
        cached: true,
      });

      return toThinkSessionPublic(updated[0]);
    }

    // Progressive Guided Walkthrough — only unlocked after genuine attempts (Rule 4 & Rule 10)
    if (payload.action === "guided_walkthrough") {
      if (attemptsCount < 2 && hintsUsed < 2) {
        messages.push({
          id: crypto.randomUUID(),
          role: "lanos",
          text: "Let's try reasoning through at least two attempts or hints first so you build real intuition before we walk through the full explanation together.",
          followUpQuestion: String(row.reasoning_prompt),
          status: "reconsider",
          createdAt: now,
        });
      } else {
        revealAnswer = true;
        messages.push({
          id: crypto.randomUUID(),
          role: "lanos",
          text: `${correctOption} — ${String(row.mastery_explanation)}`,
          status: "guided_walkthrough",
          createdAt: now,
        });

        await Agent04_KnowledgeGapDetection.recordGap({
          studentId: student.id,
          subject: String(row.subject),
          topic: String(row.topic),
          concept: String(row.concept),
          gapType: "conceptual_confusion",
          severity: "medium",
          sourceMode: "think",
          recommendedStudyFocus: `Review ${String(row.concept)} step-by-step and construct your own explanation.`,
        });
      }

      const updated = await sql`
        UPDATE think_sessions
        SET reveal_answer = ${revealAnswer},
            messages_json = ${JSON.stringify(messages)}::jsonb,
            updated_at = ${now}
        WHERE id = ${sessionId}
        RETURNING *
      `;

      return toThinkSessionPublic(updated[0]);
    }

    // Main Socratic Evaluation Path
    if (!selectedOption) {
      throw new Error("Please select one of the four options (A, B, C, or D) first.");
    }

    const reasoningText = (payload.reasoning ?? "").trim();
    const isCorrect = selectedOption === correctOption;
    const needsJustification = isCorrect && reasoningText.length < 6 && attemptsCount === 0;
    attemptsCount += 1;

    const chosenOptionObj = options.find((o) => o.id === selectedOption);
    messages.push({
      id: crypto.randomUUID(),
      role: "student",
      selectedOption,
      text: reasoningText
        ? `${selectedOption}: "${chosenOptionObj?.text ?? ""}" — ${reasoningText}`
        : `${selectedOption}: "${chosenOptionObj?.text ?? ""}"`,
      createdAt: now,
    });

    const agentsUsed = [
      Agent10_PersonalisationProgress.name,
      Agent03_CriticalThinking.name,
      Agent08_Evaluation.name,
      Agent04_KnowledgeGapDetection.name,
      Agent09_LearningRetention.name,
    ];

    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      `${String(row.question)} ${reasoningText}`
    );
    const { system, user } = Agent03_CriticalThinking.buildEvaluationPrompt({
      profileSummary,
      question: String(row.question),
      options,
      correctOption,
      misconceptionForChoice: misconceptionMap[selectedOption] || "",
      selectedOption,
      studentReasoning: reasoningText,
      attemptsCount,
      isCorrect,
      needsJustification,
    });

    const evalRes = await generateStructuredJson({
      systemInstruction: system,
      userPrompt: user,
      schema: ThinkSocraticReplySchema,
      temperature: 0.35,
      maxOutputTokens: 1536,
      thinkingLevel: "low",
      label: "think_socratic_eval",
    });

    const reply = evalRes.data;
    let feedbackText = reply.feedback;
    let status: ThinkInteractionMessage["status"] = "reconsider";

    if (isCorrect && !needsJustification && reply.reasoning_quality !== "weak") {
      solved = true;
      revealAnswer = true;
      status = "mastered";

      await Promise.all([
        Agent09_LearningRetention.recordPerformance({
          studentId: student.id,
          subject: String(row.subject),
          topic: String(row.topic),
          correctDelta: 1,
          incorrectDelta: 0,
        }),
        Agent04_KnowledgeGapDetection.markGapImproved(student.id, String(row.concept), 25),
      ]);
    } else if (isCorrect && (needsJustification || reply.reasoning_quality === "weak")) {
      status = "prompt_reasoning";
      feedbackText = sanitizeSocraticLeak(feedbackText, correctOption);
    } else {
      status = "reconsider";
      feedbackText = sanitizeSocraticLeak(feedbackText, correctOption);

      const tasks: Promise<unknown>[] = [
        Agent09_LearningRetention.recordPerformance({
          studentId: student.id,
          subject: String(row.subject),
          topic: String(row.topic),
          correctDelta: 0,
          incorrectDelta: 1,
        }),
      ];

      if (reply.detected_gap_type && reply.detected_gap_type !== "none") {
        tasks.push(
          Agent04_KnowledgeGapDetection.recordGap({
            studentId: student.id,
            subject: String(row.subject),
            topic: String(row.topic),
            concept: String(row.concept),
            gapType: reply.detected_gap_type,
            severity: attemptsCount >= 2 ? "high" : "medium",
            sourceMode: "think",
            recommendedStudyFocus:
              reply.detected_gap_focus ||
              `Strengthen conceptual understanding of ${String(row.concept)}.`,
          })
        );
      }
      await Promise.all(tasks);
    }

    messages.push({
      id: crypto.randomUUID(),
      role: "lanos",
      text: feedbackText,
      followUpQuestion: reply.follow_up_question,
      compareOptions: reply.compare_options ?? undefined,
      status,
      createdAt: new Date().toISOString(),
    });

    const updated = await sql`
      UPDATE think_sessions
      SET selected_option = ${selectedOption},
          attempts_count = ${attemptsCount},
          solved = ${solved},
          reveal_answer = ${revealAnswer},
          messages_json = ${JSON.stringify(messages)}::jsonb,
          updated_at = ${new Date().toISOString()}
      WHERE id = ${sessionId}
      RETURNING *
    `;

    await recordAiTelemetry({
      studentId: student.id,
      mode: "think",
      action: "evaluate_interaction",
      agentsUsed,
      latencyMs: Date.now() - start,
      tokensIn: evalRes.tokensIn,
      tokensOut: evalRes.tokensOut,
      validationPassed: true,
    });

    return toThinkSessionPublic(updated[0]);
  },

  /**
   * 3. EXAM PAGE — Generate a validated 10, 15, or 20-question exam (answer keys hidden)
   */
  async generateExam(
    student: StudentProfile,
    rawInput: string,
    questionCount: 10 | 15 | 20
  ): Promise<ExamSessionPublic> {
    const start = Date.now();
    const agentsUsed = [
      Agent10_PersonalisationProgress.name,
      Agent01_StudentUnderstanding.name,
      Agent07_QuestionGeneration.name,
    ];

    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      rawInput
    );
    const systemInstruction = Agent07_QuestionGeneration.buildSystemPrompt(
      profileSummary,
      questionCount
    );
    const userPrompt = `${Agent01_StudentUnderstanding.buildUnderstandingDirective(
      rawInput,
      "exam"
    )}

Generate ALL ${questionCount} distinct questions now. Keep every question academically accurate, calibrated to Age ${student.age} (${student.academicLevel}), written 100% in the target language, and formatted in the exact JSON schema.`;

    try {
      const result = await generateStructuredJson({
        systemInstruction,
        userPrompt,
        schema: buildExamPayloadSchema(questionCount),
        temperature: 0.35,
        maxOutputTokens: questionCount >= 20 ? 12288 : questionCount >= 15 ? 9216 : 6144,
        thinkingLevel: questionCount <= 10 ? "low" : "minimal",
        label: `exam_generate_${questionCount}`,
      });

      const payload = result.data;
      const examId = crypto.randomUUID();
      const now = new Date().toISOString();
      const durationSeconds = questionCount * 90;
      const academicLabel = `${payload.subject} · ${student.academicLevel}`;

      const sql = await getDb();
      await sql`
        INSERT INTO exams
          (id, student_id, exam_title, topic, subject, academic_label, total_questions,
           duration_seconds, status, answers_json, started_at)
        VALUES (
          ${examId}, ${student.id}, ${payload.exam_title}, ${payload.topic}, ${payload.subject},
          ${academicLabel}, ${payload.total_questions}, ${durationSeconds},
          'in_progress', '{}'::jsonb, ${now}
        )
      `;

      // Insert questions cleanly in parallel batches
      await Promise.all(
        payload.questions.map((q, idx) =>
          sql`
            INSERT INTO exam_questions
              (id, exam_id, question_index, question_id, question_text, options_json,
               correct_answer, explanation, difficulty, concept)
            VALUES (
              ${crypto.randomUUID()}, ${examId}, ${idx}, ${`Q${idx + 1}`}, ${q.question},
              ${JSON.stringify(q.options)}::jsonb, ${q.correct_answer}, ${q.explanation},
              ${q.difficulty}, ${q.concept}
            )
          `
        )
      );

      await Promise.all([
        touchStudentActivity(student.id, payload.subject, payload.topic),
        recordAiTelemetry({
          studentId: student.id,
          mode: "exam",
          action: `generate_${questionCount}q`,
          agentsUsed,
          latencyMs: Date.now() - start,
          tokensIn: result.tokensIn,
          tokensOut: result.tokensOut,
          validationPassed: true,
        }),
      ]);

      const publicExam = await loadExamSessionPublic(examId, student.id);
      if (!publicExam) throw new Error("Failed to load generated exam.");
      return publicExam;
    } catch (err) {
      await recordAiTelemetry({
        studentId: student.id,
        mode: "exam",
        action: `generate_${questionCount}q`,
        agentsUsed,
        latencyMs: Date.now() - start,
        validationPassed: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  /**
   * 4. EXAM PAGE — Submit exam, grade deterministically, run cognitive gap analysis, feed Study Page
   */
  async submitExam(
    student: StudentProfile,
    examId: string,
    answers: Record<string, OptionId>
  ): Promise<ExamSessionPublic> {
    const start = Date.now();
    const sql = await getDb();
    const examRows = await sql`
      SELECT * FROM exams WHERE id = ${examId} AND student_id = ${student.id} LIMIT 1
    `;

    if (examRows.length === 0) {
      throw new Error("Examination not found.");
    }
    const examRow = examRows[0];

    if (examRow.status === "submitted") {
      const existing = await loadExamSessionPublic(examId, student.id);
      if (existing) return existing;
    }

    const qRows = await sql`
      SELECT * FROM exam_questions WHERE exam_id = ${examId} ORDER BY question_index ASC
    `;

    const protectedQuestions: Array<ExamQuestionProtected & { question_index: number }> = qRows.map(
      (r) => ({
        question_index: Number(r.question_index),
        question_id: String(r.question_id),
        question: String(r.question_text),
        options: parseJsonCol<Record<OptionId, string>>(r.options_json, {
          A: "",
          B: "",
          C: "",
          D: "",
        }),
        correct_answer: r.correct_answer as OptionId,
        explanation: String(r.explanation),
        difficulty: r.difficulty as ExamQuestionProtected["difficulty"],
        concept: String(r.concept),
      })
    );

    const deterministic = Agent08_Evaluation.gradeExamDeterministically(protectedQuestions, answers);

    const agentsUsed = [
      Agent08_Evaluation.name,
      Agent04_KnowledgeGapDetection.name,
      Agent09_LearningRetention.name,
      Agent10_PersonalisationProgress.name,
    ];

    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      `${String(examRow.exam_title)} ${protectedQuestions[0]?.question ?? ""}`
    );
    const scoreSummary = `Total: ${deterministic.total_questions} | Correct: ${deterministic.correct_answers} | Incorrect: ${deterministic.incorrect_answers} | Unanswered: ${deterministic.unanswered_questions} | Score: ${deterministic.percentage}%`;
    const reviewLines = deterministic.question_reviews
      .map(
        (r) =>
          `${r.question_id} [${r.difficulty} | ${r.concept}]: ${
            r.is_correct
              ? "CORRECT"
              : r.selected_answer
              ? `WRONG (picked ${r.selected_answer}, true ${r.correct_answer})`
              : "UNANSWERED"
          } — Q: ${r.question}`
      )
      .join("\n");

    let analysisData: {
      understood_concepts: string[];
      misunderstood_concepts: string[];
      difficult_question_types: string[];
      mistake_root_cause: string;
      knowledge_gaps: Array<{
        concept: string;
        gap_type: "conceptual_confusion" | "weak_reasoning" | "knowledge_missing";
        severity: "high" | "medium" | "low";
        reason: string;
        recommended_study_focus: string;
      }>;
      personalised_improvement_plan: string;
      recommended_study_topics: string[];
    } = {
      understood_concepts: deterministic.topic_wise_performance
        .filter((t) => t.status === "strong")
        .map((t) => t.concept),
      misunderstood_concepts: deterministic.topic_wise_performance
        .filter((t) => t.status !== "strong")
        .map((t) => t.concept),
      difficult_question_types: ["Conceptual application questions"],
      mistake_root_cause:
        deterministic.incorrect_answers === 0 && deterministic.unanswered_questions === 0
          ? "Strong conceptual mastery and accurate reasoning across all questions."
          : "Errors clustered around specific sub-concepts that benefit from step-by-step guided study.",
      knowledge_gaps: deterministic.topic_wise_performance
        .filter((t) => t.status !== "strong")
        .slice(0, 4)
        .map((t) => ({
          concept: t.concept,
          gap_type: "conceptual_confusion" as const,
          severity: (t.percentage < 40 ? "high" : "medium") as "high" | "medium",
          reason: `Scored ${t.correct}/${t.total} on ${t.concept}.`,
          recommended_study_focus: `Revisit ${t.concept} step-by-step and practice explaining it in your own words.`,
        })),
      personalised_improvement_plan: `You scored ${deterministic.percentage}% on ${String(
        examRow.topic
      )}. Focus your next Study session on the highlighted weak concepts to strengthen both conceptual clarity and reasoning.`,
      recommended_study_topics: deterministic.topic_wise_performance
        .filter((t) => t.status !== "strong")
        .slice(0, 3)
        .map((t) => t.concept),
    };

    let tokensIn = 0;
    let tokensOut = 0;
    try {
      const { system, user } = Agent08_Evaluation.buildExamCognitiveAnalysisPrompt({
        profileSummary,
        topic: String(examRow.topic),
        subject: String(examRow.subject),
        scoreSummary,
        reviewLines,
      });

      const aiAnalysis = await generateStructuredJson({
        systemInstruction: system,
        userPrompt: user,
        schema: ExamCognitiveAnalysisSchema,
        temperature: 0.35,
        maxOutputTokens: 3072,
        thinkingLevel: "low",
        label: "exam_cognitive_analysis",
      });
      analysisData = aiAnalysis.data;
      tokensIn = aiAnalysis.tokensIn;
      tokensOut = aiAnalysis.tokensOut;
    } catch (err) {
      logServerEvent("warn", "exam_ai_analysis_fallback_used", {
        message: err instanceof Error ? err.message : String(err),
      });
    }

    const fullReport: ExamEvaluationReport = {
      ...deterministic,
      understood_concepts: analysisData.understood_concepts,
      misunderstood_concepts: analysisData.misunderstood_concepts,
      difficult_question_types: analysisData.difficult_question_types,
      mistake_root_cause: analysisData.mistake_root_cause,
      knowledge_gaps: analysisData.knowledge_gaps.map((g) => ({
        ...g,
        subject: String(examRow.subject),
        topic: String(examRow.topic),
      })),
      personalised_improvement_plan: analysisData.personalised_improvement_plan,
      recommended_study_topics: analysisData.recommended_study_topics,
    };

    // Persist Knowledge Gaps (Agent 4) -> connects Exam directly to Study Page!
    for (const gap of fullReport.knowledge_gaps) {
      await Agent04_KnowledgeGapDetection.recordGap({
        studentId: student.id,
        subject: gap.subject,
        topic: gap.topic,
        concept: gap.concept,
        gapType: gap.gap_type,
        severity: gap.severity,
        sourceMode: "exam",
        recommendedStudyFocus: gap.recommended_study_focus,
      });
    }

    const submittedAt = new Date().toISOString();
    await Promise.all([
      Agent09_LearningRetention.recordPerformance({
        studentId: student.id,
        subject: String(examRow.subject),
        topic: String(examRow.topic),
        correctDelta: deterministic.correct_answers,
        incorrectDelta: deterministic.incorrect_answers + deterministic.unanswered_questions,
      }),
      Agent10_PersonalisationProgress.updateAdaptiveDifficulty(student.id, deterministic.percentage),
      sql`
        UPDATE exams
        SET status = 'submitted',
            answers_json = ${JSON.stringify(answers)}::jsonb,
            evaluation_json = ${JSON.stringify(fullReport)}::jsonb,
            score = ${deterministic.total_score},
            percentage = ${deterministic.percentage},
            submitted_at = ${submittedAt}
        WHERE id = ${examId}
      `,
      recordAiTelemetry({
        studentId: student.id,
        mode: "exam",
        action: "submit_and_analyse",
        agentsUsed,
        latencyMs: Date.now() - start,
        tokensIn,
        tokensOut,
        validationPassed: true,
      }),
    ]);

    const publicExam = await loadExamSessionPublic(examId, student.id);
    if (!publicExam) throw new Error("Failed to load evaluated exam.");
    return publicExam;
  },

  /**
   * 5. STUDY PAGE — Generate a 10-step guided discovery study guide (never a direct essay answer)
   */
  async generateStudyGuide(
    student: StudentProfile,
    rawInput: string,
    sourceGapId?: string | null
  ): Promise<StudyGuidePublic> {
    const start = Date.now();
    const sql = await getDb();

    let targetedGapFocus: string | undefined;
    if (sourceGapId) {
      const gapRows = await sql`
        SELECT concept, recommended_study_focus
        FROM knowledge_gaps
        WHERE id = ${sourceGapId} AND student_id = ${student.id}
        LIMIT 1
      `;
      if (gapRows.length > 0) {
        targetedGapFocus = `${String(gapRows[0].concept)}: ${String(gapRows[0].recommended_study_focus)}`;
      }
    }

    const agentsUsed = [
      Agent10_PersonalisationProgress.name,
      Agent01_StudentUnderstanding.name,
      Agent06_StudyMaterialGeneration.name,
    ];

    const { profileSummary, recommendedDifficulty } =
      await Agent10_PersonalisationProgress.getLearningContext(student, rawInput);
    const systemInstruction = Agent06_StudyMaterialGeneration.buildSystemPrompt(
      profileSummary,
      targetedGapFocus
    );
    const userPrompt = Agent01_StudentUnderstanding.buildUnderstandingDirective(rawInput, "study");

    try {
      const result = await generateStructuredJson({
        systemInstruction,
        userPrompt,
        schema: StudyGuideSchema,
        temperature: 0.4,
        maxOutputTokens: 6144,
        thinkingLevel: "low",
        label: "study_guide_generate",
      });

      const guide = result.data;
      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      const inserted = await sql`
        INSERT INTO study_guides
          (id, student_id, title, topic, subject, chapter_label, difficulty_level, sections_json,
           knowledge_check_answer, knowledge_check_explanation, self_assessments_json,
           knowledge_check_passed, source_gap_id, created_at, updated_at)
        VALUES (
          ${id}, ${student.id}, ${guide.title}, ${guide.topic}, ${guide.subject},
          ${guide.chapter_label}, ${recommendedDifficulty}, ${JSON.stringify(guide)}::jsonb,
          ${guide.knowledge_check.correct_answer}, ${guide.knowledge_check.explanation},
          '[]'::jsonb, FALSE, ${sourceGapId ?? null}, ${now}, ${now}
        )
        RETURNING *
      `;

      await Promise.all([
        touchStudentActivity(student.id, guide.subject, guide.topic),
        recordAiTelemetry({
          studentId: student.id,
          mode: "study",
          action: "generate_guide",
          agentsUsed,
          latencyMs: Date.now() - start,
          tokensIn: result.tokensIn,
          tokensOut: result.tokensOut,
          validationPassed: true,
        }),
      ]);

      return toStudyGuidePublic(inserted[0]);
    } catch (err) {
      await recordAiTelemetry({
        studentId: student.id,
        mode: "study",
        action: "generate_guide",
        agentsUsed,
        latencyMs: Date.now() - start,
        validationPassed: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  /**
   * 6. STUDY PAGE — Adaptive Learning (Agent 5: Simplify or Go Deeper)
   */
  async adaptStudyGuide(
    student: StudentProfile,
    studyId: string,
    direction: "simplify" | "deepen"
  ): Promise<{ guide: StudyGuidePublic; tutorNote: string }> {
    const start = Date.now();
    const sql = await getDb();
    const rows = await sql`
      SELECT * FROM study_guides WHERE id = ${studyId} AND student_id = ${student.id} LIMIT 1
    `;

    if (rows.length === 0) throw new Error("Study guide not found.");
    const row = rows[0];

    const sections = parseJsonCol<StudySectionsProtected>(
      row.sections_json,
      {} as StudySectionsProtected
    );
    const currentDifficulty = (row.difficulty_level as DifficultyLevel) || "standard";
    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      `${String(row.title)} ${sections.introduction || ""}`
    );

    const { system, user } = Agent05_PersonalisedTutor.buildAdaptationPrompt({
      profileSummary,
      topic: String(row.topic),
      subject: String(row.subject),
      currentDifficulty,
      direction,
      currentStepsJson: JSON.stringify(sections.step_by_step_explanation),
    });

    const adapted = await generateStructuredJson({
      systemInstruction: system,
      userPrompt: user,
      schema: StudyAdaptationSchema,
      temperature: 0.4,
      maxOutputTokens: 3072,
      thinkingLevel: "low",
      label: `study_adapt_${direction}`,
    });

    const nextSections: StudySectionsProtected = {
      ...sections,
      introduction: adapted.data.adapted_introduction,
      step_by_step_explanation: adapted.data.adapted_steps,
      examples: [adapted.data.extra_example, ...sections.examples.slice(0, 3)],
      guiding_questions: [adapted.data.guiding_question, ...sections.guiding_questions.slice(0, 3)],
    };

    const now = new Date().toISOString();
    const updated = await sql`
      UPDATE study_guides
      SET difficulty_level = ${adapted.data.difficulty_level},
          sections_json = ${JSON.stringify(nextSections)}::jsonb,
          updated_at = ${now}
      WHERE id = ${studyId}
      RETURNING *
    `;

    await recordAiTelemetry({
      studentId: student.id,
      mode: "study",
      action: `adapt_${direction}`,
      agentsUsed: [Agent10_PersonalisationProgress.name, Agent05_PersonalisedTutor.name],
      latencyMs: Date.now() - start,
      tokensIn: adapted.tokensIn,
      tokensOut: adapted.tokensOut,
      validationPassed: true,
    });

    return {
      guide: toStudyGuidePublic(updated[0]),
      tutorNote: adapted.data.tutor_note,
    };
  },

  /**
   * 7. STUDY PAGE — Evaluate student's own-words Self-Assessment (Step 9)
   */
  async evaluateStudySelfAssessment(
    student: StudentProfile,
    studyId: string,
    studentResponse: string
  ): Promise<StudyGuidePublic> {
    const start = Date.now();
    const sql = await getDb();
    const rows = await sql`
      SELECT * FROM study_guides WHERE id = ${studyId} AND student_id = ${student.id} LIMIT 1
    `;

    if (rows.length === 0) throw new Error("Study guide not found.");
    const row = rows[0];

    const sections = parseJsonCol<StudySectionsProtected>(
      row.sections_json,
      {} as StudySectionsProtected
    );
    const history = parseJsonCol<StudySelfAssessmentEntry[]>(row.self_assessments_json, []);

    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      studentResponse
    );
    const { system, user } = Agent08_Evaluation.buildSelfAssessmentPrompt({
      profileSummary,
      topic: String(row.topic),
      subject: String(row.subject),
      prompt: sections.self_assessment_prompt,
      keyConcepts: sections.basic_concepts,
      studentResponse,
    });

    const evalRes = await generateStructuredJson({
      systemInstruction: system,
      userPrompt: user,
      schema: StudySelfAssessmentEvalSchema,
      temperature: 0.35,
      maxOutputTokens: 1536,
      thinkingLevel: "low",
      label: "study_self_assessment",
    });

    const entry: StudySelfAssessmentEntry = {
      id: crypto.randomUUID(),
      studentResponse,
      understandingLevel: evalRes.data.understanding_level,
      feedback: evalRes.data.feedback,
      strengths: evalRes.data.strengths,
      missingLinks: evalRes.data.missing_links,
      nextGuidingQuestion: evalRes.data.next_guiding_question,
      createdAt: new Date().toISOString(),
    };

    history.unshift(entry);
    const updated = await sql`
      UPDATE study_guides
      SET self_assessments_json = ${JSON.stringify(history.slice(0, 8))}::jsonb,
          updated_at = ${new Date().toISOString()}
      WHERE id = ${studyId}
      RETURNING *
    `;

    if (evalRes.data.understanding_level === "strong") {
      await Promise.all([
        Agent09_LearningRetention.recordPerformance({
          studentId: student.id,
          subject: String(row.subject),
          topic: String(row.topic),
          correctDelta: 1,
          incorrectDelta: 0,
        }),
        row.source_gap_id
          ? Agent04_KnowledgeGapDetection.markGapImproved(
              student.id,
              String(row.source_gap_id),
              30
            )
          : Promise.resolve(),
        Agent04_KnowledgeGapDetection.markGapImproved(student.id, String(row.topic), 25),
      ]);
    }

    await recordAiTelemetry({
      studentId: student.id,
      mode: "study",
      action: "self_assessment",
      agentsUsed: [
        Agent08_Evaluation.name,
        Agent03_CriticalThinking.name,
        Agent09_LearningRetention.name,
      ],
      latencyMs: Date.now() - start,
      tokensIn: evalRes.tokensIn,
      tokensOut: evalRes.tokensOut,
      validationPassed: true,
    });

    return toStudyGuidePublic(updated[0]);
  },

  /**
   * 8. STUDY PAGE — Evaluate Knowledge Check (Step 10) & resolve Exam knowledge gaps!
   */
  async evaluateStudyKnowledgeCheck(
    student: StudentProfile,
    studyId: string,
    selectedOption: OptionId
  ): Promise<{ guide: StudyGuidePublic; correct: boolean; feedback: string }> {
    const sql = await getDb();
    const rows = await sql`
      SELECT * FROM study_guides WHERE id = ${studyId} AND student_id = ${student.id} LIMIT 1
    `;

    if (rows.length === 0) throw new Error("Study guide not found.");
    const row = rows[0];

    const correctAnswer = row.knowledge_check_answer as OptionId;
    const explanation = String(row.knowledge_check_explanation);
    const correct = selectedOption === correctAnswer;

    const feedback = correct
      ? explanation
      : "Revisit the Step-by-Step Explanation and Conceptual Understanding above, then test your reasoning again.";

    const now = new Date().toISOString();
    const updated = await sql`
      UPDATE study_guides
      SET knowledge_check_passed = ${correct},
          knowledge_check_selected = ${selectedOption},
          knowledge_check_feedback = ${feedback},
          updated_at = ${now}
      WHERE id = ${studyId}
      RETURNING *
    `;

    await Promise.all([
      Agent09_LearningRetention.recordPerformance({
        studentId: student.id,
        subject: String(row.subject),
        topic: String(row.topic),
        correctDelta: correct ? 1 : 0,
        incorrectDelta: correct ? 0 : 1,
      }),
      correct && row.source_gap_id
        ? Agent04_KnowledgeGapDetection.markGapImproved(student.id, String(row.source_gap_id), 45)
        : Promise.resolve(),
      correct
        ? Agent04_KnowledgeGapDetection.markGapImproved(student.id, String(row.topic), 40)
        : Promise.resolve(),
    ]);

    return {
      guide: toStudyGuidePublic(updated[0]),
      correct,
      feedback,
    };
  },
};
