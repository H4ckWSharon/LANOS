import crypto from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { parseJsonCol } from "@/lib/db";
import { decryptProtectedJson, encryptProtectedJson } from "@/lib/crypto";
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
  StudySectionsPublic,
  StudySelfAssessmentEntry,
  ThinkInteractionMessage,
  ThinkOption,
  ThinkSessionPublic,
} from "@/lib/types";

interface ThinkProtectedVault {
  correct_option: OptionId;
  misconception_map: Record<OptionId, string>;
  progressive_hints: [string, string, string];
  mastery_explanation: string;
}

interface ExamAnswerVault {
  correct_answer: OptionId;
  explanation: string;
}

interface StudyCheckVault {
  correct_answer: OptionId;
  explanation: string;
}

interface EphemeralThinkState {
  id: string;
  studentId: string;
  expiresAt: number;
  originalInput: string;
  topic: string;
  subject: string;
  academicLabel: string;
  question: string;
  options: ThinkOption[];
  reasoningPrompt: string;
  initialNudge: string;
  difficulty: ThinkSessionPublic["difficulty"];
  concept: string;
  vault: ThinkProtectedVault;
  selectedOption?: OptionId;
  attemptsCount: number;
  hintsUsed: number;
  solved: boolean;
  revealAnswer: boolean;
  messages: ThinkInteractionMessage[];
  createdAt: string;
  updatedAt: string;
}

const EPHEMERAL_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

/**
 * Strip protected evaluation fields before returning Think session to client.
 */
