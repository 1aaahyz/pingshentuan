import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dataPaths } from "./paths.js";

export const MCP_SERVER_NAME = "pingshentuan";

const BIN_PATH = fileURLToPath(new URL("../bin/pingshentuan.js", import.meta.url));
const CODEX_BEGIN = "# >>> pingshentuan (managed by `pingshentuan agent install`) >>>";
const CODEX_END = "# <<< pingshentuan <<<";

// MCP 启动命令：普通 Node 下用当前 node 可执行文件；桌面端（Electron）让 Agent 用内置运行时
// （ELECTRON_RUN_AS_NODE=1）直接启动，这样用户机器上没装 Node 也能接入。
export function buildMcpServerEntry({ configPath, envPath, electron = Boolean(process.versions.electron), execPath = process.execPath } = {}) {
  const entry = {
    command: execPath || "node",
    args: [BIN_PATH, "mcp", "-c", path.resolve(configPath || "council.config.json"), "--env", path.resolve(envPath || ".env")],
  };
  if (electron) entry.env = { ELECTRON_RUN_AS_NODE: "1" };
  return entry;
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function appDataDir(ctx) {
  if (ctx.platform === "win32") return ctx.env.APPDATA || path.join(ctx.home, "AppData", "Roaming");
  if (ctx.platform === "darwin") return path.join(ctx.home, "Library", "Application Support");
  return ctx.env.XDG_CONFIG_HOME || path.join(ctx.home, ".config");
}

export function agentContext({ home, project, env = process.env, platform = process.platform } = {}) {
  return {
    home: path.resolve(home || env.PINGSHENTUAN_AGENT_HOME || os.homedir()),
    project: path.resolve(project || process.cwd()),
    env,
    platform,
  };
}

const TARGET_DEFS = [
  {
    id: "qoder-cn",
    label: "Qoder CN（IDE 用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".qoder-cn", "mcp.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".qoder-cn")) || isFile(path.join(ctx.home, ".qoder-cn", "mcp.json")),
  },
  {
    id: "workbuddy",
    label: "WorkBuddy（腾讯 · 用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".workbuddy", "mcp.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".workbuddy")),
  },
  {
    id: "codebuddy",
    label: "CodeBuddy（腾讯 · 用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".codebuddy", "mcp.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".codebuddy")),
  },
  {
    id: "qoder",
    label: "Qoder CLI（国际版 · 用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".qoder", "settings.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".qoder")) || isFile(path.join(ctx.home, ".qoder", "settings.json")),
  },
  {
    id: "claude-code",
    label: "Claude Code（用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".claude.json"),
    detect: (ctx) => isFile(path.join(ctx.home, ".claude.json")) || isDir(path.join(ctx.home, ".claude")),
  },
  {
    id: "cursor",
    label: "Cursor（用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".cursor", "mcp.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".cursor")),
  },
  {
    id: "codex",
    label: "Codex CLI（用户级）",
    scope: "user",
    format: "codexToml",
    path: (ctx) => path.join(ctx.home, ".codex", "config.toml"),
    detect: (ctx) => isDir(path.join(ctx.home, ".codex")),
  },
  {
    id: "opencode",
    label: "OpenCode（用户级）",
    scope: "user",
    format: "opencode",
    path: (ctx) => path.join(ctx.home, ".config", "opencode", "opencode.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".config", "opencode")),
  },
  {
    id: "windsurf",
    label: "Windsurf（用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".codeium", "windsurf", "mcp_config.json"),
    detect: (ctx) => isDir(path.join(ctx.home, ".codeium", "windsurf")),
  },
  {
    id: "claude-desktop",
    label: "Claude Desktop（用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(appDataDir(ctx), "Claude", "claude_desktop_config.json"),
    detect: (ctx) => isDir(path.join(appDataDir(ctx), "Claude")),
  },
  {
    id: "gemini",
    label: "Gemini CLI（用户级）",
    scope: "user",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.home, ".gemini", "settings.json"),
    detect: (ctx) => isFile(path.join(ctx.home, ".gemini", "settings.json")),
  },
  {
    id: "project",
    label: "项目级 .mcp.json（当前项目，Qoder / Claude Code 等自动读取）",
    scope: "project",
    format: "mcpServers",
    path: (ctx) => path.join(ctx.project, ".mcp.json"),
    detect: () => false,
  },
  {
    id: "vscode",
    label: "VS Code / Copilot（项目级 .vscode/mcp.json）",
    scope: "project",
    format: "vscode",
    path: (ctx) => path.join(ctx.project, ".vscode", "mcp.json"),
    detect: (ctx) => isDir(path.join(appDataDir(ctx), "Code")),
  },
];

