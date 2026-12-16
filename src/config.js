import fs from "node:fs";
import path from "node:path";
import { DOC_TEMPLATES, normalizeFocus } from "./templates.js";

export const CONFIG_FILENAME = "council.config.json";

export const PRESETS = {
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    apiKeyEnv: "DEEPSEEK_API_KEY",
  },
  qwen: {
    label: "Qwen",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
    apiKeyEnv: "DASHSCOPE_API_KEY",
  },
  kimi: {
    label: "Kimi",
    baseUrl: "https://api.moonshot.cn/v1",
    model: "moonshot-v1-auto",
    apiKeyEnv: "MOONSHOT_API_KEY",
  },
  glm: {
    label: "GLM",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-plus",
    apiKeyEnv: "ZHIPU_API_KEY",
  },
  doubao: {
    label: "豆包",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    model: "doubao-seed-1-6",
    apiKeyEnv: "ARK_API_KEY",
  },
  hunyuan: {
    label: "腾讯混元",
    baseUrl: "https://api.hunyuan.cloud.tencent.com/v1",
    model: "hunyuan-turbos-latest",
    apiKeyEnv: "HUNYUAN_API_KEY",
  },
  minimax: {
    label: "MiniMax",
    baseUrl: "https://api.minimax.chat/v1",
    model: "MiniMax-Text-01",
    apiKeyEnv: "MINIMAX_API_KEY",
  },
  siliconflow: {
    label: "硅基流动",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "deepseek-ai/DeepSeek-V3",
    apiKeyEnv: "SILICONFLOW_API_KEY",
  },
  modelscope: {
    label: "ModelScope",
    baseUrl: "https://api-inference.modelscope.cn/v1",
    model: "Qwen/Qwen3-235B-A22B",
    apiKeyEnv: "MODELSCOPE_API_KEY",
  },
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    apiKeyEnv: "OPENAI_API_KEY",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
    apiKeyEnv: "OPENROUTER_API_KEY",
  },
  ollama: {
    label: "Ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "qwen3:8b",
    apiKeyEnv: "OLLAMA_API_KEY",
    apiKeyOptional: true,
  },
  vllm: {
    label: "vLLM",
    baseUrl: "http://127.0.0.1:8000/v1",
    model: "your-model",
    apiKeyEnv: "VLLM_API_KEY",
    apiKeyOptional: true,
  },
};

export const DEFAULT_OPTIONS = {
  rounds: 2,
  temperature: 0.3,
  maxTokens: 4096,
  timeoutMs: 180000,
  retries: 2,
  retryBaseMs: 800,
  concurrency: 4,
  maxInputChars: 60000,
  chunkLongDocs: true,
  lang: "zh",
  template: "general",
  focus: [],
  cache: true,
  cacheDir: null,
  html: true,
  docx: true,
  maxImages: 6,
  maxImageBytes: 4 * 1024 * 1024,
  lint: true,
  pricing: null,
  currency: "USD",
  budget: null,
  customPrompt: "",
};

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigError";
  }
}

export function normalizeOptions(input) {
  const options = { ...DEFAULT_OPTIONS, ...(input && typeof input === "object" ? input : {}) };
  options.rounds = Number(options.rounds);
  if (![1, 2].includes(options.rounds)) throw new ConfigError("options.rounds 只能是 1 或 2");
  options.lang = String(options.lang || "zh").toLowerCase();
  if (!["zh", "en"].includes(options.lang)) throw new ConfigError("options.lang 只能是 zh 或 en");
  options.template = String(options.template || "general").toLowerCase();
  if (!DOC_TEMPLATES[options.template]) {
    throw new ConfigError(`未知的评审模板：${options.template}（可选：${Object.keys(DOC_TEMPLATES).join(", ")}）`);
  }
  try {
    options.focus = normalizeFocus(options.focus);
  } catch (err) {
    throw new ConfigError(err.message);
  }
  options.currency = String(options.currency || "USD").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(options.currency)) throw new ConfigError("options.currency 需为 3 位货币代码（如 USD、CNY）");
  if (options.budget !== null && options.budget !== undefined && options.budget !== "") {
    const budget = Number(options.budget);
    if (!Number.isFinite(budget) || budget < 0) throw new ConfigError("options.budget 必须是非负数字");
    options.budget = budget;
  } else {
    options.budget = null;
  }
  if (options.pricing !== null && typeof options.pricing !== "object") {
    throw new ConfigError("options.pricing 需为数组或对象");
  }
  if (options.cacheDir !== null && options.cacheDir !== undefined && typeof options.cacheDir !== "string") {
    throw new ConfigError("options.cacheDir 需为字符串或 null（null 表示使用默认数据目录下的 cache/）");
  }
  if (options.cacheDir === "") options.cacheDir = null;
  if (options.customPrompt === null || options.customPrompt === undefined) options.customPrompt = "";
  if (typeof options.customPrompt !== "string") {
    throw new ConfigError("options.customPrompt 需为字符串");
  }
  options.customPrompt = options.customPrompt.trim();
  if (options.customPrompt.length > 8000) throw new ConfigError("options.customPrompt 过长（上限 8000 字）");
  return options;
}