export function toThinkSessionPublic(row: Record<string, unknown>): ThinkSessionPublic {
  const revealAnswer = Boolean(row.reveal_answer);
  const solved = Boolean(row.solved);

  return {
    id: String(row.id),
    mode: "think",
    isTemporary: false,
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
          revealedCorrectOption: row.revealed_correct_option as OptionId | undefined,
          masteryExplanation: row.revealed_mastery_explanation
            ? String(row.revealed_mastery_explanation)
            : undefined,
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

function toEphemeralThinkPublic(state: EphemeralThinkState): ThinkSessionPublic {
  const ephemeralToken = encryptProtectedJson(state);
  return {
    id: state.id,
    mode: "think",
    isTemporary: true,
    ephemeralToken,
    originalInput: state.originalInput,
    topic: state.topic,
    subject: state.subject,
    academicLabel: state.academicLabel,
    question: state.question,
    options: state.options,
    reasoningPrompt: state.reasoningPrompt,
    initialNudge: state.initialNudge,
    difficulty: state.difficulty,
    revealAnswer: state.revealAnswer,
    ...(state.revealAnswer || state.solved
      ? {
          revealedCorrectOption: state.vault.correct_option,
          masteryExplanation: state.vault.mastery_explanation,
        }
      : {}),
    selectedOption: state.selectedOption,
    attemptsCount: state.attemptsCount,
    hintsUsed: state.hintsUsed,
    solved: state.solved,
    messages: state.messages,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  };
}

/**
 * Study sections already omit protected answer keys in DB; defensively strip here too.
 */
export function toStudyGuidePublic(row: Record<string, unknown>): StudyGuidePublic {
  const rawSections = parseJsonCol<StudySectionsPublic>(
    row.sections_json,
    {} as StudySectionsPublic
  );
  const publicSections: StudySectionsPublic = {
    ...rawSections,
    knowledge_check: {
      question: rawSections.knowledge_check?.question ?? "",
      options: rawSections.knowledge_check?.options ?? { A: "", B: "", C: "", D: "" },
      concept: rawSections.knowledge_check?.concept ?? "",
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
  const supabase = await createClient();

  const { data: examRow } = await supabase
    .from("exams")
    .select("*")
    .eq("id", examId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (!examRow) return null;

  const { data: qRows } = await supabase
    .from("exam_questions")
    .select("question_index, question_id, question_text, options_json, difficulty, concept")
    .eq("exam_id", examId)
    .eq("student_id", studentId)
    .order("question_index", { ascending: true });

  const questions: ExamQuestionPublic[] = (qRows ?? []).map((q) => ({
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
    submitted_at: examRow.submitted_at
      ? new Date(String(examRow.submitted_at)).toISOString()
      : null,
    answers: parseJsonCol<Record<string, OptionId>>(examRow.answers_json, {}),
    questions,
    evaluation: examRow.evaluation_json
      ? parseJsonCol<ExamEvaluationReport | null>(examRow.evaluation_json, null)
      : null,
  };
}

/**
 * CENTRAL AI ORCHESTRATOR (Production v3 · Supabase + Encrypted Answer Vault + Temporary Chat)
 */
export const CentralOrchestrator = {
  /**
   * 1A. THINK PAGE — Persistent 4-option Thinking Challenge (saved to History)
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

      const now = new Date().toISOString();
      const academicLabel = `${student.academicLevel} · ${challenge.subject}`;
      const vault: ThinkProtectedVault = {
        correct_option: challenge.correct_option,
        misconception_map: challenge.misconception_map,
        progressive_hints: challenge.progressive_hints,
        mastery_explanation: challenge.mastery_explanation,
      };

      const supabase = await createClient();
      const { data: inserted, error: insertErr } = await supabase
        .from("think_sessions")
        .insert({
          student_id: student.id,
          original_input: rawInput.trim(),
          topic: challenge.topic,
          subject: challenge.subject,
          academic_label: academicLabel,
          question: challenge.question,
          options_json: orderedOptions,
          reasoning_prompt: challenge.reasoning_prompt,
          initial_nudge: challenge.initial_nudge,
          difficulty: challenge.difficulty,
          concept: challenge.concept,
          protected_payload: encryptProtectedJson(vault),
          selected_option: null,
          attempts_count: 0,
          hints_used: 0,
          solved: false,
          reveal_answer: false,
          messages_json: [],
          created_at: now,
          updated_at: now,
        })
        .select("*")
        .single();

      if (insertErr || !inserted) {
        throw new Error(insertErr?.message || "Failed to save thinking challenge.");
      }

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

      return toThinkSessionPublic(inserted as Record<string, unknown>);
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
   * 1B. TEMPORARY THINK CHAT — Ephemeral 4-option challenge (NEVER saved to DB or History!)
   * Answer key remains AES-256-GCM encrypted in server-only ephemeralToken.
   */
  async createTemporaryThinkChallenge(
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
        label: "temp_think_challenge",
      });

      const challenge = result.data;
      const orderedOptions: ThinkOption[] = (["A", "B", "C", "D"] as OptionId[]).map((id) => {
        const found = challenge.options.find((o) => o.id === id)!;
        return { id, text: found.text };
      });

      const now = new Date().toISOString();
      const state: EphemeralThinkState = {
        id: `temp-${crypto.randomUUID()}`,
        studentId: student.id,
        expiresAt: Date.now() + EPHEMERAL_TTL_MS,
        originalInput: rawInput.trim(),
        topic: challenge.topic,
        subject: challenge.subject,
        academicLabel: `${student.academicLevel} · ${challenge.subject}`,
        question: challenge.question,
        options: orderedOptions,
        reasoningPrompt: challenge.reasoning_prompt,
        initialNudge: challenge.initial_nudge,
        difficulty: challenge.difficulty,
        concept: challenge.concept,
        vault: {
          correct_option: challenge.correct_option,
          misconception_map: challenge.misconception_map,
          progressive_hints: challenge.progressive_hints,
          mastery_explanation: challenge.mastery_explanation,
        },
        attemptsCount: 0,
        hintsUsed: 0,
        solved: false,
        revealAnswer: false,
        messages: [],
        createdAt: now,
        updatedAt: now,
      };

      // Emit metric only — do NOT persist temporary chat content or user topics to database!
      await recordAiTelemetry({
        studentId: null,
        mode: "think_temp",
        action: "create_temp_challenge",
        agentsUsed,
        latencyMs: Date.now() - start,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        validationPassed: true,
      });

      return toEphemeralThinkPublic(state);
    } catch (err) {
      await recordAiTelemetry({
        studentId: null,
        mode: "think_temp",
        action: "create_temp_challenge",
        agentsUsed,
        latencyMs: Date.now() - start,
        validationPassed: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  /**
   * 2A. THINK PAGE — Persistent Socratic evaluation & hints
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
    const supabase = await createClient();

    const { data: row } = await supabase
      .from("think_sessions")
      .select("*")
      .eq("id", sessionId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (!row) {
      throw new Error("Thinking session not found.");
    }

    const vault = decryptProtectedJson<ThinkProtectedVault>(String(row.protected_payload));
    const options = parseJsonCol<ThinkOption[]>(row.options_json, []);
    const correctOption = vault.correct_option;
    const misconceptionMap = vault.misconception_map;
    const progressiveHints = vault.progressive_hints;
    const messages = parseJsonCol<ThinkInteractionMessage[]>(row.messages_json, []);

    let attemptsCount = Number(row.attempts_count || 0);
    let hintsUsed = Number(row.hints_used || 0);
    let solved = Boolean(row.solved);
    let revealAnswer = Boolean(row.reveal_answer);
    const selectedOption = (payload.selectedOption ?? row.selected_option ?? undefined) as
      | OptionId
      | undefined;

    const now = new Date().toISOString();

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

      const { data: updated, error: updErr } = await supabase
        .from("think_sessions")
        .update({
          hints_used: hintsUsed,
          messages_json: messages,
          updated_at: now,
        })
        .eq("id", sessionId)
        .eq("student_id", student.id)
        .select("*")
        .single();

      if (updErr || !updated) throw new Error(updErr?.message || "Failed to update session.");

      await recordAiTelemetry({
        studentId: student.id,
        mode: "think",
        action: "progressive_hint",
        agentsUsed: [Agent03_CriticalThinking.name],
        latencyMs: Date.now() - start,
        validationPassed: true,
        cached: true,
      });

      return toThinkSessionPublic(updated as Record<string, unknown>);
    }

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
          text: `${correctOption} — ${vault.mastery_explanation}`,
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

      const { data: updated, error: updErr } = await supabase
        .from("think_sessions")
        .update({
          reveal_answer: revealAnswer,
          revealed_correct_option: revealAnswer ? correctOption : null,
          revealed_mastery_explanation: revealAnswer ? vault.mastery_explanation : null,
          messages_json: messages,
          updated_at: now,
        })
        .eq("id", sessionId)
        .eq("student_id", student.id)
        .select("*")
        .single();

      if (updErr || !updated) throw new Error(updErr?.message || "Failed to update session.");
      return toThinkSessionPublic(updated as Record<string, unknown>);
    }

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

    const { data: updated, error: updErr } = await supabase
      .from("think_sessions")
      .update({
        selected_option: selectedOption,
        attempts_count: attemptsCount,
        solved,
        reveal_answer: revealAnswer,
        revealed_correct_option: solved || revealAnswer ? correctOption : null,
        revealed_mastery_explanation: solved || revealAnswer ? vault.mastery_explanation : null,
        messages_json: messages,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sessionId)
      .eq("student_id", student.id)
      .select("*")
      .single();

    if (updErr || !updated) throw new Error(updErr?.message || "Failed to save interaction.");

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

    return toThinkSessionPublic(updated as Record<string, unknown>);
  },

  /**
   * 2B. TEMPORARY THINK CHAT — Stateless Socratic evaluation (NEVER written to DB/History!)
   */
  async evaluateTemporaryThinkInteraction(
    student: StudentProfile,
    ephemeralToken: string,
    payload: {
      action: "evaluate" | "hint" | "guided_walkthrough";
      selectedOption?: OptionId;
      reasoning?: string;
    }
  ): Promise<ThinkSessionPublic> {
    const start = Date.now();
    let state: EphemeralThinkState;
    try {
      state = decryptProtectedJson<EphemeralThinkState>(ephemeralToken);
    } catch {
      throw new Error("Temporary thinking session expired or invalid. Please start a new one.");
    }

    if (state.studentId !== student.id || Date.now() > state.expiresAt) {
      throw new Error("Temporary thinking session expired. Start a fresh temporary chat.");
    }

    const now = new Date().toISOString();
    const correctOption = state.vault.correct_option;

    if (payload.action === "hint") {
      const nextHintIdx = Math.min(state.vault.progressive_hints.length - 1, state.hintsUsed);
      const hintText = state.vault.progressive_hints[nextHintIdx];
      state.hintsUsed = Math.min(state.vault.progressive_hints.length, state.hintsUsed + 1);
      state.messages.push({
        id: crypto.randomUUID(),
        role: "lanos",
        text: hintText,
        hintLevel: state.hintsUsed,
        status: "hint",
        createdAt: now,
      });
      state.updatedAt = now;
      return toEphemeralThinkPublic(state);
    }

    if (payload.action === "guided_walkthrough") {
      if (state.attemptsCount < 2 && state.hintsUsed < 2) {
        state.messages.push({
          id: crypto.randomUUID(),
          role: "lanos",
          text: "Try reasoning through at least two attempts or hints first so you build real intuition before seeing the guided walkthrough.",
          followUpQuestion: state.reasoningPrompt,
          status: "reconsider",
          createdAt: now,
        });
      } else {
        state.revealAnswer = true;
        state.messages.push({
          id: crypto.randomUUID(),
          role: "lanos",
          text: `${correctOption} — ${state.vault.mastery_explanation}`,
          status: "guided_walkthrough",
          createdAt: now,
        });
      }
      state.updatedAt = now;
      return toEphemeralThinkPublic(state);
    }

    const selectedOption = payload.selectedOption ?? state.selectedOption;
    if (!selectedOption) {
      throw new Error("Please select one of the four options (A, B, C, or D) first.");
    }

    const reasoningText = (payload.reasoning ?? "").trim();
    const isCorrect = selectedOption === correctOption;
    const needsJustification = isCorrect && reasoningText.length < 6 && state.attemptsCount === 0;
    state.attemptsCount += 1;
    state.selectedOption = selectedOption;

    const chosenOptionObj = state.options.find((o) => o.id === selectedOption);
    state.messages.push({
      id: crypto.randomUUID(),
      role: "student",
      selectedOption,
      text: reasoningText
        ? `${selectedOption}: "${chosenOptionObj?.text ?? ""}" — ${reasoningText}`
        : `${selectedOption}: "${chosenOptionObj?.text ?? ""}"`,
      createdAt: now,
    });

    const { profileSummary } = await Agent10_PersonalisationProgress.getLearningContext(
      student,
      `${state.question} ${reasoningText}`
    );
    const { system, user } = Agent03_CriticalThinking.buildEvaluationPrompt({
      profileSummary,
      question: state.question,
      options: state.options,
      correctOption,
      misconceptionForChoice: state.vault.misconception_map[selectedOption] || "",
      selectedOption,
      studentReasoning: reasoningText,
      attemptsCount: state.attemptsCount,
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
      label: "temp_think_socratic_eval",
    });

    const reply = evalRes.data;
    let feedbackText = reply.feedback;
    let status: ThinkInteractionMessage["status"] = "reconsider";

    if (isCorrect && !needsJustification && reply.reasoning_quality !== "weak") {
      state.solved = true;
      state.revealAnswer = true;
      status = "mastered";
    } else if (isCorrect && (needsJustification || reply.reasoning_quality === "weak")) {
      status = "prompt_reasoning";
      feedbackText = sanitizeSocraticLeak(feedbackText, correctOption);
    } else {
      status = "reconsider";
      feedbackText = sanitizeSocraticLeak(feedbackText, correctOption);
    }

    state.messages.push({
      id: crypto.randomUUID(),
      role: "lanos",
      text: feedbackText,
      followUpQuestion: reply.follow_up_question,
      compareOptions: reply.compare_options ?? undefined,
      status,
      createdAt: new Date().toISOString(),
    });
    state.updatedAt = new Date().toISOString();

    await recordAiTelemetry({
      studentId: null,
      mode: "think_temp",
      action: "evaluate_temp_interaction",
      agentsUsed: [Agent03_CriticalThinking.name],
      latencyMs: Date.now() - start,
      tokensIn: evalRes.tokensIn,
      tokensOut: evalRes.tokensOut,
      validationPassed: true,
    });

    return toEphemeralThinkPublic(state);
  },

  /**
   * 3. EXAM PAGE — Generate validated 10, 15, or 20-question exam (answer keys AES-256-GCM encrypted)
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
      const now = new Date().toISOString();
      const durationSeconds = questionCount * 90;
      const academicLabel = `${payload.subject} · ${student.academicLevel}`;

      const supabase = await createClient();
      const { data: examRow, error: examErr } = await supabase
        .from("exams")
        .insert({
          student_id: student.id,
          exam_title: payload.exam_title,
          topic: payload.topic,
          subject: payload.subject,
          academic_label: academicLabel,
          total_questions: payload.total_questions,
          duration_seconds: durationSeconds,
          status: "in_progress",
          answers_json: {},
          started_at: now,
        })
        .select("id")
        .single();

      if (examErr || !examRow) {
        throw new Error(examErr?.message || "Failed to store generated examination.");
      }

      const examId = String(examRow.id);
      const questionRows = payload.questions.map((q, idx) => ({
        exam_id: examId,
        student_id: student.id,
        question_index: idx,
        question_id: `Q${idx + 1}`,
        question_text: q.question,
        options_json: q.options,
        protected_answer: encryptProtectedJson<ExamAnswerVault>({
          correct_answer: q.correct_answer,
          explanation: q.explanation,
        }),
        difficulty: q.difficulty,
        concept: q.concept,
      }));

      const { error: qInsertErr } = await supabase.from("exam_questions").insert(questionRows);
      if (qInsertErr) {
        await supabase.from("exams").delete().eq("id", examId).eq("student_id", student.id);
        throw new Error(qInsertErr.message);
      }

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
   * 4. EXAM PAGE — Submit exam, decrypt vault server-side, grade deterministically, detect gaps
   */
  async submitExam(
    student: StudentProfile,
    examId: string,
    answers: Record<string, OptionId>
  ): Promise<ExamSessionPublic> {
    const start = Date.now();
    const supabase = await createClient();

    const { data: examRow } = await supabase
      .from("exams")
      .select("*")
      .eq("id", examId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (!examRow) {
      throw new Error("Examination not found.");
    }

    if (examRow.status === "submitted") {
      const existing = await loadExamSessionPublic(examId, student.id);
      if (existing) return existing;
    }

    const { data: qRows } = await supabase
      .from("exam_questions")
      .select("*")
      .eq("exam_id", examId)
      .eq("student_id", student.id)
      .order("question_index", { ascending: true });

    const protectedQuestions: Array<ExamQuestionProtected & { question_index: number }> = (
      qRows ?? []
    ).map((r) => {
      const answerVault = decryptProtectedJson<ExamAnswerVault>(String(r.protected_answer));
      return {
        question_index: Number(r.question_index),
        question_id: String(r.question_id),
        question: String(r.question_text),
        options: parseJsonCol<Record<OptionId, string>>(r.options_json, {
          A: "",
          B: "",
          C: "",
          D: "",
        }),
        correct_answer: answerVault.correct_answer,
        explanation: answerVault.explanation,
        difficulty: r.difficulty as ExamQuestionProtected["difficulty"],
        concept: String(r.concept),
      };
    });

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
      supabase
        .from("exams")
        .update({
          status: "submitted",
          answers_json: answers,
          evaluation_json: fullReport,
          score: deterministic.total_score,
          percentage: deterministic.percentage,
          submitted_at: submittedAt,
        })
        .eq("id", examId)
        .eq("student_id", student.id),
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
   * 5. STUDY PAGE — Generate 10-step guided discovery pathway (knowledge check key encrypted)
   */
  async generateStudyGuide(
    student: StudentProfile,
    rawInput: string,
    sourceGapId?: string | null
  ): Promise<StudyGuidePublic> {
    const start = Date.now();
    const supabase = await createClient();

    let targetedGapFocus: string | undefined;
    let verifiedSourceGapId: string | null = null;
    if (sourceGapId) {
      const { data: gapRow } = await supabase
        .from("knowledge_gaps")
        .select("id, concept, recommended_study_focus")
        .eq("id", sourceGapId)
        .eq("student_id", student.id)
        .maybeSingle();
      if (gapRow) {
        verifiedSourceGapId = String(gapRow.id);
        targetedGapFocus = `${String(gapRow.concept)}: ${String(gapRow.recommended_study_focus)}`;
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
      const now = new Date().toISOString();

      // Store ONLY public knowledge check fields inside sections_json; encrypt answer key!
      const publicSections: StudySectionsPublic = {
        ...guide,
        knowledge_check: {
          question: guide.knowledge_check.question,
          options: guide.knowledge_check.options,
          concept: guide.knowledge_check.concept,
        },
      };

      const { data: inserted, error: insertErr } = await supabase
        .from("study_guides")
        .insert({
          student_id: student.id,
          title: guide.title,
          topic: guide.topic,
          subject: guide.subject,
          chapter_label: guide.chapter_label,
          difficulty_level: recommendedDifficulty,
          sections_json: publicSections,
          protected_check: encryptProtectedJson<StudyCheckVault>({
            correct_answer: guide.knowledge_check.correct_answer,
            explanation: guide.knowledge_check.explanation,
          }),
          self_assessments_json: [],
          knowledge_check_passed: false,
          source_gap_id: verifiedSourceGapId,
          created_at: now,
          updated_at: now,
        })
        .select("*")
        .single();

      if (insertErr || !inserted) {
        throw new Error(insertErr?.message || "Failed to save study guide.");
      }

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

      return toStudyGuidePublic(inserted as Record<string, unknown>);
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
    const supabase = await createClient();

    const { data: row } = await supabase
      .from("study_guides")
      .select("*")
      .eq("id", studyId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (!row) throw new Error("Study guide not found.");

    const sections = parseJsonCol<StudySectionsPublic>(row.sections_json, {} as StudySectionsPublic);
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

    const nextSections: StudySectionsPublic = {
      ...sections,
      introduction: adapted.data.adapted_introduction,
      step_by_step_explanation: adapted.data.adapted_steps,
      examples: [adapted.data.extra_example, ...sections.examples.slice(0, 3)],
      guiding_questions: [adapted.data.guiding_question, ...sections.guiding_questions.slice(0, 3)],
    };

    const now = new Date().toISOString();
    const { data: updated, error: updErr } = await supabase
      .from("study_guides")
      .update({
        difficulty_level: adapted.data.difficulty_level,
        sections_json: nextSections,
        updated_at: now,
      })
      .eq("id", studyId)
      .eq("student_id", student.id)
      .select("*")
      .single();

    if (updErr || !updated) throw new Error(updErr?.message || "Failed to adapt study guide.");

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
      guide: toStudyGuidePublic(updated as Record<string, unknown>),
      tutorNote: adapted.data.tutor_note,
    };
  },

  /**
   * 7. STUDY PAGE — Evaluate own-words Self-Assessment (Step 9)
   */
  async evaluateStudySelfAssessment(
    student: StudentProfile,
    studyId: string,
    studentResponse: string
  ): Promise<StudyGuidePublic> {
    const start = Date.now();
    const supabase = await createClient();

    const { data: row } = await supabase
      .from("study_guides")
      .select("*")
      .eq("id", studyId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (!row) throw new Error("Study guide not found.");

    const sections = parseJsonCol<StudySectionsPublic>(row.sections_json, {} as StudySectionsPublic);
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
    const { data: updated, error: updErr } = await supabase
      .from("study_guides")
      .update({
        self_assessments_json: history.slice(0, 8),
        updated_at: new Date().toISOString(),
      })
      .eq("id", studyId)
      .eq("student_id", student.id)
      .select("*")
      .single();

    if (updErr || !updated) throw new Error(updErr?.message || "Failed to save assessment.");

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

    return toStudyGuidePublic(updated as Record<string, unknown>);
  },

  /**
   * 8. STUDY PAGE — Evaluate Knowledge Check (Step 10)
   */
  async evaluateStudyKnowledgeCheck(
    student: StudentProfile,
    studyId: string,
    selectedOption: OptionId
  ): Promise<{ guide: StudyGuidePublic; correct: boolean; feedback: string }> {
    const supabase = await createClient();

    const { data: row } = await supabase
      .from("study_guides")
      .select("*")
      .eq("id", studyId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (!row) throw new Error("Study guide not found.");

    const checkVault = decryptProtectedJson<StudyCheckVault>(String(row.protected_check));
    const correct = selectedOption === checkVault.correct_answer;

    const feedback = correct
      ? checkVault.explanation
      : "Revisit the Step-by-Step Explanation and Conceptual Understanding above, then test your reasoning again.";

    const now = new Date().toISOString();
    const { data: updated, error: updErr } = await supabase
      .from("study_guides")
      .update({
        knowledge_check_passed: correct,
        knowledge_check_selected: selectedOption,
        knowledge_check_feedback: feedback,
        updated_at: now,
      })
      .eq("id", studyId)
      .eq("student_id", student.id)
      .select("*")
      .single();

    if (updErr || !updated) throw new Error(updErr?.message || "Failed to update knowledge check.");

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
      guide: toStudyGuidePublic(updated as Record<string, unknown>),
      correct,
      feedback,
    };
  },
};
