import type { DifficultyLevel, StudentProfile } from "./types";

export const ACADEMIC_LEVEL_OPTIONS: string[] = [
  "Class 1 / Grade 1",
  "Class 2 / Grade 2",
  "Class 3 / Grade 3",
  "Class 4 / Grade 4",
  "Class 5 / Klasse 5",
  "Class 6 / Klasse 6",
  "Class 7 / Klasse 7",
  "Class 8 / Klasse 8",
  "Class 9 / Klasse 9",
  "Class 10 / Klasse 10",
  "Class 11 / Klasse 11",
  "Class 12 / Klasse 12 (Abitur)",
  "Klasse 13 (Abitur / Pre-Uni)",
  "First-Year College (Under 20)",
];

export const EDUCATION_BOARD_OPTIONS: string[] = [
  "German Gymnasium / Realschule",
  "CBSE",
  "SCERT Kerala",
  "ICSE / ISC",
  "IB (International Baccalaureate)",
  "Cambridge IGCSE / A-Level",
  "US K-12 / AP",
  "International / General",
];

export function deriveAgeGroup(age: number): StudentProfile["ageGroup"] {
  if (age < 13) return "under_13";
  if (age <= 15) return "13_to_15";
  return "16_to_19";
}

export function extractGradeNumber(academicLevel: string, fallbackAge: number): number {
  const match = academicLevel.match(/\b(1[0-3]|[1-9])\b/);
  if (match) {
    return Number(match[1]);
  }
  if (/college|uni|undergrad/i.test(academicLevel)) return 13;
  // Estimate grade from age (age 6 -> Class 1, age 15 -> Class 10)
  return Math.max(1, Math.min(13, fallbackAge - 5));
}

export interface CognitiveCalibration {
  bandLabel: string;
  gradeNumber: number;
  vocabularyRule: string;
  reasoningDepth: string;
  distractorDesign: string;
  exampleStyle: string;
  toneDirective: string;
}

/**
 * Calibrates AI output rigor, vocabulary, distractors, and examples strictly to the
 * student's exact AGE (6–19), CLASS/GRADE (1–13), BOARD/SYSTEM, and ADAPTIVE DIFFICULTY.
 */
export function buildCognitiveCalibration(
  student: Pick<StudentProfile, "age" | "academicLevel" | "board" | "ageGroup">,
  difficulty: DifficultyLevel
): CognitiveCalibration {
  const age = Math.max(6, Math.min(19, Number(student.age) || 15));
  const grade = extractGradeNumber(student.academicLevel || "Class 10", age);

  if (age <= 9 || grade <= 4) {
    return {
      bandLabel: `Early Primary (Age ${age}, ${student.academicLevel})`,
      gradeNumber: grade,
      vocabularyRule:
        "Use very clear, friendly, everyday words and short sentences (8–15 words). Define any new school word immediately with a familiar picture.",
      reasoningDepth:
        "Focus on concrete observable cause-and-effect (1-step reasoning). Never use heavy formulas, abstract symbols, or university jargon.",
      distractorDesign:
        "Create 3 plausible child-level guesses (everyday intuitions kids actually have), keeping all 4 options short, clear, and fair.",
      exampleStyle:
        "Everyday home, kitchen, playground, animals, sun/rain, toys, and simple stories a child can immediately visualize.",
      toneDirective:
        "Warm, curious, encouraging, never condescending. Celebrate observation and 'why?' thinking.",
    };
  }

  if (age <= 12 || grade <= 7) {
    return {
      bandLabel: `Upper Primary / Middle School (Age ${age}, ${student.academicLevel})`,
      gradeNumber: grade,
      vocabularyRule:
        "Use crisp middle-school language. Introduce proper curriculum terms clearly and connect each term directly to how it works.",
      reasoningDepth:
        "Build 2-step cause-and-effect reasoning, simple proportional comparisons, and structured classification. Avoid advanced calculus/organic notation.",
      distractorDesign:
        "Craft 3 realistic middle-school misconceptions (reversing cause/effect, confusing related organs/forces, mixing up states or units).",
      exampleStyle:
        "Relatable school-lab experiments, sports, bicycles, cooking, plants, maps, and everyday gadgets.",
      toneDirective:
        "Engaging, clear, mentor-like; spark curiosity by asking 'what would happen if we changed one thing?'",
    };
  }

  if (age <= 15 || grade <= 10) {
    return {
      bandLabel: `Secondary / High School (Age ${age}, ${student.academicLevel}, ${student.board})`,
      gradeNumber: grade,
      vocabularyRule:
        "Use accurate high-school academic terminology aligned to " +
        `${student.board} Class/Grade ${grade} curriculum standards.`,
      reasoningDepth:
        difficulty === "advanced"
          ? "Test multi-step conceptual & quantitative synthesis, formula interpretation (e.g., V=IR, P=1/f, balanced stoichiometry), and edge-case reasoning."
          : "Test conceptual mechanisms, standard equations/laws, sign conventions, unit consistency, and structured comparison.",
      distractorDesign:
        "Craft 3 sharp, diagnostic high-school distractors rooted in real exam mistakes (sign flips, factor-of-10 unit errors, confusing power with current, swapping reactants/products).",
      exampleStyle:
        "Real-world engineering, medical physiology, environmental science, optics, and board-exam scenarios.",
      toneDirective:
        "Respectful, intellectually stimulating, sharp Socratic coach — never childish, never robotic.",
    };
  }

  return {
    bandLabel: `Senior Secondary / Pre-University (Age ${age}, ${student.academicLevel}, ${student.board})`,
    gradeNumber: grade,
    vocabularyRule:
      `Use rigorous pre-university academic language aligned with ${student.board} (${student.academicLevel}) standards.`,
    reasoningDepth:
      "Require deep mechanistic reasoning, formal laws, mathematical relationships, competing models, limiting cases, and synthesis across sub-concepts.",
    distractorDesign:
      "Construct 3 subtle, intellectually demanding distractors that test boundary conditions, hidden assumptions, dimensional validity, and conceptual nuance — eliminate obvious throwaways.",
    exampleStyle:
      "Authentic scientific, mathematical, historical, or economic case studies, experimental anomalies, and Abitur / JEE / NEET / IB-grade applications.",
    toneDirective:
      "Sharp, collegial academic mentor who challenges assumptions and builds genuine analytical mastery.",
  };
}

export function formatCalibrationBlock(
  student: Pick<StudentProfile, "age" | "academicLevel" | "board" | "ageGroup">,
  difficulty: DifficultyLevel
): string {
  const cal = buildCognitiveCalibration(student, difficulty);
  return `
AGE & CLASS COGNITIVE CALIBRATION (MANDATORY):
- Learner Profile: Age ${student.age} years old | ${student.academicLevel} | System/Board: ${student.board}
- Developmental Band: ${cal.bandLabel} | Adaptive Tier: ${difficulty.toUpperCase()}
- Vocabulary & Sentence Style: ${cal.vocabularyRule}
- Reasoning & Curriculum Rigor: ${cal.reasoningDepth}
- Distractor Quality Bar: ${cal.distractorDesign}
- Examples & Context: ${cal.exampleStyle}
- Coaching Tone: ${cal.toneDirective}
- Formatting Quality: Write crisp, publication-grade prose with clean Unicode math/chemistry symbols (CO₂, H₂O, x², °C, ×, ÷, →). Never emit ugly raw LaTeX ($...$), redundant filler, or vague clichés.
`.trim();
}
