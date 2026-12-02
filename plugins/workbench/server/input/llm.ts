import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1";

/** Set from the plugin's input settings; empty strings fall back to dsh's key and DashScope. */
let overrides = { apiKey: "", baseUrl: "" };

export function setLlmOverrides(next: { apiKey?: string; baseUrl?: string }) {
  overrides = { apiKey: (next.apiKey ?? "").trim(), baseUrl: (next.baseUrl ?? "").trim().replace(/\/+$/, "") };
}

/** The Bailian (DashScope) key that dsh is configured with, read from ~/.dsh/.credentials.yaml each time. */
export function readDshKey(): string | null {
  try {
    const text = fs.readFileSync(path.join(os.homedir(), ".dsh", ".credentials.yaml"), "utf-8");
    const refs = text.split(/^refs:\s*$/m)[1] ?? "";
    const m = refs.match(/^\s+DASHSCOPE_API_KEY:\s*["']?([^"'\s]+)["']?\s*$/m);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/** The key in use: the settings page wins, then DASHSCOPE_API_KEY in the environment, then dsh's. */
export function readBailianKey(): string | null {
  return overrides.apiKey || process.env.DASHSCOPE_API_KEY || readDshKey();
}

export function llmBaseUrl(): string {
  return overrides.baseUrl || DEFAULT_BASE_URL;
}

export interface LlmUsage {
  calls: number;
  promptTokens: number;
  completionTokens: number;
}

export const usage: LlmUsage = { calls: 0, promptTokens: 0, completionTokens: 0 };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Pulls the first JSON object or array out of a reply, tolerating ``` fences. */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[[{]/);
    const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error(`模型没有返回 JSON：${cleaned.slice(0, 120)}`);
  }
}

/** One chat call that must answer with a JSON object. Retries rate limits and bad JSON twice. */
export async function chatJson(opts: {
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<unknown> {
  const key = readBailianKey();
  if (!key) throw new Error("没有可用的 API Key：在工作台设置里填，或在 ~/.dsh/.credentials.yaml 里配 DASHSCOPE_API_KEY");
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 120_000);
    try {
      const res = await fetch(`${llmBaseUrl()}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: opts.model,
          messages: [
            { role: "system", content: opts.system },
            { role: "user", content: opts.user },
          ],
          response_format: { type: "json_object" },
          enable_thinking: false,
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? 2000,
        }),
        signal: controller.signal,
      });
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`百炼返回 HTTP ${res.status}`);
        await sleep(2000 * (attempt + 1));
        continue;
      }
      const body = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        error?: { message?: string };
        message?: string;
      };
      if (!res.ok) throw new Error(`百炼返回 HTTP ${res.status}：${body.error?.message ?? body.message ?? ""}`.slice(0, 240));
      usage.calls += 1;
      usage.promptTokens += body.usage?.prompt_tokens ?? 0;
      usage.completionTokens += body.usage?.completion_tokens ?? 0;
      return extractJson(body.choices?.[0]?.message?.content ?? "");
    } catch (err) {
      lastError = err;
      if (err instanceof Error && /HTTP 4\d\d/.test(err.message) && !/429/.test(err.message)) throw err;
      await sleep(1500 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** One tiny call to check a key, endpoint and model before saving them. */
export async function testLlm(apiKey: string, baseUrl: string, model: string): Promise<{ ok: boolean; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`${(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "回复 ok" }], max_tokens: 5, enable_thinking: false }),
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; message?: string };
    if (!res.ok) return { ok: false, message: `HTTP ${res.status}：${body.error?.message ?? body.message ?? ""}`.slice(0, 200) };
    return { ok: true, message: `能用：${model} 正常回复` };
  } catch (err) {
    return { ok: false, message: `连不上：${(err as Error).message}` };
  } finally {
    clearTimeout(timer);
  }
}
