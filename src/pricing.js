// 内置参考价：美元 / 百万 tokens（近似值，仅用于量级估算；请以官方账单为准，可用 options.pricing 覆盖）
export const DEFAULT_CURRENCY = "USD";

export const DEFAULT_PRICING = [
  { match: "deepseek-chat", input: 0.3, output: 1.2 },
  { match: "deepseek-reasoner", input: 0.55, output: 2.19 },
  { match: "qwen-turbo", input: 0.05, output: 0.1 },
  { match: "qwen-plus", input: 0.12, output: 0.3 },
  { match: "qwen-max", input: 0.4, output: 1.6 },
  { match: "qwen3-vl-plus", input: 0.15, output: 1.5 },
  { match: "gpt-4o-mini", input: 0.15, output: 0.6 },
  { match: "gpt-4.1-mini", input: 0.4, output: 1.6 },
  { match: "moonshot", input: 0.6, output: 2.5 },
  { match: "glm-4-plus", input: 0.7, output: 0.7 },
  { match: "glm-4-flash", input: 0, output: 0 },
];

const CURRENCY_SYMBOLS = { USD: "$", CNY: "¥", EUR: "€", GBP: "£", JPY: "¥" };

export function formatCost(value, currency = DEFAULT_CURRENCY) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const num = Number(value);
  const symbol = CURRENCY_SYMBOLS[String(currency).toUpperCase()] || `${currency} `;
  if (num === 0) return `${symbol}0`;
  if (num < 0.0001) return `${symbol}${num.toExponential(2)}`;
  if (num < 1) return `${symbol}${num.toFixed(4)}`;
  return `${symbol}${num.toFixed(2)}`;
}

export function normalizePricing(pricing) {
  const list = [];
  if (Array.isArray(pricing)) {
    for (const item of pricing) {
      if (!item || typeof item !== "object") continue;
      const match = String(item.match || item.model || "").trim().toLowerCase();
      if (!match) continue;
      list.push({ match, input: Number(item.input) || 0, output: Number(item.output) || 0 });
    }
  } else if (pricing && typeof pricing === "object") {
    for (const [match, value] of Object.entries(pricing)) {
      if (!value || typeof value !== "object") continue;
      const key = String(match).trim().toLowerCase();
      if (!key) continue;
      list.push({ match: key, input: Number(value.input) || 0, output: Number(value.output) || 0 });
    }
  }
  return list.sort((a, b) => b.match.length - a.match.length);
}

export function priceFor(model, pricing = DEFAULT_PRICING) {
  const key = String(model || "").toLowerCase();
  if (!key) return null;
  const custom = normalizePricing(pricing);
  const all = [...custom, ...DEFAULT_PRICING].sort((a, b) => b.match.length - a.match.length);
  for (const entry of all) {
    if (key.includes(entry.match)) return { input: entry.input, output: entry.output, match: entry.match };
  }
  return null;
}

function usageCost(usage, rates) {
  if (!rates || !usage) return null;
  const prompt = Number(usage.promptTokens) || 0;
  const completion = Number(usage.completionTokens) || 0;
  return (prompt / 1e6) * rates.input + (completion / 1e6) * rates.output;
}

export function computeCost({ meta, pricing = null, currency = DEFAULT_CURRENCY } = {}) {
  const cur = String(currency || DEFAULT_CURRENCY).toUpperCase();
  const calls = [];
  const unknownModels = new Set();
  let total = 0;
  let saved = 0;
  const byStage = {};
  const byModel = {};
  const stages = meta?.stages || {};

  const push = (stage, entry) => {
    if (!entry || !entry.name) return;
    const rates = priceFor(entry.model, pricing);
    const cost = usageCost(entry.usage, rates);
    const cached = Boolean(entry.cached || entry.reused);
    const call = {
      stage,
      name: entry.name,
      model: entry.model || "",
      promptTokens: entry.usage?.promptTokens || 0,
      completionTokens: entry.usage?.completionTokens || 0,
      cost,
      cached,
    };
    calls.push(call);
    if (cost === null) {
      if (entry.usage && (entry.usage.totalTokens || entry.usage.promptTokens || entry.usage.completionTokens)) {
        if (!cached) unknownModels.add(entry.model || entry.name);
      }
      return;
    }
    if (cached) {
      saved += cost;
    } else {
      total += cost;
      byStage[stage] = (byStage[stage] || 0) + cost;
      byModel[entry.model || entry.name] = (byModel[entry.model || entry.name] || 0) + cost;
    }
  };

  for (const entry of Array.isArray(stages.reviews) ? stages.reviews : []) push("reviews", entry);
  for (const entry of Array.isArray(stages.critiques) ? stages.critiques : []) push("critiques", entry);
  if (stages.final) push("final", stages.final);

  return {
    currency: cur,
    estimated: true,
    note: "按 token 用量与参考价估算，仅供参考，以实际账单为准",
    total: Number(total.toFixed(6)),
    saved: Number(saved.toFixed(6)),
    unknownModels: [...unknownModels],
    byStage,
    byModel,
    calls,
  };
}

export function estimateCost({ reviewers = [], chairman, calls, inputChars = 0, maxTokens = 4096, rounds = 2, pricing = null, currency = DEFAULT_CURRENCY } = {}) {
  const cur = String(currency || DEFAULT_CURRENCY).toUpperCase();
  const inputPerCall = Math.ceil(Math.min(Number(inputChars) || 0, 60000) / 1.6) + 900;
  const rows = [];
  const unknownModels = new Set();
  let total = 0;
  const addRow = (agent, count, label) => {
    if (!agent || count <= 0) return;
    const rates = priceFor(agent.model, pricing);
    if (!rates) {
      unknownModels.add(agent.model || agent.name);
      rows.push({ name: agent.name, model: agent.model || "", calls: count, cost: null, label });
      return;
    }
    const cost = count * ((inputPerCall / 1e6) * rates.input + (maxTokens / 1e6) * rates.output);
    total += cost;
    rows.push({ name: agent.name, model: agent.model || "", calls: count, cost, label });
  };
  for (const agent of reviewers) {
    addRow(agent, 1, "评审");
    if (rounds >= 2 && reviewers.length >= 2) addRow(agent, 1, "质疑");
  }
  if (chairman) addRow(chairman, 1, "主席");
  return {
    currency: cur,
    estimated: true,
    upperBound: true,
    note: "按文档长度与 maxTokens 估算的费用上限，仅供参考",
    perCallInputTokens: inputPerCall,
    total: Number(total.toFixed(6)),
    unknownModels: [...unknownModels],
    rows,
    calls: typeof calls === "number" ? calls : undefined,
  };
}
