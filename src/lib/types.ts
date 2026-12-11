export type LearningMode = "think" | "exam" | "study";
export type OptionId = "A" | "B" | "C" | "D";
export type DifficultyLevel = "foundation" | "standard" | "advanced";
export type QuestionDifficulty = "easy" | "medium" | "hard";
export type UserRole = "student" | "parent" | "teacher" | "admin";
export type ParentalConsentStatus = "not_required" | "pending" | "verified";

export interface StudentProfile {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: UserRole;
  age: number; // Exact student age (6-19)
  academicLevel: string; // e.g., "Class 10", "Klasse 9 (Gymnasium)", "Grade 6"
  board: string; // e.g., "CBSE", "SCERT Kerala", "German Gymnasium", "IB"
  ageGroup: "under_13" | "13_to_15" | "16_to_19";
  emailVerified: boolean;
  parentEmail: string | null;
  parentalConsentStatus: ParentalConsentStatus;
  parentalConsentVerified: boolean;
  preferredLanguage: string; // "Auto" or any world language e.g. "Deutsch", "English", "മലയാളം (Malayalam)"
  notificationsEnabled: boolean;
  difficultyLevel: DifficultyLevel;
  streakDays: number;
  testsTaken: number;
  avgScore: number;
  retentionScore: number;
  subjectsStudied: string[];
  topicsAttempted: string[];
  createdAt: string;
}

