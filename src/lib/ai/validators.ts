import { z } from "zod";
import type { OptionId } from "@/lib/types";

export const OptionIdSchema = z.enum(["A", "B", "C", "D"]);
export const QuestionDifficultySchema = z.enum(["easy", "medium", "hard"]);

const ThinkOptionSchema = z.object({
  id: OptionIdSchema,
  text: z.string().trim().min(2).max(280),
});

export const ThinkChallengeSchema = z
  .object({
    mode: z.literal("think"),
    topic: z.string().trim().min(2).max(120),
    subject: z.string().trim().min(2).max(60),
    question: z.string().trim().min(8).max(400),
    options: z.array(ThinkOptionSchema).length(4),
    correct_option: OptionIdSchema,
    reveal_answer: z.literal(false),
    reasoning_prompt: z.string().trim().min(8).max(260),
    initial_nudge: z.string().trim().min(8).max(260),
    difficulty: QuestionDifficultySchema,
    concept: z.string().trim().min(2).max(140),
    misconception_map: z.object({
      A: z.string().trim().min(4).max(300),
      B: z.string().trim().min(4).max(300),
      C: z.string().trim().min(4).max(300),
      D: z.string().trim().min(4).max(300),
    }),
    progressive_hints: z.tuple([
      z.string().trim().min(8).max(260),
      z.string().trim().min(8).max(260),
      z.string().trim().min(8).max(260),
    ]),
    mastery_explanation: z.string().trim().min(12).max(500),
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
      `\\b(correct\\s+(answer|option)\\s+is\\s+${val.correct_option}|option\\s+${val.correct_option}\\s+is\\s+correct)\\b`,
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
  feedback: z.string().trim().min(10).max(550),
  follow_up_question: z.string().trim().min(8).max(280),
  compare_options: z.tuple([OptionIdSchema, OptionIdSchema]).nullable().optional(),
  detected_gap_type: z
    .enum(["none", "conceptual_confusion", "weak_reasoning", "knowledge_missing"])
    .default("none"),
  detected_gap_focus: z.string().trim().max(240).optional().default(""),
  reasoning_quality: z.enum(["weak", "developing", "strong"]).default("developing"),
});

export const ExamQuestionSchema = z
  .object({
    question_id: z.string().trim().min(1).max(20),
    question: z.string().trim().min(8).max(420),
    options: z.object({
      A: z.string().trim().min(1).max(240),
      B: z.string().trim().min(1).max(240),
      C: z.string().trim().min(1).max(240),
      D: z.string().trim().min(1).max(240),
    }),
    correct_answer: OptionIdSchema,
    explanation: z.string().trim().min(8).max(420),
    difficulty: QuestionDifficultySchema,
    concept: z.string().trim().min(2).max(140),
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
    exam_title: z.string().trim().min(3).max(140),
    topic: z.string().trim().min(2).max(120),
    subject: z.string().trim().min(2).max(60),
    total_questions: z.number().int().refine((n) => n === expectedCount, {
      message: `total_questions must equal ${expectedCount}`,
    }),
    questions: z.array(ExamQuestionSchema).length(expectedCount),
  });
}

export const ExamCognitiveAnalysisSchema = z.object({
  understood_concepts: z.array(z.string().trim().min(2).max(140)).max(12),
  misunderstood_concepts: z.array(z.string().trim().min(2).max(140)).max(12),
  difficult_question_types: z.array(z.string().trim().min(2).max(140)).max(6),
  mistake_root_cause: z.string().trim().min(10).max(400),
  knowledge_gaps: z
    .array(
      z.object({
        concept: z.string().trim().min(2).max(140),
        gap_type: z.enum(["conceptual_confusion", "weak_reasoning", "knowledge_missing"]),
        severity: z.enum(["high", "medium", "low"]),
        reason: z.string().trim().min(8).max(280),
        recommended_study_focus: z.string().trim().min(8).max(260),
      })
    )
    .max(6),
  personalised_improvement_plan: z.string().trim().min(15).max(550),
  recommended_study_topics: z.array(z.string().trim().min(2).max(140)).max(5),
});

