import { z } from "zod";
import type { OptionId } from "@/lib/types";

export const OptionIdSchema = z.enum(["A", "B", "C", "D"]);
export const QuestionDifficultySchema = z.enum(["easy", "medium", "hard"]);

const ThinkOptionSchema = z.object({
  id: OptionIdSchema,
  text: z.string().trim().min(1).max(420),
});

export const ThinkChallengeSchema = z
  .object({
    mode: z.literal("think"),
    topic: z.string().trim().min(2).max(160),
    subject: z.string().trim().min(2).max(80),
    question: z.string().trim().min(6).max(580),
    options: z.array(ThinkOptionSchema).length(4),
    correct_option: OptionIdSchema,
    reveal_answer: z.literal(false),
    reasoning_prompt: z.string().trim().min(6).max(380),
    initial_nudge: z.string().trim().min(6).max(380),
    difficulty: QuestionDifficultySchema,
    concept: z.string().trim().min(2).max(180),
    misconception_map: z.object({
      A: z.string().trim().min(4).max(420),
      B: z.string().trim().min(4).max(420),
      C: z.string().trim().min(4).max(420),
      D: z.string().trim().min(4).max(420),
    }),
    progressive_hints: z.tuple([
      z.string().trim().min(6).max(380),
      z.string().trim().min(6).max(380),
      z.string().trim().min(6).max(380),
    ]),
    mastery_explanation: z.string().trim().min(10).max(850),
  })
  .superRefine((val, ctx) => {
    const ids = val.options.map((o) => o.id);
    const expected: OptionId[] = ["A", "B", "C", "D"];
    if (expected.some((id) => !ids.includes(id))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Options must include exactly one each of A, B, C, and D.",
      });
    }
    const uniqueTexts = new Set(val.options.map((o) => o.text.toLowerCase().trim()));
    if (uniqueTexts.size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "All four options must be distinct.",
      });
    }
    const leakPattern = new RegExp(
      `\\b(correct\\s+(answer|option)\\s+is\\s+${val.correct_option}|option\\s+${val.correct_option}\\s+is\\s+correct|richtige\\s+antwort\\s+ist\\s+${val.correct_option})\\b`,
      "i"
    );
    if (leakPattern.test(val.initial_nudge) || leakPattern.test(val.reasoning_prompt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Initial nudge or reasoning prompt leaked the correct answer.",
      });
    }
  });

export const ThinkSocraticReplySchema = z.object({
  feedback: z.string().trim().min(8).max(780),
  follow_up_question: z.string().trim().min(6).max(380),
  compare_options: z.tuple([OptionIdSchema, OptionIdSchema]).nullable().optional(),
  detected_gap_type: z
    .enum(["none", "conceptual_confusion", "weak_reasoning", "knowledge_missing"])
    .default("none"),
  detected_gap_focus: z.string().trim().max(320).optional().default(""),
  reasoning_quality: z.enum(["weak", "developing", "strong"]).default("developing"),
});

