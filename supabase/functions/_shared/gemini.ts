import { GeminiBusyError, geminiModelList, geminiRetryDelayMs } from "./gemini-policy.ts";

interface GeminiSchema {
  type: "object";
  properties: Record<string, unknown>;
  required: string[];
}

const RETRYABLE_STATUSES = new Set([429, 500, 503]);
const TRIES_PER_MODEL = 3;
const BUDGET_MS = 50_000;
const REQUEST_TIMEOUT_MS = 18_000;

export { GeminiBusyError, httpStatusFromError } from "./gemini-policy.ts";

class TransientGeminiError extends Error {
  status: number;
  retryAfter: string | null;

  constructor(status: number, message: string, retryAfter: string | null) {
    super(message);
    this.name = "TransientGeminiError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export async function geminiJson<T>(prompt: string, schema: GeminiSchema): Promise<T> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set. Add it in Supabase secrets.");
  }

  const models = geminiModelList(Deno.env.get("GEMINI_MODEL"), Deno.env.get("GEMINI_FALLBACK_MODELS"));
  const started = Date.now();
  let sawBusy = false;

  for (const model of models) {
    for (let attempt = 0; attempt < TRIES_PER_MODEL; attempt += 1) {
      const remaining = BUDGET_MS - (Date.now() - started);
      const timeoutMs = Math.min(REQUEST_TIMEOUT_MS, remaining - 250);
      if (timeoutMs < 2_000) throw new GeminiBusyError();

      try {
        return await requestModel<T>(apiKey, model, prompt, schema, timeoutMs);
      } catch (error) {
        if (!(error instanceof TransientGeminiError)) throw error;
        if (error.status === 404) break;
        sawBusy = true;
        const delay = geminiRetryDelayMs(attempt, error.retryAfter);
        const canRetry = attempt < TRIES_PER_MODEL - 1 && BUDGET_MS - (Date.now() - started) >= delay + 2_000;
        if (!canRetry) break;
        await sleep(delay);
      }
    }
  }

  if (sawBusy) throw new GeminiBusyError();
  throw new Error("مدل هوش مصنوعی در دسترس نیست. GEMINI_MODEL را در سوپابیس بررسی کنید.");
}

async function requestModel<T>(
  apiKey: string,
  model: string,
  prompt: string,
  schema: GeminiSchema,
  timeoutMs: number,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
          responseSchema: schema,
        },
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "network error";
    throw new TransientGeminiError(503, message, null);
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || response.statusText;
    if (RETRYABLE_STATUSES.has(response.status) || response.status === 404) {
      throw new TransientGeminiError(response.status, message, response.headers.get("retry-after"));
    }
    throw new Error(`Gemini request failed (${response.status}): ${message}`);
  }

  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part.text ?? "")
    .join("")
    .trim();
  if (!text) {
    const reason = payload?.candidates?.[0]?.finishReason || "empty response";
    throw new TransientGeminiError(503, `Gemini returned no text (${reason}).`, null);
  }

  try {
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    return JSON.parse(cleaned) as T;
  } catch {
    throw new TransientGeminiError(503, "Gemini returned invalid JSON.", null);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
