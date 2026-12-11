import { z } from "zod";
import { logServerEvent } from "@/lib/logger";

export interface GeminiCallOptions<T> {
  systemInstruction: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  temperature?: number;
  maxOutputTokens?: number;
  thinkingLevel?: "minimal" | "low" | "medium";
  thinkingBudget?: number;
  label: string;
}

export interface GeminiCallResult<T> {
  data: T;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
}

const CHILD_SAFE_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_LOW_AND_ABOVE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_LOW_AND_ABOVE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_LOW_AND_ABOVE" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_LOW_AND_ABOVE" },
];

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }
  return trimmed;
}

async function rawGenerateJson(
  systemInstruction: string,
  userPrompt: string,
  temperature: number,
  maxOutputTokens: number,
  thinkingLevel: "minimal" | "low" | "medium",
  thinkingBudget: number
): Promise<{ text: string; tokensIn: number; tokensOut: number }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const thinkingConfig = model.startsWith("gemini-3")
    ? { thinkingLevel }
    : { thinkingBudget };

  const body = {
    system_instruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    safetySettings: CHILD_SAFE_SETTINGS,
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: "application/json",
      thinkingConfig,
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 58000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Gemini API HTTP ${res.status}: ${errBody.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        finishReason?: string;
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
      promptFeedback?: { blockReason?: string };
    };

    if (json.promptFeedback?.blockReason) {
      throw new Error(
        `Safety filter blocked input (${json.promptFeedback.blockReason}). Please enter an appropriate educational topic.`
      );
    }

    const text =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    if (!text) {
      const reason = json.candidates?.[0]?.finishReason ?? "EMPTY";
      throw new Error(`Gemini returned an empty response (finishReason=${reason}).`);
    }

    return {
      text,
      tokensIn: json.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: json.usageMetadata?.candidatesTokenCount ?? 0,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Calls Gemini 3.1 Flash Lite in strict JSON mode with Zod validation and
 * automatic 1-attempt structured repair retry on schema mismatch.
 */
export async function generateStructuredJson<T>(
  opts: GeminiCallOptions<T>
): Promise<GeminiCallResult<T>> {
  const start = Date.now();
  let totalIn = 0;
  let totalOut = 0;
  let lastError: string | null = null;
  let prompt = opts.userPrompt;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await rawGenerateJson(
      opts.systemInstruction,
      prompt,
      opts.temperature ?? 0.4,
      opts.maxOutputTokens ?? 4096,
      attempt === 2 ? "minimal" : opts.thinkingLevel ?? "low",
      opts.thinkingBudget ?? 0
    );
    totalIn += result.tokensIn;
    totalOut += result.tokensOut;

    try {
      const cleaned = extractJsonText(result.text);
      const parsed = JSON.parse(cleaned);
      const validated = opts.schema.parse(parsed);
      return {
        data: validated,
        tokensIn: totalIn,
        tokensOut: totalOut,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      logServerEvent("warn", "gemini_schema_validation_retry", {
        label: opts.label,
        attempt,
        error: lastError.slice(0, 300),
      });

      prompt = `${opts.userPrompt}

IMPORTANT REPAIR INSTRUCTION:
Your previous JSON output failed strict schema validation with error:
${lastError.slice(0, 600)}

Return ONLY valid, complete JSON matching every field, exact array length, and constraint cleanly without markdown fences.`;
    }
  }

  throw new Error(`AI structured output validation failed for ${opts.label}: ${lastError}`);
}
