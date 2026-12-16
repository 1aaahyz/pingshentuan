import fs from "node:fs";
import path from "node:path";
import { PRESETS } from "./config.js";
import { buildAgentPrompt, buildMcpServerEntry } from "./agent.js";

// 桌面端/向导里提供的常用接入模板（可多选；vLLM 等也支持手动添加）
export const SETUP_PROVIDERS = ["deepseek", "qwen", "kimi", "glm", "doubao", "hunyuan", "openrouter", "openai", "ollama"];

export const SETUP_PROFILES = {
  starter: { label: "推荐：DeepSeek + Qwen + Kimi", providers: ["deepseek", "qwen", "kimi"], chairman: "DeepSeek" },
  lean: { label: "精简：DeepSeek + Qwen（更省钱）", providers: ["deepseek", "qwen"], chairman: "DeepSeek" },
  local: { label: "本地模型：Ollama + vLLM（无需 API Key）", providers: ["ollama", "vllm"], chairman: "Ollama" },
  overseas: { label: "海外模型：OpenAI + OpenRouter", providers: ["openai", "openrouter"], chairman: "OpenAI" },
};

const DEFAULT_SETUP_OPTIONS = {
  rounds: 2,
  temperature: 0.3,
  maxTokens: 4096,
  timeoutMs: 180000,
  retries: 2,
  maxInputChars: 60000,
  lang: "zh",
  template: "general",
};

export function buildSetupConfig({ providers, models = {}, chairman = null, existingConfig = null } = {}) {
  if (!Array.isArray(providers) || providers.length === 0) throw new Error("至少选择一个模型提供商（providers）");
  const seen = new Set();
  const reviewers = [];
  for (const rawKey of providers) {
    const key = String(rawKey || "").trim().toLowerCase();
    if (!key) continue;
    const preset = PRESETS[key];
    if (!preset) throw new Error(`未知的模型预设：${rawKey}（可选：${Object.keys(PRESETS).join(", ")}）`);
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = { preset: key };
    const model = (models && (models[key] ?? models[preset.label])) || "";
    if (String(model).trim() && String(model).trim() !== preset.model) entry.model = String(model).trim();
    reviewers.push(entry);
  }
  if (!reviewers.length) throw new Error("至少选择一个模型提供商（providers）");

  const names = reviewers.map((r) => PRESETS[r.preset].label);
  const chairRaw = chairman && String(chairman).trim() ? String(chairman).trim() : names[0];
  const chairByLabel = names.find((n) => n.toLowerCase() === chairRaw.toLowerCase());
  const chairByPreset = reviewers.find((r) => r.preset === chairRaw.toLowerCase());
  if (!chairByLabel && !chairByPreset) {
    throw new Error(`主席「${chairRaw}」不在已选评审中（可选：${names.join("、")}）`);
  }
  const finalChair = chairByLabel || PRESETS[chairByPreset.preset].label;

  const existingOptions =
    existingConfig && typeof existingConfig === "object" && existingConfig.options && typeof existingConfig.options === "object"
      ? existingConfig.options
      : null;
  const config = {
    reviewers,
    chairman: finalChair,
    options: existingOptions ? { ...existingOptions } : { ...DEFAULT_SETUP_OPTIONS },
  };
  if (existingConfig && existingConfig.prompts && typeof existingConfig.prompts === "object") {
    config.prompts = existingConfig.prompts;
  }

  const reviewersInfo = reviewers.map((r) => {
    const preset = PRESETS[r.preset];
    return {
      preset: r.preset,
      name: preset.label,
      model: r.model || preset.model,
      apiKeyEnv: preset.apiKeyEnv,
      apiKeyOptional: Boolean(preset.apiKeyOptional),
    };
  });
  return { config, chairman: finalChair, reviewersInfo };
}

// keys 可以按 preset 名（deepseek / qwen…）或直接按环境变量名（DEEPSEEK_API_KEY）提供
export function resolveEnvUpdates(keys = {}) {
  const updates = {};
  if (keys && typeof keys === "object") {
    for (const [rawKey, rawValue] of Object.entries(keys)) {
      const value = rawValue === undefined || rawValue === null ? "" : String(rawValue).trim();
      if (!value) continue;
      const preset = PRESETS[String(rawKey).trim().toLowerCase()];
      if (preset) {
        updates[preset.apiKeyEnv] = value;
        continue;
      }
      const envName = String(rawKey).trim();
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(envName)) updates[envName] = value;
    }
  }
  return updates;
}

export function mergeEnvText(existingText, updates = {}) {
  const lines = String(existingText || "").split(/\r?\n/);
  const remaining = { ...updates };
  const out = lines.map((line) => {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m && Object.prototype.hasOwnProperty.call(remaining, m[1])) {
      const value = remaining[m[1]];
      delete remaining[m[1]];
      return `${m[1]}=${value}`;
    }
    return line;
  });
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  for (const [key, value] of Object.entries(remaining)) out.push(`${key}=${value}`);
  return out.join("\n") + "\n";
}