export interface ActiveSessionInfo {
  id: string;
  userAgent: string;
  lastSeenAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ThinkOption {
  id: OptionId;
  text: string;
}

export interface ThinkInteractionMessage {
  id: string;
  role: "student" | "lanos";
  text: string;
  selectedOption?: OptionId;
  hintLevel?: number;
  followUpQuestion?: string;
  compareOptions?: [OptionId, OptionId];
  status?: "prompt_reasoning" | "reconsider" | "hint" | "mastered" | "guided_walkthrough";
  createdAt: string;
}

/**
 * STRICT PUBLIC DTO — correctOption and misconceptionMap MUST NEVER appear here
 * before the student genuinely masters or completes guided discovery.
 */
export interface ThinkSessionPublic {
  id: string;
  mode: "think";
  originalInput: string;
  topic: string;
  subject: string;
  academicLabel: string;
  question: string;
  options: ThinkOption[];
  reasoningPrompt: string;
  initialNudge: string;
  difficulty: QuestionDifficulty;
  revealAnswer: boolean;
  revealedCorrectOption?: OptionId;
  masteryExplanation?: string;
  selectedOption?: OptionId;
  attemptsCount: number;
  hintsUsed: number;
  solved: boolean;
  messages: ThinkInteractionMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ThinkChallengeProtected {
  mode: "think";
  topic: string;
  subject: string;
  question: string;
  options: ThinkOption[];
  correct_option: OptionId;
  reveal_answer: false;
  reasoning_prompt: string;
  initial_nudge: string;
  difficulty: QuestionDifficulty;
  concept: string;
  misconception_map: Record<OptionId, string>;
  progressive_hints: [string, string, string];
  mastery_explanation: string;
}

/**
 * Matches the supplied Exam JSON Schema reference images for protected server storage.
 */
export interface ExamQuestionProtected {
  question_id: string;
  question: string;
  options: Record<OptionId, string>;
  correct_answer: OptionId;
  explanation: string;
  difficulty: QuestionDifficulty;
  concept: string;
}

export interface ExamGeneratedPayload {
  exam_title: string;
  topic: string;
  subject: string;
  total_questions: number;
  questions: ExamQuestionProtected[];
}

/**
 * STRICT PUBLIC DTO — correct_answer and explanation are omitted while in_progress.
 */
export interface ExamQuestionPublic {
  question_id: string;
  question_index: number;
  question: string;
  options: Record<OptionId, string>;
  difficulty: QuestionDifficulty;
  concept: string;
}

export interface ExamTopicPerformance {
  concept: string;
  correct: number;
  total: number;
  percentage: number;
  status: "strong" | "developing" | "needs_focus";
}

export interface ExamQuestionReview {
  question_id: string;
  question_index: number;
  question: string;
  options: Record<OptionId, string>;
  selected_answer: OptionId | null;
  correct_answer: OptionId;
  is_correct: boolean;
  explanation: string;
  concept: string;
  difficulty: QuestionDifficulty;
}

export interface ExamKnowledgeGapDetected {
  concept: string;
  subject: string;
  topic: string;
  gap_type: "conceptual_confusion" | "weak_reasoning" | "knowledge_missing";
  severity: "high" | "medium" | "low";
  reason: string;
  recommended_study_focus: string;
}

export interface ExamEvaluationReport {
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  unanswered_questions: number;
  total_score: number;
  percentage: number;
  topic_wise_performance: ExamTopicPerformance[];
  understood_concepts: string[];
  misunderstood_concepts: string[];
  difficult_question_types: string[];
  mistake_root_cause: string;
  knowledge_gaps: ExamKnowledgeGapDetected[];
  personalised_improvement_plan: string;
  recommended_study_topics: string[];
  question_reviews: ExamQuestionReview[];
}

export interface ExamSessionPublic {
  id: string;
  exam_title: string;
  topic: string;
  subject: string;
  academic_label: string;
  total_questions: number;
  duration_seconds: number;
  status: "in_progress" | "submitted";
  started_at: string;
  submitted_at: string | null;
  answers: Record<string, OptionId>;
  questions: ExamQuestionPublic[];
  evaluation: ExamEvaluationReport | null;
}

export interface StudyTerm {
  term: string;
  meaning: string;
}

export interface StudyStep {
  step_number: number;
  title: string;
  explanation: string;
  check_in_thought: string;
}

export interface StudyExample {
  title: string;
  scenario: string;
  connection: string;
}

export interface StudyPracticeActivity {
  id: string;
  prompt: string;
  hint: string;
}

export interface StudyKnowledgeCheckPublic {
  question: string;
  options: Record<OptionId, string>;
  concept: string;
}

export interface StudyKnowledgeCheckProtected extends StudyKnowledgeCheckPublic {
  correct_answer: OptionId;
  explanation: string;
}

export interface StudySectionsProtected {
  title: string;
  subject: string;
  topic: string;
  chapter_label: string;
  introduction: string;
  basic_concepts: string[];
  important_terms: StudyTerm[];
  step_by_step_explanation: StudyStep[];
  conceptual_understanding: string;
  guiding_questions: string[];
  examples: StudyExample[];
  practice_activities: StudyPracticeActivity[];
  self_assessment_prompt: string;
  knowledge_check: StudyKnowledgeCheckProtected;
}

export interface StudySectionsPublic extends Omit<StudySectionsProtected, "knowledge_check"> {
  knowledge_check: StudyKnowledgeCheckPublic;
}

export interface StudySelfAssessmentEntry {
  id: string;
  studentResponse: string;
  understandingLevel: "emerging" | "developing" | "strong";
  feedback: string;
  strengths: string[];
  missingLinks: string[];
  nextGuidingQuestion: string;
  createdAt: string;
}

export interface StudyGuidePublic {
  id: string;
  title: string;
  topic: string;
  subject: string;
  chapterLabel: string;
  difficultyLevel: DifficultyLevel;
  sections: StudySectionsPublic;
  selfAssessments: StudySelfAssessmentEntry[];
  knowledgeCheckPassed: boolean;
  knowledgeCheckSelected?: OptionId;
  knowledgeCheckFeedback?: string;
  sourceGapId?: string | null;
  sectionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeGapRecord {
  id: string;
  studentId: string;
  subject: string;
  topic: string;
  concept: string;
  gapType: "conceptual_confusion" | "weak_reasoning" | "knowledge_missing";
  severity: "high" | "medium" | "low";
  mistakeCount: number;
  masteryScore: number;
  sourceMode: LearningMode;
  recommendedStudyFocus: string;
  resolved: boolean;
  lastSeenAt: string;
}

export interface RetentionIndicator {
  subject: string;
  topic: string;
  correctCount: number;
  incorrectCount: number;
  repeatedMistakes: number;
  retentionScore: number;
  nextReviewAt: string;
}

export interface HistoryItem {
  id: string;
  mode: LearningMode;
  title: string;
  subject: string;
  academicLabel: string;
  subtitle: string;
  badge?: string;
  createdAt: string;
  updatedAt: string;
}