export const ExamQuestionSchema = z
  .object({
    question_id: z.string().trim().min(1).max(20),
    question: z.string().trim().min(6).max(580),
    options: z.object({
      A: z.string().trim().min(1).max(360),
      B: z.string().trim().min(1).max(360),
      C: z.string().trim().min(1).max(360),
      D: z.string().trim().min(1).max(360),
    }),
    correct_answer: OptionIdSchema,
    explanation: z.string().trim().min(6).max(650),
    difficulty: QuestionDifficultySchema,
    concept: z.string().trim().min(2).max(180),
  })
  .superRefine((q, ctx) => {
    const vals = [q.options.A, q.options.B, q.options.C, q.options.D].map((s) =>
      s.toLowerCase().trim()
    );
    if (new Set(vals).size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Question ${q.question_id} has duplicate options.`,
      });
    }
  });

export function buildExamPayloadSchema(expectedCount: number) {
  return z.object({
    exam_title: z.string().trim().min(3).max(180),
    topic: z.string().trim().min(2).max(160),
    subject: z.string().trim().min(2).max(80),
    total_questions: z.number().int().refine((n) => n === expectedCount, {
      message: `total_questions must equal ${expectedCount}`,
    }),
    questions: z.array(ExamQuestionSchema).length(expectedCount),
  });
}

export const ExamCognitiveAnalysisSchema = z.object({
  understood_concepts: z.array(z.string().trim().min(2).max(180)).max(12),
  misunderstood_concepts: z.array(z.string().trim().min(2).max(180)).max(12),
  difficult_question_types: z.array(z.string().trim().min(2).max(180)).max(6),
  mistake_root_cause: z.string().trim().min(8).max(650),
  knowledge_gaps: z
    .array(
      z.object({
        concept: z.string().trim().min(2).max(180),
        gap_type: z.enum(["conceptual_confusion", "weak_reasoning", "knowledge_missing"]),
        severity: z.enum(["high", "medium", "low"]),
        reason: z.string().trim().min(6).max(380),
        recommended_study_focus: z.string().trim().min(6).max(360),
      })
    )
    .max(6),
  personalised_improvement_plan: z.string().trim().min(12).max(800),
  recommended_study_topics: z.array(z.string().trim().min(2).max(180)).max(5),
});

export const StudyGuideSchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    subject: z.string().trim().min(2).max(80),
    topic: z.string().trim().min(2).max(160),
    chapter_label: z.string().trim().min(2).max(120),
    introduction: z.string().trim().min(15).max(850),
    basic_concepts: z.array(z.string().trim().min(4).max(380)).min(2).max(6),
    important_terms: z
      .array(
        z.object({
          term: z.string().trim().min(1).max(120),
          meaning: z.string().trim().min(4).max(380),
        })
      )
      .min(3)
      .max(8),
    step_by_step_explanation: z
      .array(
        z.object({
          step_number: z.number().int().min(1).max(10),
          title: z.string().trim().min(2).max(160),
          explanation: z.string().trim().min(12).max(680),
          check_in_thought: z.string().trim().min(6).max(340),
        })
      )
      .min(3)
      .max(6),
    conceptual_understanding: z.string().trim().min(15).max(760),
    guiding_questions: z.array(z.string().trim().min(6).max(360)).min(2).max(5),
    examples: z
      .array(
        z.object({
          title: z.string().trim().min(2).max(140),
          scenario: z.string().trim().min(8).max(480),
          connection: z.string().trim().min(8).max(400),
        })
      )
      .min(2)
      .max(4),
    practice_activities: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          prompt: z.string().trim().min(8).max(440),
          hint: z.string().trim().min(6).max(340),
        })
      )
      .min(2)
      .max(4),
    self_assessment_prompt: z.string().trim().min(10).max(480),
    knowledge_check: z.object({
      question: z.string().trim().min(6).max(480),
      options: z.object({
        A: z.string().trim().min(1).max(320),
        B: z.string().trim().min(1).max(320),
        C: z.string().trim().min(1).max(320),
        D: z.string().trim().min(1).max(320),
      }),
      correct_answer: OptionIdSchema,
      explanation: z.string().trim().min(8).max(560),
      concept: z.string().trim().min(2).max(180),
    }),
  })
  .superRefine((val, ctx) => {
    const opts = Object.values(val.knowledge_check.options).map((o) => o.toLowerCase().trim());
    if (new Set(opts).size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Knowledge check must have 4 distinct options.",
      });
    }
  });

export const StudyAdaptationSchema = z.object({
  difficulty_level: z.enum(["foundation", "standard", "advanced"]),
  adapted_introduction: z.string().trim().min(12).max(760),
  adapted_steps: z
    .array(
      z.object({
        step_number: z.number().int().min(1).max(10),
        title: z.string().trim().min(2).max(160),
        explanation: z.string().trim().min(12).max(680),
        check_in_thought: z.string().trim().min(6).max(340),
      })
    )
    .min(3)
    .max(6),
  extra_example: z.object({
    title: z.string().trim().min(2).max(140),
    scenario: z.string().trim().min(8).max(480),
    connection: z.string().trim().min(8).max(400),
  }),
  guiding_question: z.string().trim().min(6).max(360),
  tutor_note: z.string().trim().min(8).max(380),
});

export const StudySelfAssessmentEvalSchema = z.object({
  understanding_level: z.enum(["emerging", "developing", "strong"]),
  feedback: z.string().trim().min(10).max(700),
  strengths: z.array(z.string().trim().min(2).max(260)).min(1).max(4),
  missing_links: z.array(z.string().trim().min(2).max(260)).max(4),
  next_guiding_question: z.string().trim().min(6).max(360),
});

/**
 * Multilingual safety sanitization so Socratic feedback NEVER leaks the hidden answer letter prematurely.
 */
export function sanitizeSocraticLeak(text: string, correctOption: OptionId): string {
  const patterns = [
    new RegExp(`\\b(the\\s+correct\\s+(answer|option)\\s+is\\s+${correctOption})\\b`, "gi"),
    new RegExp(`\\b(option\\s+${correctOption}\\s+is\\s+(the\\s+)?(right|correct))\\b`, "gi"),
    new RegExp(`\\b(you\\s+should\\s+(pick|choose|select)\\s+${correctOption})\\b`, "gi"),
    new RegExp(`\\b(die\\s+richtige\\s+(antwort|option)\\s+ist\\s+${correctOption})\\b`, "gi"),
    new RegExp(`\\b(antwort\\s+${correctOption}\\s+ist\\s+richtig)\\b`, "gi"),
    new RegExp(`\\b(la\\s+respuesta\\s+correcta\\s+es\\s+${correctOption})\\b`, "gi"),
    new RegExp(`\\b(la\\s+bonne\\s+r[ée]ponse\\s+est\\s+${correctOption})\\b`, "gi"),
  ];
  let safe = text;
  for (const p of patterns) {
    safe = safe.replace(p, "re-examine the underlying principle behind each choice");
  }
  return safe;
}