export function writeSetupFiles({ outDir = process.cwd(), providers, models = {}, keys = {}, chairman = null, envPath = null } = {}) {
  const dir = path.resolve(outDir);
  fs.mkdirSync(dir, { recursive: true });
  const configPath = path.join(dir, "council.config.json");
  let existingConfig = null;
  if (fs.existsSync(configPath)) {
    try {
      existingConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    } catch {
      existingConfig = null;
    }
  }
  const built = buildSetupConfig({ providers, models, chairman, existingConfig });
  fs.writeFileSync(configPath, JSON.stringify(built.config, null, 2) + "\n", "utf8");

  const envFile = envPath ? path.resolve(envPath) : path.join(dir, ".env");
  const envUpdates = resolveEnvUpdates(keys);
  let envText;
  if (fs.existsSync(envFile)) {
    envText = mergeEnvText(fs.readFileSync(envFile, "utf8"), envUpdates);
  } else {
    envText = "# 由 pingshentuan 生成/更新 — 请勿提交到 Git\n" + mergeEnvText("", envUpdates);
  }
  fs.writeFileSync(envFile, envText, "utf8");
  return { configPath, envPath: envFile, config: built.config, chairman: built.chairman, reviewersInfo: built.reviewersInfo, envUpdates };
}

export function generateAgentTemplates({ outDir = process.cwd(), configPath = null, envPath = null, providers = [] } = {}) {
  const base = path.resolve(outDir);
  const dir = path.join(base, "pingshentuan-integrations");
  fs.mkdirSync(dir, { recursive: true });
  const absConfig = path.resolve(configPath || path.join(base, "council.config.json"));
  const absEnv = path.resolve(envPath || path.join(base, ".env"));

  const entry = buildMcpServerEntry({ configPath: absConfig, envPath: absEnv });
  const mcp = { mcpServers: { pingshentuan: entry } };
  const mcpPath = path.join(dir, "mcp.json");
  fs.writeFileSync(mcpPath, JSON.stringify(mcp, null, 2) + "\n", "utf8");

  const prompt = buildAgentPrompt({ entry, configPath: absConfig, envPath: absEnv });
  const promptPath = path.join(dir, "agent-prompt.md");
  fs.writeFileSync(
    promptPath,
    ["# 给任意 Agent 的提示词", "", "把下面全部内容复制粘贴给任意 Agent 对话（或加入项目的 AGENTS.md / CLAUDE.md），它就能直接调用评审团：", "", "---", "", prompt].join("\n"),
    "utf8"
  );

  const envNames = [...new Set((providers || []).map((p) => PRESETS[String(p).toLowerCase()]?.apiKeyEnv).filter(Boolean))];
  if (!envNames.length) envNames.push("DEEPSEEK_API_KEY", "DASHSCOPE_API_KEY");
  const secretLines = envNames.map((name) => `          ${name}: ` + "$" + `{{ secrets.${name} }}`).join("\n");
  const yml = [
    "name: review-docs",
    "",
    "on:",
    "  pull_request:",
    "    paths:",
    '      - "docs/**/*.md"',
    "  workflow_dispatch:",
    "",
    "jobs:",
    "  review:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "      - uses: 1aaahyz/pingshentuan@main",
    "        with:",
    "          doc: docs/design.md          # 改成你要评审的文档",
    "          config: council.config.json  # 把本目录的 council.config.json 放到仓库根目录",
    "          template: general            # general|prd|paper|pitch|resume|report",
    "          rounds: 2",
    "          lang: zh",
    "        env:",
    secretLines,
    "",
  ].join("\n");
  const actionPath = path.join(dir, "review-docs.yml");
  fs.writeFileSync(actionPath, yml, "utf8");

  const readme = [
    "# 评审团 · Agent 接入模板",
    "",
    "由 `pingshentuan setup` 自动生成（路径已按本机实际情况填好）。",
    "",
    "## 1. 直接接入 Agent（推荐）",
    "",
    "- 终端运行 `pingshentuan agent install`：自动检测本机 Agent 客户端（Qoder CLI / Claude Code / Cursor / Codex CLI / OpenCode / Windsurf / Claude Desktop / Gemini CLI）并写入 MCP 配置，原文件自动备份为 `*.pingshentuan.bak`",
    "- 或写入当前项目：`pingshentuan agent install --target project`（生成项目级 `.mcp.json`，Qoder / Claude Code 等自动读取）",
    "- 不想配置 MCP：把 `agent-prompt.md` 的内容粘贴给任意 Agent（或加入 `AGENTS.md`），它就能通过命令行 / HTTP 调用评审团",
    "- 桌面端「模型与接入 → Agent 直接接入」同样支持一键写入与复制提示词",
    "",
    "## 2. MCP 客户端（手动合并）",
    "",
    "把 `mcp.json` 里的内容合并到 MCP 客户端配置中（保留你已有的 `mcpServers` 条目）：",
    "",
    "```json",
    JSON.stringify(mcp, null, 2),
    "```",
    "",
    "## 3. GitHub Actions（PR 中自动评审文档）",
    "",
    "1. 把本目录上一级的 `council.config.json` 提交到仓库根目录（不要提交 `.env`）",
    "2. 把 `review-docs.yml` 复制到仓库 `.github/workflows/review-docs.yml`，按需修改 `doc` / `template`",
    "3. 在仓库 Settings → Secrets and variables → Actions 中添加以下 API Key：",
    "",
    ...envNames.map((n) => `   - \`${n}\``),
    "",
    "## 4. 其他方式",
    "",
    "- 命令行：`pingshentuan review 文档.md`（全局安装后直接运行）",
    "- 本地 Web 控制台：`pingshentuan ui`，或桌面端直接双击打开",
    "- OpenAI 兼容接口：`pingshentuan serve` 后把 base_url 设为 `http://127.0.0.1:8787/v1`",
    "- 修改了路径或 Key 后，可重新运行 `pingshentuan setup` 自动刷新本目录模板",
    "",
  ].join("\n");
  const readmePath = path.join(dir, "README.md");
  fs.writeFileSync(readmePath, readme, "utf8");

  return { dir, files: [mcpPath, promptPath, actionPath, readmePath], mcpPath, promptPath, actionPath, readmePath, envNames, mcp };
}