export const StudyGuideSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    subject: z.string().trim().min(2).max(60),
    topic: z.string().trim().min(2).max(120),
    chapter_label: z.string().trim().min(3).max(80),
    introduction: z.string().trim().min(20).max(500),
    basic_concepts: z.array(z.string().trim().min(6).max(260)).min(2).max(6),
    important_terms: z
      .array(
        z.object({
          term: z.string().trim().min(2).max(80),
          meaning: z.string().trim().min(6).max(240),
        })
      )
      .min(3)
      .max(8),
    step_by_step_explanation: z
      .array(
        z.object({
          step_number: z.number().int().min(1).max(10),
          title: z.string().trim().min(3).max(120),
          explanation: z.string().trim().min(15).max(420),
          check_in_thought: z.string().trim().min(8).max(220),
        })
      )
      .min(3)
      .max(6),
    conceptual_understanding: z.string().trim().min(20).max(480),
    guiding_questions: z.array(z.string().trim().min(8).max(240)).min(2).max(5),
    examples: z
      .array(
        z.object({
          title: z.string().trim().min(3).max(100),
          scenario: z.string().trim().min(10).max(300),
          connection: z.string().trim().min(10).max(260),
        })
      )
      .min(2)
      .max(4),
    practice_activities: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(30),
          prompt: z.string().trim().min(10).max(300),
          hint: z.string().trim().min(8).max(220),
        })
      )
      .min(2)
      .max(4),
    self_assessment_prompt: z.string().trim().min(15).max(320),
    knowledge_check: z.object({
      question: z.string().trim().min(8).max(320),
      options: z.object({
        A: z.string().trim().min(1).max(220),
        B: z.string().trim().min(1).max(220),
        C: z.string().trim().min(1).max(220),
        D: z.string().trim().min(1).max(220),
      }),
      correct_answer: OptionIdSchema,
      explanation: z.string().trim().min(10).max(360),
      concept: z.string().trim().min(2).max(140),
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
  adapted_introduction: z.string().trim().min(15).max(480),
  adapted_steps: z
    .array(
      z.object({
        step_number: z.number().int().min(1).max(10),
        title: z.string().trim().min(3).max(120),
        explanation: z.string().trim().min(15).max(420),
        check_in_thought: z.string().trim().min(8).max(220),
      })
    )
    .min(3)
    .max(6),
  extra_example: z.object({
    title: z.string().trim().min(3).max(100),
    scenario: z.string().trim().min(10).max(300),
    connection: z.string().trim().min(10).max(260),
  }),
  guiding_question: z.string().trim().min(8).max(240),
  tutor_note: z.string().trim().min(10).max(260),
});

export const StudySelfAssessmentEvalSchema = z.object({
  understanding_level: z.enum(["emerging", "developing", "strong"]),
  feedback: z.string().trim().min(15).max(460),
  strengths: z.array(z.string().trim().min(3).max(180)).min(1).max(4),
  missing_links: z.array(z.string().trim().min(3).max(180)).max(4),
  next_guiding_question: z.string().trim().min(8).max(240),
});

/**
 * Safety sanitization so Socratic feedback NEVER leaks the hidden answer letter prematurely.
 */
export function sanitizeSocraticLeak(text: string, correctOption: OptionId): string {
  const patterns = [
    new RegExp(`\\b(the\\s+correct\\s+(answer|option)\\s+is\\s+${correctOption})\\b`, "gi"),
    new RegExp(`\\b(option\\s+${correctOption}\\s+is\\s+(the\\s+)?(right|correct))\\b`, "gi"),
    new RegExp(`\\b(you\\s+should\\s+(pick|choose|select)\\s+${correctOption})\\b`, "gi"),
  ];
  let safe = text;
  for (const p of patterns) {
    safe = safe.replace(p, "re-examine the scientific mechanism behind each choice");
  }
  return safe;
}
