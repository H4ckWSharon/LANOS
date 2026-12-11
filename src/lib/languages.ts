export interface LanguageOption {
  value: string;
  label: string;
  nativeName: string;
  rtl?: boolean;
}

/**
 * Global language support across Europe, South Asia, Middle East, East Asia, Americas & Africa.
 * Students can also choose "Auto" (match any language they write in) or type any custom language.
 */
export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { value: "Auto", label: "Auto-detect (All Languages)", nativeName: "Auto" },
  { value: "English", label: "English", nativeName: "English" },
  { value: "Deutsch", label: "German (Deutsch)", nativeName: "Deutsch" },
  { value: "हिन्दी (Hindi)", label: "Hindi (हिन्दी)", nativeName: "हिन्दी" },
  { value: "മലയാളം (Malayalam)", label: "Malayalam (മലയാളം)", nativeName: "മലയാളം" },
  { value: "தமிழ் (Tamil)", label: "Tamil (தமிழ்)", nativeName: "தமிழ்" },
  { value: "తెలుగు (Telugu)", label: "Telugu (తెలుగు)", nativeName: "తెలుగు" },
  { value: "ಕನ್ನಡ (Kannada)", label: "Kannada (ಕನ್ನಡ)", nativeName: "ಕನ್ನಡ" },
  { value: "বাংলা (Bengali)", label: "Bengali (বাংলা)", nativeName: "বাংলা" },
  { value: "मराठी (Marathi)", label: "Marathi (मराठी)", nativeName: "मराठी" },
  { value: "ગુજરાતી (Gujarati)", label: "Gujarati (ગુજરાતી)", nativeName: "ગુજરાતી" },
  { value: "ਪੰਜਾਬੀ (Punjabi)", label: "Punjabi (ਪੰਜਾਬੀ)", nativeName: "ਪੰਜਾਬੀ" },
  { value: "اردو (Urdu)", label: "Urdu (اردو)", nativeName: "اردو", rtl: true },
  { value: "Español", label: "Spanish (Español)", nativeName: "Español" },
  { value: "Français", label: "French (Français)", nativeName: "Français" },
  { value: "العربية (Arabic)", label: "Arabic (العربية)", nativeName: "العربية", rtl: true },
  { value: "Português", label: "Portuguese (Português)", nativeName: "Português" },
  { value: "Italiano", label: "Italian (Italiano)", nativeName: "Italiano" },
  { value: "Nederlands", label: "Dutch (Nederlands)", nativeName: "Nederlands" },
  { value: "Türkçe", label: "Turkish (Türkçe)", nativeName: "Türkçe" },
  { value: "Polski", label: "Polish (Polski)", nativeName: "Polski" },
  { value: "Русский", label: "Russian (Русский)", nativeName: "Русский" },
  { value: "Українська", label: "Ukrainian (Українська)", nativeName: "Українська" },
  { value: "简体中文 (Chinese)", label: "Chinese Simplified (简体中文)", nativeName: "简体中文" },
  { value: "日本語 (Japanese)", label: "Japanese (日本語)", nativeName: "日本語" },
  { value: "한국어 (Korean)", label: "Korean (한국어)", nativeName: "한국어" },
  { value: "Bahasa Indonesia", label: "Indonesian (Bahasa Indonesia)", nativeName: "Bahasa Indonesia" },
  { value: "Tiếng Việt", label: "Vietnamese (Tiếng Việt)", nativeName: "Tiếng Việt" },
  { value: "ไทย (Thai)", label: "Thai (ไทย)", nativeName: "ไทย" },
  { value: "Svenska", label: "Swedish (Svenska)", nativeName: "Svenska" },
  { value: "Ελληνικά (Greek)", label: "Greek (Ελληνικά)", nativeName: "Ελληνικά" },
  { value: "فارسی (Persian)", label: "Persian (فارسی)", nativeName: "فارسی", rtl: true },
  { value: "עברית (Hebrew)", label: "Hebrew (עברית)", nativeName: "עברית", rtl: true },
  { value: "Kiswahili", label: "Swahili (Kiswahili)", nativeName: "Kiswahili" },
];

const RTL_SCRIPT_REGEX = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

export function isRtlLanguage(preferredLanguage?: string, sampleText?: string): boolean {
  if (sampleText && RTL_SCRIPT_REGEX.test(sampleText)) {
    return true;
  }
  if (!preferredLanguage) return false;
  const lower = preferredLanguage.toLowerCase();
  return (
    lower.includes("arab") ||
    lower.includes("urdu") ||
    lower.includes("hebrew") ||
    lower.includes("persian") ||
    lower.includes("farsi") ||
    RTL_SCRIPT_REGEX.test(preferredLanguage)
  );
}

/**
 * Generates an airtight multilingual directive for Gemini prompts so 100% of student-visible
 * fields are rendered fluently in the chosen language (or exact language of student input).
 */
export function buildLanguageDirective(preferredLanguage: string, rawInput?: string): string {
  const pref = (preferredLanguage || "Auto").trim();
  const isAuto = !pref || pref.toLowerCase() === "auto" || pref.toLowerCase().startsWith("auto-");

  if (isAuto) {
    return `
MULTILINGUAL OUTPUT MANDATE (ALL LANGUAGES SUPPORTED):
- Automatically detect the exact language of the student's input${rawInput ? ` ("${rawInput.slice(0, 120)}")` : ""}.
- Write 100% of ALL student-facing values (topic, subject, question, all 4 options, reasoning_prompt, initial_nudge, progressive_hints, mastery_explanation, feedback, follow_up_question, exam questions, explanations, improvement plan, study guide sections, terms, examples, practice activities, self-assessment prompt) naturally, idiomatically, and accurately in THAT EXACT DETECTED LANGUAGE.
- If the student writes in German, reply 100% in natural German. If Malayalam, reply 100% in natural Malayalam. If Hindi, Arabic, Tamil, Spanish, Japanese, French, Turkish, or ANY other world language, reply 100% in that language!
- Keep JSON property keys and option letters ("A", "B", "C", "D") strictly in English ASCII so schema parsing never breaks.
- Never mix random untranslated English sentences into a non-English output (only include standard scientific symbols like CO₂, H₂O, V = IR, or clarify an international scientific term in parentheses where pedagogically helpful).
`.trim();
  }

  return `
MULTILINGUAL OUTPUT MANDATE (STRICT TARGET LANGUAGE = ${pref}):
- Write 100% of ALL student-facing values (topic, subject, question, all 4 options, reasoning_prompt, initial_nudge, progressive_hints, mastery_explanation, feedback, follow_up_question, exam questions, explanations, improvement plan, study guide sections, terms, examples, practice activities, self-assessment prompt) naturally, idiomatically, and accurately in ${pref}.
- Even if the student typed a topic name in English or another script, translate and teach the full experience fluently in ${pref}.
- Keep JSON property keys and option letters ("A", "B", "C", "D") strictly in English ASCII so schema parsing never breaks.
- Use clean Unicode notation (CO₂, H₂O, x², °C, m⁻¹) instead of raw LaTeX dollar-signs or messy markdown.
`.trim();
}
