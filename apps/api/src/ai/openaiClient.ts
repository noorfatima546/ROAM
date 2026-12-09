// OpenAI client for ROAM AI planning — server-side ONLY.
//
// The API key comes from the OPENAI_API_KEY environment variable and is
// never logged, never sent to the frontend, and never committed anywhere.
// Model is configurable via OPENAI_MODEL (default gpt-4o-mini).
//
// If no key is configured, callers fall back to the offline planner in
// planGenerator.ts — AI planning still works, just without a real LLM.
// Uses the built-in fetch (Node 20+) against the Chat Completions API
// with response_format json_object, so no extra npm dependency is needed.

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const DEFAULT_MODEL = "gpt-4o-mini";
const DEFAULT_TIMEOUT_MS = 30_000;

export function isOpenAiEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim());
}

export function getOpenAiModel(): string {
  const m = (process.env.OPENAI_MODEL || "").trim();
  return m || DEFAULT_MODEL;
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/**
 * Call OpenAI Chat Completions and return the assistant's message text.
 * Throws on network errors, timeouts, non-2xx statuses, or empty replies.
 * The error message never contains the API key or the request body.
 */
export async function callOpenAiJson(
  messages: ChatMessage[],
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY || "";
  if (!apiKey.trim()) throw new Error("OPENAI_API_KEY is not configured");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: getOpenAiModel(),
        messages,
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      // Do not include the response body — it can contain request echoes.
      throw new Error(`OpenAI request failed (HTTP ${res.status})`);
    }
    const data: any = await res.json();
    const text: unknown = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("OpenAI returned an empty reply");
    }
    return text;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`OpenAI request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
