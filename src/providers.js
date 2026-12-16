import { sleep } from "./utils.js";
import { mockComplete } from "./mock.js";

export class ProviderError extends Error {
  constructor(message, { status, retryable = false, retryAfterMs, cause } = {}) {
    super(message, { cause });
    this.name = "ProviderError";
    this.status = status;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504, 520, 521, 522, 524, 529]);

export function resolveApiKey(agent, env = process.env) {
  if (agent.apiKey) return agent.apiKey;
  if (agent.apiKeyEnv && env[agent.apiKeyEnv]) return env[agent.apiKeyEnv];
  return "";
}

function summarizeErrorBody(text) {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  try {
    const data = JSON.parse(text);
    const msg = data?.error?.message || (typeof data?.error === "string" ? data.error : "") || data?.message;
    if (msg) return String(msg).slice(0, 200);
  } catch {
    // fall through to raw text
  }
  return cleaned.slice(0, 160) || "（空响应）";
}

export async function chatCompletion({ agent, messages, options = {}, meta = {} }) {
  if (agent.mock) return mockComplete({ agent, messages, meta });

  const env = options.env || process.env;
  const apiKey = resolveApiKey(agent, env);
  if (!apiKey && !agent.apiKeyOptional) {
    throw new ProviderError(
      `模型「${agent.name}」缺少 API Key：请在环境变量 ${agent.apiKeyEnv || "apiKeyEnv"} 中设置\n` +
        `  提示：可以写入当前目录的 .env 文件，格式为 ${agent.apiKeyEnv || "YOUR_KEY_ENV"}=sk-xxx`
    );
  }

  const baseUrl = String(agent.baseUrl || "").replace(/\/+$/, "");
  const url = `${baseUrl}/chat/completions`;
  const timeoutMs = options.timeoutMs ?? 180000;
  const retries = options.retries ?? 2;
  const retryBaseMs = options.retryBaseMs ?? 800;
  const fetchImpl = options.fetchImpl || fetch;

  const payload = JSON.stringify({
    model: agent.model,
    messages,
    temperature: options.temperature ?? 0.3,
    max_tokens: options.maxTokens ?? 4096,
    stream: false,
  });
  const headers = {
    "content-type": "application/json",
    ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
    ...(agent.extraHeaders || {}),
  };

  const single = async () => {
    let res;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        headers,
        body: payload,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      const detail = timeout
        ? `请求超时（${Math.round(timeoutMs / 1000)}s）`
        : `网络请求失败（${err?.cause?.code || err?.message || err}）`;
      throw new ProviderError(`模型「${agent.name}」${detail}`, { retryable: true, cause: err });
    }

    let text;
    try {
      text = await res.text();
    } catch (err) {
      throw new ProviderError(`模型「${agent.name}」读取响应失败：${err?.message || err}`, {
        retryable: true,
        cause: err,
      });
    }

    if (!res.ok) {
      const retryAfterHeader = res.headers?.get?.("retry-after");
      const retryAfterMs =
        retryAfterHeader && /^\d+$/.test(retryAfterHeader.trim())
          ? Number(retryAfterHeader.trim()) * 1000
          : undefined;
      throw new ProviderError(
        `模型「${agent.name}」请求失败（HTTP ${res.status}）：${summarizeErrorBody(text)}`,
        { status: res.status, retryable: RETRYABLE_STATUS.has(res.status), retryAfterMs }
      );
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new ProviderError(
        `模型「${agent.name}」返回了非 JSON 响应：${text.replace(/\s+/g, " ").slice(0, 120)}`,
        { retryable: false }
      );
    }

    const message = data?.choices?.[0]?.message;
    // 思考过程：DeepSeek / Qwen 等返回 reasoning_content，OpenRouter 等返回 reasoning
    let reasoningRaw = message?.reasoning_content ?? message?.reasoning ?? null;
    if (Array.isArray(reasoningRaw)) {
      reasoningRaw = reasoningRaw.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
    }
    let reasoning = typeof reasoningRaw === "string" && reasoningRaw.trim() ? reasoningRaw.trim() : null;
    let content = message?.content;
    if (Array.isArray(content)) {
      content = content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
    }
    if (!content || !String(content).trim()) {
      content = message?.reasoning_content || message?.reasoning || "";
      reasoning = null; // 思考内容已作为正文兜底，不再重复展示
    }
    content = String(content ?? "").trim();
    if (!content) {
      throw new ProviderError(`模型「${agent.name}」返回了空内容`, { retryable: false });
    }

    const u = data?.usage || {};
    const usage = {
      promptTokens: u.prompt_tokens ?? u.promptTokens ?? 0,
      completionTokens: u.completion_tokens ?? u.completionTokens ?? 0,
      totalTokens: u.total_tokens ?? u.totalTokens ?? 0,
    };
    return { content, usage, reasoning };
  };

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await single();
    } catch (err) {
      lastError = err;
      const retryable = err instanceof ProviderError ? err.retryable : true;
      if (!retryable || attempt === retries) break;
      const backoff = err.retryAfterMs ?? retryBaseMs * 2 ** attempt;
      await sleep(Math.min(Math.max(backoff, 0), 30000) + Math.floor(Math.random() * 100));
    }
  }
  throw lastError;
}