function expandAgent(raw, kind) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ConfigError(`${kind} 配置必须是对象`);
  }
  let preset = null;
  if (raw.preset) {
    preset = PRESETS[String(raw.preset).toLowerCase()];
    if (!preset) {
      throw new ConfigError(`${kind} 使用了未知预设 "${raw.preset}"，可用预设：${Object.keys(PRESETS).join(", ")}`);
    }
  }
  const agent = {
    name: raw.name || preset?.label || (raw.preset ? String(raw.preset) : undefined),
    preset: raw.preset ? String(raw.preset).toLowerCase() : undefined,
    baseUrl: raw.baseUrl || preset?.baseUrl,
    model: raw.model || preset?.model,
    apiKeyEnv: raw.apiKeyEnv || preset?.apiKeyEnv || "",
    apiKey: raw.apiKey,
    apiKeyOptional: raw.apiKeyOptional ?? preset?.apiKeyOptional ?? false,
    vision: raw.vision === false ? false : raw.vision === true ? true : undefined,
    mock: raw.mock === true,
    extraHeaders: raw.extraHeaders && typeof raw.extraHeaders === "object" ? raw.extraHeaders : undefined,
  };
  if (!agent.name) throw new ConfigError(`${kind} 缺少 name`);
  if (!agent.mock) {
    if (!agent.baseUrl) throw new ConfigError(`模型「${agent.name}」缺少 baseUrl`);
    if (!agent.model) throw new ConfigError(`模型「${agent.name}」缺少 model`);
  }
  return agent;
}

export function resolveConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ConfigError("配置文件内容必须是一个 JSON 对象");
  }
  if (!Array.isArray(raw.reviewers) || raw.reviewers.length === 0) {
    throw new ConfigError("配置中至少需要一个 reviewers");
  }

  const reviewers = raw.reviewers.map((item, i) => expandAgent(item, `reviewers[${i}]`));
  const seen = new Set();
  for (const reviewer of reviewers) {
    const key = reviewer.name.toLowerCase();
    if (seen.has(key)) throw new ConfigError(`评审名称重复：${reviewer.name}`);
    seen.add(key);
  }

  let chairman;
  if (raw.chairman === undefined || raw.chairman === null) {
    chairman = reviewers[0];
  } else if (typeof raw.chairman === "string") {
    const found = reviewers.find((r) => r.name.toLowerCase() === raw.chairman.toLowerCase());
    if (!found) {
      throw new ConfigError(`chairman "${raw.chairman}" 不在 reviewers 中，可选：${reviewers.map((r) => r.name).join("、")}`);
    }
    chairman = found;
  } else if (typeof raw.chairman === "object") {
    chairman = expandAgent({ name: "主席", ...raw.chairman }, "chairman");
  } else {
    throw new ConfigError("chairman 必须是评审名称或模型配置对象");
  }

  const options = normalizeOptions(raw.options);

  const promptOverrides = {};
  if (raw.prompts && typeof raw.prompts === "object") {
    for (const stage of ["review", "critique", "chairman", "followup", "chairmanFollowup"]) {
      if (typeof raw.prompts[stage] === "string" && raw.prompts[stage].trim()) {
        promptOverrides[stage] = raw.prompts[stage];
      }
    }
  }

  return { reviewers, chairman, options, promptOverrides };
}

export function loadConfig(configPath) {
  let text;
  try {
    text = fs.readFileSync(configPath, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") {
      throw new ConfigError(`找不到配置文件：${configPath}\n请先运行 pingshentuan init 生成配置，或加 --demo 免配置体验`);
    }
    throw err;
  }
  let raw;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new ConfigError(`配置文件不是合法的 JSON：${configPath}\n${err.message}`);
  }
  const resolved = resolveConfig(raw);
  resolved.configPath = configPath;
  resolved.configDir = path.dirname(path.resolve(configPath));
  return resolved;
}

export function loadPromptOverrides(config) {
  const out = {};
  if (!config.promptOverrides || !config.configDir) return out;
  for (const [stage, ref] of Object.entries(config.promptOverrides)) {
    try {
      out[stage] = fs.readFileSync(path.resolve(config.configDir, ref), "utf8");
    } catch (err) {
      throw new ConfigError(`提示词模板文件无法读取：${ref}（${err.code || err.message}）`);
    }
  }
  return out;
}

export function demoConfig(options = {}) {
  const normalized = normalizeOptions(options);
  const en = normalized.lang === "en";
  const reviewers = ["A", "B", "C"].map((suffix, i) => ({
    name: `${en ? "Mock Reviewer" : "模拟评审"} ${suffix}`,
    preset: "demo",
    mock: true,
    baseUrl: "mock://local",
    model: `mock-reviewer-${i + 1}`,
    apiKeyEnv: "",
  }));
  return {
    demo: true,
    reviewers,
    chairman: {
      name: en ? "Mock Chair" : "模拟主席",
      preset: "demo",
      mock: true,
      baseUrl: "mock://local",
      model: "mock-chairman",
      apiKeyEnv: "",
    },
    options: normalized,
    promptOverrides: {},
    configPath: "(demo)",
  };
}
