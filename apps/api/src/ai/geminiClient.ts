// Gemini client for ROAM AI planning — server-side ONLY.
//
// This is the PRIMARY LLM (Noor chose the Gemini free tier on 9 Dec 2026
// so ROAM stays free — OpenAI has no permanent free tier and requires a
// payment method). The API key comes from the GEMINI_API_KEY environment
// variable and is never logged, never sent to the frontend, and never
// committed anywhere. Model is configurable via GEMINI_MODEL
// (default gemini-3.5-flash-lite — gemini-2.5-flash was retired for new
// Google AI Studio projects in late 2026 and returns HTTP 404 for new
// keys, so it must not be the default).
//
// If no key is configured, callers fall back to OpenAI (if set) and then
// to the offline planner in planGenerator.ts — AI planning still works,
// just without a real LLM. Uses the built-in fetch (Node 20+) against the
// Google Generative Language API (REST, no SDK / no extra npm dependency):
//   POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
// Auth is the `x-goog-api-key` header (the key is NOT put in the URL, so
// it never lands in access logs). JSON output is requested via
// generationConfig.responseMimeType = "application/json".
//
// Free-tier note: Google AI Studio keys are free (no credit card) with
// daily request limits that vary by model — check the quotas in AI Studio.
// A 429 (daily limit hit) is a normal free-tier event: callers treat it
// like any other HTTP error and fall back to the offline chunk for that
// plan, never failing the whole trip.

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_TIMEOUT_MS = 30_000;

export function isGeminiEnabled(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

export function getGeminiModel(): string {
  const m = (process.env.GEMINI_MODEL || "").trim();
  return m || DEFAULT_MODEL;
}

export interface GeminiMessage {
  role: "system" | "user";
  content: string;
}

/**
 * Call Gemini generateContent and return the model's text reply.
 * Throws on network errors, timeouts, non-2xx statuses, blocked/empty
 * replies. The error message never contains the API key or the request body.
 */
export async function callGeminiJson(
  messages: GeminiMessage[],
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey.trim()) throw new Error("GEMINI_API_KEY is not configured");
  const model = encodeURIComponent(getGeminiModel());
  const url = `${GEMINI_BASE}/${model}:generateContent`;
  // Gemini has no separate system role in the REST API — the system
  // instruction is sent as the first user turn, clearly labelled.
  const prompt = messages
    .map((m) => (m.role === "system" ? `SYSTEM INSTRUCTIONS:\n${m.content}` : m.content))
    .join("\n\n");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: "application/json",
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      // Do not include the response body — it can contain request echoes.
      throw new Error(`Gemini request failed (HTTP ${res.status})`);
    }
    const data: any = await res.json();
    const parts: unknown = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
      ? parts.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("")
      : "";
    if (!text.trim()) {
      const finish = data?.candidates?.[0]?.finishReason;
      throw new Error(
        finish ? `Gemini returned an empty reply (finishReason: ${finish})` : "Gemini returned an empty reply",
      );
    }
    return text;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Gemini request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