export const AGENT_TARGET_IDS = TARGET_DEFS.map((t) => t.id);

function containerName(format) {
  if (format === "vscode") return "servers";
  if (format === "opencode") return "mcp";
  return "mcpServers";
}

function desiredJsonEntry(format, entry) {
  if (format === "opencode") {
    const out = { type: "local", command: [entry.command, ...entry.args], enabled: true };
    if (entry.env && Object.keys(entry.env).length) out.environment = { ...entry.env };
    return out;
  }
  const out = {};
  if (format === "vscode") out.type = "stdio";
  out.command = entry.command;
  out.args = entry.args.slice();
  if (entry.env && Object.keys(entry.env).length) out.env = { ...entry.env };
  return out;
}

function readJsonConfig(file) {
  if (!fs.existsSync(file)) return { root: {}, exists: false };
  const text = fs.readFileSync(file, "utf8");
  if (!text.trim()) return { root: {}, exists: true };
  let root;
  try {
    root = JSON.parse(text);
  } catch (err) {
    throw new Error(`无法解析现有配置 ${file}（${err.message}），已跳过；请修复该文件或换用 --target project`);
  }
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    throw new Error(`现有配置 ${file} 不是 JSON 对象，已跳过`);
  }
  return { root, exists: true };
}

function backupIfNeeded(file) {
  const backup = `${file}.pingshentuan.bak`;
  if (fs.existsSync(backup) || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  if (!text.trim()) return null;
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(file, backup);
  return backup;
}

function tomlString(value) {
  return JSON.stringify(String(value));
}

function tomlKey(key) {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

function renderCodexTomlBlock(entry) {
  const lines = [
    CODEX_BEGIN,
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `command = ${tomlString(entry.command)}`,
    `args = [${entry.args.map(tomlString).join(", ")}]`,
  ];
  const envParts = Object.entries(entry.env || {});
  if (envParts.length) {
    lines.push("", `[mcp_servers.${MCP_SERVER_NAME}.env]`);
    for (const [k, v] of envParts) lines.push(`${tomlKey(k)} = ${tomlString(v)}`);
  }
  lines.push(CODEX_END);
  return lines.join("\n");
}

function isAnyTomlHeader(line) {
  return /^\s*\[[^\]]+\]\s*(#.*)?$/.test(line);
}

function isPingshentuanHeader(line) {
  return /^\s*\[mcp_servers\.(?:"pingshentuan"|pingshentuan)(?:\.|\])\s*(#.*)?$/.test(line);
}

function hasCodexEntry(text) {
  return String(text || "")
    .split(/\r?\n/)
    .some((line) => isPingshentuanHeader(line));
}

function stripCodexToml(text) {
  const lines = String(text || "").split(/\r?\n/);
  const kept = [];
  let inManaged = false;
  let inPing = false;
  for (const line of lines) {
    if (inManaged) {
      if (line.trim() === CODEX_END) inManaged = false;
      continue;
    }
    if (line.trim() === CODEX_BEGIN) {
      inManaged = true;
      continue;
    }
    if (isAnyTomlHeader(line)) {
      inPing = isPingshentuanHeader(line);
      if (inPing) continue;
      kept.push(line);
      continue;
    }
    if (inPing) continue;
    kept.push(line);
  }
  while (kept.length && kept[kept.length - 1].trim() === "") kept.pop();
  return kept.join("\n");
}

function isTargetInstalled(def, file) {
  if (!fs.existsSync(file)) return false;
  if (def.format === "codexToml") return hasCodexEntry(fs.readFileSync(file, "utf8"));
  const { root } = readJsonConfig(file);
  const map = root[containerName(def.format)];
  return Boolean(map && typeof map === "object" && !Array.isArray(map) && Object.prototype.hasOwnProperty.call(map, MCP_SERVER_NAME));
}

export function listAgentTargets(ctx = agentContext()) {
  return TARGET_DEFS.map((def) => {
    const file = def.path(ctx);
    let installed = false;
    try {
      installed = isTargetInstalled(def, file);
    } catch {
      installed = false;
    }
    return { id: def.id, label: def.label, scope: def.scope, path: file, detected: Boolean(def.detect(ctx)), installed };
  });
}

export function resolveTargetIds(spec, ctx = agentContext(), { mode = "install" } = {}) {
  const raw = Array.isArray(spec) ? spec : String(spec ?? "").split(",");
  const ids = raw.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
  const installedIds = () =>
    TARGET_DEFS.filter((def) => {
      try {
        return isTargetInstalled(def, def.path(ctx));
      } catch {
        return false;
      }
    }).map((def) => def.id);

  if (!ids.length || (ids.length === 1 && ids[0] === "auto")) {
    if (mode === "uninstall") return installedIds();
    return TARGET_DEFS.filter((def) => def.scope === "user" && def.detect(ctx)).map((def) => def.id);
  }
  if (ids.length === 1 && ids[0] === "all") {
    if (mode === "uninstall") return installedIds();
    const picked = TARGET_DEFS.filter(
      (def) => (def.scope === "user" && def.detect(ctx)) || def.id === "project" || (def.scope === "project" && def.detect(ctx))
    );
    return picked.map((def) => def.id);
  }
  const known = new Set(AGENT_TARGET_IDS);
  const bad = ids.filter((id) => !known.has(id));
  if (bad.length) {
    throw new Error(`未知的接入目标：${bad.join("、")}（可选：auto、all、${AGENT_TARGET_IDS.join("、")}）`);
  }
  return [...new Set(ids)];
}

function installTarget(def, entry, ctx) {
  const file = def.path(ctx);
  if (def.format === "codexToml") {
    const exists = fs.existsSync(file);
    const existing = exists ? fs.readFileSync(file, "utf8") : "";
    const stripped = stripCodexToml(existing);
    const next = (stripped ? stripped + "\n\n" : "") + renderCodexTomlBlock(entry) + "\n";
    if (exists && existing.trim() === next.trim()) return { path: file, action: "unchanged" };
    const backup = exists ? backupIfNeeded(file) : null;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, next, "utf8");
    return { path: file, action: exists ? "updated" : "created", ...(backup ? { backup } : {}) };
  }
  const { root, exists } = readJsonConfig(file);
  const container = containerName(def.format);
  const current = root[container];
  if (current !== undefined && (!current || typeof current !== "object" || Array.isArray(current))) {
    throw new Error(`现有配置 ${file} 的 ${container} 字段不是对象，已跳过`);
  }
  const map = current || {};
  const desired = desiredJsonEntry(def.format, entry);
  if (exists && JSON.stringify(map[MCP_SERVER_NAME]) === JSON.stringify(desired)) {
    return { path: file, action: "unchanged" };
  }
  const nextRoot = { ...root, [container]: { ...map, [MCP_SERVER_NAME]: desired } };
  const backup = exists ? backupIfNeeded(file) : null;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(nextRoot, null, 2) + "\n", "utf8");
  return { path: file, action: exists ? "updated" : "created", ...(backup ? { backup } : {}) };
}

function uninstallTarget(def, ctx) {
  const file = def.path(ctx);
  if (!fs.existsSync(file)) return { path: file, action: "absent" };
  if (def.format === "codexToml") {
    const existing = fs.readFileSync(file, "utf8");
    if (!hasCodexEntry(existing)) return { path: file, action: "absent" };
    const stripped = stripCodexToml(existing);
    const backup = backupIfNeeded(file);
    fs.writeFileSync(file, stripped ? stripped + "\n" : "", "utf8");
    return { path: file, action: "removed", ...(backup ? { backup } : {}) };
  }
  const { root } = readJsonConfig(file);
  const container = containerName(def.format);
  const map = root[container];
  if (!map || typeof map !== "object" || Array.isArray(map) || !Object.prototype.hasOwnProperty.call(map, MCP_SERVER_NAME)) {
    return { path: file, action: "absent" };
  }
  const nextMap = { ...map };
  delete nextMap[MCP_SERVER_NAME];
  const nextRoot = { ...root, [container]: nextMap };
  const backup = backupIfNeeded(file);
  fs.writeFileSync(file, JSON.stringify(nextRoot, null, 2) + "\n", "utf8");
  return { path: file, action: "removed", ...(backup ? { backup } : {}) };
}

function runTargets(defs, ctx, fn) {
  return defs.map((def) => {
    try {
      return { id: def.id, label: def.label, scope: def.scope, ok: true, ...fn(def) };
    } catch (err) {
      return { id: def.id, label: def.label, scope: def.scope, ok: false, path: def.path(ctx), error: err.message || String(err) };
    }
  });
}

export function installAgents({ targets = "auto", entry, configPath, envPath, project, ctx = agentContext() } = {}) {
  const context = project ? { ...ctx, project: path.resolve(project) } : ctx;
  const serverEntry = entry || buildMcpServerEntry({ configPath, envPath });
  const ids = resolveTargetIds(targets, context, { mode: "install" });
  const defs = ids.map((id) => TARGET_DEFS.find((def) => def.id === id));
  return { entry: serverEntry, targets: ids, results: runTargets(defs, context, (def) => installTarget(def, serverEntry, context)) };
}

export function uninstallAgents({ targets = "auto", project, ctx = agentContext() } = {}) {
  const context = project ? { ...ctx, project: path.resolve(project) } : ctx;
  const ids = resolveTargetIds(targets, context, { mode: "uninstall" });
  const defs = ids.map((id) => TARGET_DEFS.find((def) => def.id === id));
  return { targets: ids, results: runTargets(defs, context, (def) => uninstallTarget(def, context)) };
}

function quoteArg(value) {
  const s = String(value);
  return /[\s"]/.test(s) ? '"' + s.replace(/"/g, '\\"') + '"' : s;
}

function buildInvocation(entry, subArgs, platform) {
  const mcpIdx = entry.args.indexOf("mcp");
  const bin = entry.args[0];
  const tail = mcpIdx >= 0 ? entry.args.slice(mcpIdx + 1) : [];
  const cmd = [entry.command, bin, ...subArgs, ...tail].map(quoteArg).join(" ");
  const envParts = Object.entries(entry.env || {});
  if (!envParts.length) return cmd;
  if (platform === "win32") return envParts.map(([k, v]) => `set "${k}=${v}" && `).join("") + cmd;
  return envParts.map(([k, v]) => `${k}=${v}`).join(" ") + " " + cmd;
}

export function buildAgentPrompt({ entry, configPath, envPath, serverUrl = "http://127.0.0.1:8787", reportsDir, lang = "zh", platform = process.platform } = {}) {
  const absConfig = path.resolve(configPath || "council.config.json");
  const absEnv = path.resolve(envPath || ".env");
  const mcpEntry = entry || buildMcpServerEntry({ configPath: absConfig, envPath: absEnv });
  const reports = reportsDir || dataPaths().reports;
  const reviewCmd = buildInvocation(mcpEntry, ["review", "方案.md"], platform);
  const compareCmd = buildInvocation(mcpEntry, ["compare", "旧版.md", "新版.md"], platform);
  const historyCmd = buildInvocation(mcpEntry, ["history", "--search", "方案"], platform);
  const baseUrl = String(serverUrl || "http://127.0.0.1:8787").replace(/\/+$/, "");
  const mcpUrl = `${baseUrl}/mcp`;
  const stdioArgs = JSON.stringify(mcpEntry.args);
  const stdioEnv = JSON.stringify(mcpEntry.env || {});

  if (lang === "en") {
    return `You can use the local "评审团 pingshentuan" council to review documents with multiple models: independent reviews → anonymized cross-critique → chairman merge, producing an actionable revision list plus HTML / Word reports. Do not fake a review yourself — hand the document to the council.

## When to use
When the user asks to review / critique / find problems in / improve a document (Markdown, plain text, .docx or an image).

## Option 1: MCP tools (preferred when the MCP server is connected)
MCP server name: pingshentuan
- review_document — review a document. Args: path (or text), name, images, docxImages, rounds (1|2), only, chair, template (general|prd|paper|pitch|resume|report), focus (logic/facts/compliance/metrics/structure/feasibility/competitive/writing), lang (zh|en), prompt (extra instructions), outDir
- compare_documents — A/B comparison of two documents. Args: pathA/pathB (or textA/textB), template, focus, lang, prompt, outDir
- list_models — list configured reviewers and the chairman
- list_reports / get_report (arg: run) — list past reports and read final-review.md
Results include runDir, finalPath, htmlPath, docxPath and finalReview (Markdown).

## Option 2: CLI (when MCP is not connected)
${reviewCmd}
${compareCmd}
${historyCmd}

## Option 3: Remote MCP / in-app connector (Doubao, QwenWork, WorkBuddy, ...)
While pingshentuan serve (or the desktop app) is running, an HTTP MCP endpoint is available: ${mcpUrl}
- Add a custom connector of type HTTP (Streamable HTTP) with URL ${mcpUrl}
- Or pick STDIO and fill: command ${mcpEntry.command} | args ${stdioArgs} | env ${stdioEnv}

## Option 4: OpenAI-compatible endpoint (local server / desktop app running)
base_url = ${baseUrl}/v1, model = pingshentuan/DeepSeek (or any name returned by /v1/models); put the document in the last user message to turn one chat call into a council review.

## Notes
- A review calls real models and usually takes 10 seconds to 3 minutes with a small cost: tell the user first, wait patiently, and never trigger the same review twice.
- Use absolute document paths; reports are written under ${path.join(reports, "<run>")} (final-review.md, report.html, final-review.docx).
- Report back the verdict, key action items and the report path instead of pasting the whole report.
`;
  }

  return `你可以调用本机的「评审团 pingshentuan」对文档做多模型评审：多个大模型独立评审 → 匿名交叉质疑 → 主席汇总，输出可执行的修改清单与 HTML / Word 报告。不要自己假装完成评审，把文档交给评审团。

## 何时使用
当用户要求评审、审阅、挑刺、找问题、给修改建议或打分一份文档（Markdown、纯文本、.docx 或图片）时使用。

## 方式一：MCP 工具（已接入 MCP 时优先）
MCP 服务名：pingshentuan
- review_document：评审文档。参数：path（文档路径，与 text 二选一）、text、name、images、docxImages、rounds（1|2）、only、chair、template（general|prd|paper|pitch|resume|report）、focus（logic/facts/compliance/metrics/structure/feasibility/competitive/writing）、lang（zh|en）、prompt（自定义附加要求）、outDir
- compare_documents：双稿对比评审。参数：pathA/pathB（或 textA/textB）、template、focus、lang、prompt、outDir
- list_models：查看已配置的评审模型与主席
- list_reports：列出历史报告；get_report（参数 run）：读取某份报告的 final-review.md 全文
返回结果包含 runDir、finalPath、htmlPath、docxPath 与 finalReview（Markdown）。

## 方式二：终端命令（未接入 MCP 时）
${reviewCmd}
${compareCmd}
${historyCmd}

## 方式三：远程 MCP / 应用内手动连接器（豆包、千问办公、WorkBuddy 等）
先启动 pingshentuan serve 或桌面端，本机 HTTP MCP 端点即可用：${mcpUrl}
- 在客户端的「自定义连接器 / 添加 MCP」里选 HTTP（Streamable HTTP），URL 填 ${mcpUrl}
- 或选 STDIO，填写：命令 ${mcpEntry.command}；参数 ${stdioArgs}；环境变量 ${stdioEnv}

## 方式四：OpenAI 兼容接口（本地服务 / 桌面端正在运行时）
base_url = ${baseUrl}/v1，model = pingshentuan/DeepSeek（或 /v1/models 返回的任一名称），把文档放进最后一条 user 消息，即可把一次对话变成一次评审团评审。

## 注意
- 评审会真实调用多个模型，通常需要 10 秒–3 分钟并产生少量费用：先告知用户，耐心等待，不要重复发起同一评审。
- 文档路径请用绝对路径；报告默认写入 ${path.join(reports, "<run>")}（final-review.md、report.html、final-review.docx）。
- 向用户汇报时给出结论、关键行动项与报告路径，不要粘贴整篇冗长报告。
`;
}
