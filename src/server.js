import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CONFIG_FILENAME, ConfigError, PRESETS, demoConfig, loadConfig } from "./config.js";
import { CouncilError, runCouncil, selectAgents } from "./council.js";
import { resolveApiKey } from "./providers.js";
import { loadDotEnv } from "./env.js";
import { DOC_TEMPLATES, normalizeFocus } from "./templates.js";
import { InputError, loadReviewInput } from "./input.js";
import { exportReport } from "./exporter.js";
import { renderDashboardHtml } from "./dashboard.js";
import { renderDesktopAppHtml } from "./desktop-ui.js";
import { dataPaths, ensureDataHome } from "./paths.js";
import { SETUP_PROFILES, SETUP_PROVIDERS, generateAgentTemplates, writeSetupFiles } from "./setup.js";
import { agentContext, buildAgentPrompt, buildMcpServerEntry, installAgents, listAgentTargets, uninstallAgents } from "./agent.js";
import { createMcpHandler } from "./mcp.js";
import { listReportRuns, resolveReportRun } from "./reports.js";
import { loadPreviousReport } from "./followup.js";
import { TaskManager } from "./tasks.js";
import { stripGeneratedHeader } from "./parse.js";
import { VERSION } from "./utils.js";

const MAX_BODY_BYTES = 1024 * 1024;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function sendText(res, status, body, contentType) {
  res.writeHead(status, {
    "content-type": contentType,
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let aborted = false;
    req.on("data", (chunk) => {
      if (aborted) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        aborted = true;
        reject(new ApiError(413, "请求体过大（上限 1MB）"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new ApiError(400, "请求体不是合法的 JSON"));
      }
    });
    req.on("error", (err) => {
      if (!aborted) reject(err);
    });
  });
}

function errorMessage(err) {
  return err?.message || String(err);
}

async function prepareReview(body, { cwd, getConfig }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "请求体必须是 JSON 对象");

  const optionsOverride = {};
  const overrides = {
    only: Array.isArray(body.only) ? body.only.map(String) : [],
    chair: typeof body.chair === "string" && body.chair.trim() ? body.chair.trim() : null,
    options: optionsOverride,
  };
  if (body.rounds !== undefined) {
    const rounds = Number(body.rounds);
    if (![1, 2].includes(rounds)) throw new ApiError(400, "rounds 只能是 1 或 2");
    optionsOverride.rounds = rounds;
  }
  if (body.template !== undefined) {
    const templateKey = String(body.template).trim().toLowerCase();
    if (!DOC_TEMPLATES[templateKey]) {
      throw new ApiError(400, `未知的评审模板：${body.template}（可选：${Object.keys(DOC_TEMPLATES).join(", ")}）`);
    }
    optionsOverride.template = templateKey;
  }
  if (body.focus !== undefined) {
    try {
      optionsOverride.focus = normalizeFocus(body.focus);
    } catch (err) {
      throw new ApiError(400, errorMessage(err));
    }
  }
  if (body.lang !== undefined) {
    const lang = String(body.lang).trim().toLowerCase();
    if (!["zh", "en"].includes(lang)) throw new ApiError(400, "lang 只能是 zh 或 en");
    optionsOverride.lang = lang;
  }
  if (body.prompt !== undefined) {
    if (typeof body.prompt !== "string") throw new ApiError(400, "prompt 必须是字符串");
    const trimmedPrompt = body.prompt.trim();
    if (trimmedPrompt.length > 8000) throw new ApiError(400, "prompt 过长（上限 8000 字）");
    if (trimmedPrompt) optionsOverride.customPrompt = trimmedPrompt;
  }

  const config = getConfig();
  let input;
  try {
    input = await loadReviewInput({
      docPath: typeof body.path === "string" && body.path.trim() ? body.path : undefined,
      text: typeof body.text === "string" ? body.text : undefined,
      name: typeof body.name === "string" ? body.name : undefined,
      images: Array.isArray(body.images) ? body.images.map(String) : [],
      docxImages: Boolean(body.docxImages),
      cwd,
      maxImages: config.options.maxImages,
      maxImageBytes: config.options.maxImageBytes,
    });
  } catch (err) {
    if (err instanceof InputError) throw new ApiError(400, err.message);
    throw err;
  }
  if (!input.docText.trim() && !input.images.length) throw new ApiError(400, "文档内容为空");

  let selected;
  try {
    selected = selectAgents(config, overrides);
  } catch (err) {
    if (err instanceof CouncilError) throw new ApiError(400, err.message);
    throw err;
  }

  const outRoot = typeof body.outDir === "string" && body.outDir.trim() ? path.resolve(cwd, body.outDir) : ensureDataHome().reports;

  // 复审：支持报告目录名（位于 outRoot / 数据目录 reports 下）、相对 cwd 的路径或绝对路径
  let followUpTarget = null;
  if (body.followUp !== undefined && body.followUp !== null) {
    if (typeof body.followUp !== "string") throw new ApiError(400, "followUp 必须是字符串（上一轮报告目录名或路径）");
    const raw = body.followUp.trim();
    if (raw) {
      const candidates = path.isAbsolute(raw) ? [raw] : [path.resolve(cwd, raw), path.resolve(outRoot, raw), path.resolve(dataPaths().reports, raw)];
      followUpTarget = candidates.find((p) => fs.existsSync(p)) || candidates[0];
      try {
        loadPreviousReport(followUpTarget);
      } catch (err) {
        throw new ApiError(400, `复审失败：${errorMessage(err)}`);
      }
    }
  }

  const reviewers = selected.reviewers.map((r) => ({ name: r.name, model: r.model }));
  const chairman = { name: selected.chairman.name, model: selected.chairman.model };
  return {
    config,
    docText: input.docText,
    docName: input.docName,
    images: input.images,
    overrides,
    outRoot,
    followUpTarget,
    kind: input.kind || "text",
    agents: { reviewers, chairman },
    options: {
      rounds: optionsOverride.rounds ?? config.options.rounds ?? 2,
      template: optionsOverride.template ?? config.options.template ?? "general",
      lang: optionsOverride.lang ?? config.options.lang ?? "zh",
      focus: optionsOverride.focus ?? config.options.focus ?? [],
      chair: chairman.name,
      only: reviewers.map((r) => r.name),
      followUp: Boolean(followUpTarget),
      customPrompt: optionsOverride.customPrompt || "",
    },
  };
}

function buildReviewPayload(result) {
  const finalReview = stripGeneratedHeader(fs.readFileSync(result.finalPath, "utf8"));
  const meta = result.meta;
  return {
    ok: true,
    run: path.basename(result.runDir),
    runDir: result.runDir,
    finalPath: result.finalPath,
    htmlPath: result.htmlPath,
    docxPath: result.docxPath,
    title: result.title,
    finalReview,
    stats: result.stats,
    meta: {
      tool: meta.tool,
      version: meta.version,
      demo: meta.demo,
      startedAt: meta.startedAt,
      finishedAt: meta.finishedAt,
      document: meta.document,
      options: meta.options,
      chairman: meta.chairman,
      followUp: meta.followUp,
      cache: meta.cache,
      lint: meta.lint,
      cost: meta.cost,
      stages: meta.stages,
    },
  };
}

async function executeReview(prepared, { cwd, onEvent } = {}) {
  const result = await runCouncil({
    docText: prepared.docText,
    docName: prepared.docName,
    images: prepared.images,
    config: prepared.config,
    overrides: prepared.overrides,
    outRoot: prepared.outRoot,
    env: process.env,
    cwd,
    followUpTarget: prepared.followUpTarget,
    onEvent,
  });
  return buildReviewPayload(result);
}

async function handleReview(body, { cwd, getConfig, onEvent } = {}) {
  const prepared = await prepareReview(body, { cwd, getConfig });
  return executeReview(prepared, { cwd, onEvent });
}

// 报告「过程详情」：逐阶段 / 逐 AI 的评审正文与思考过程（供历史报告「过程」与任务完成后的详情使用）
function readStageDetail(dir, entry) {
  if (!entry || typeof entry !== "object") return null;
  let content = null;
  if (entry.file) {
    try {
      const text = fs.readFileSync(path.join(dir, ...String(entry.file).split("/")), "utf8");
      content = entry.file === "final-review.md" ? stripGeneratedHeader(text) : text.trim();
    } catch {
      content = null;
    }
  }
  return {
    name: entry.name || "",
    model: entry.model || "",
    status: entry.status || (content ? "ok" : "failed"),
    durationMs: entry.durationMs ?? 0,
    error: entry.error || null,
    cached: Boolean(entry.cached),
    reused: Boolean(entry.reused),
    reasoning: entry.reasoning || null,
    content,
  };
}

function reportDetailsResponse(dir, run, meta) {
  const stages = meta && meta.stages ? meta.stages : {};
  const list = (value) =>
    (Array.isArray(value) ? value : value ? [value] : []).map((entry) => readStageDetail(dir, entry)).filter(Boolean);
  let finalReview = "";
  try {
    finalReview = stripGeneratedHeader(fs.readFileSync(path.join(dir, "final-review.md"), "utf8"));
  } catch {
    finalReview = "";
  }
  return {
    ok: true,
    run,
    title: meta?.document?.title || meta?.document?.name || run,
    finalReview,
    stages: { reviews: list(stages.reviews), critiques: list(stages.critiques), final: list(stages.final) },
    stats: meta?.stats || null,
    meta: {
      chairman: meta?.chairman || "",
      demo: Boolean(meta?.demo),
      followUp: Boolean(meta?.followUp),
      followUpInfo: meta?.followUp || null,
      options: meta?.options || null,
      startedAt: meta?.startedAt || "",
      finishedAt: meta?.finishedAt || "",
    },
  };
}

async function handleChatCompletion(body, { cwd, getConfig }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "请求体必须是 JSON 对象");
  if (body.stream === true) throw new ApiError(400, "不支持 stream=true，请使用非流式请求");
  if (!Array.isArray(body.messages) || body.messages.length === 0) throw new ApiError(400, "messages 不能为空");
  const userMessages = body.messages.filter((m) => m && m.role === "user");
  const last = userMessages[userMessages.length - 1];
  let content = last?.content;
  if (Array.isArray(content)) {
    content = content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
  }
  if (typeof content !== "string" || !content.trim()) throw new ApiError(400, "最后一条 user 消息内容为空");

  const config = getConfig();
  const result = await runCouncil({
    docText: content.replace(/^\uFEFF/, ""),
    docName: "chat-completion.md",
    config,
    overrides: {},
    outRoot: ensureDataHome().reports,
    env: process.env,
    cwd,
  });
  const finalReview = stripGeneratedHeader(fs.readFileSync(result.finalPath, "utf8"));

  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  const addUsage = (u) => {
    if (!u) return;
    usage.prompt_tokens += u.promptTokens || 0;
    usage.completion_tokens += u.completionTokens || 0;
    usage.total_tokens += u.totalTokens || 0;
  };
  for (const entry of result.meta.stages.reviews) addUsage(entry.usage);
  for (const entry of result.meta.stages.critiques) addUsage(entry.usage);
  if (result.meta.stages.final) addUsage(result.meta.stages.final.usage);

  return {
    id: `chatcmpl-pst-${crypto.randomBytes(8).toString("hex")}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: typeof body.model === "string" && body.model.trim() ? body.model : `pingshentuan/${result.meta.chairman}`,
    choices: [{ index: 0, message: { role: "assistant", content: finalReview }, finish_reason: "stop" }],
    usage,
  };
}

export function createApiServer({ cwd = process.cwd(), configPath = CONFIG_FILENAME, envPath = ".env", demo = false, token = "" } = {}) {
  let envLoaded = false;
  let mcpHttpHandler = null;
  let taskManager = null;
  const getTasks = () => {
    if (!taskManager) taskManager = new TaskManager();
    return taskManager;
  };
  const getConfig = () => {
    if (demo) return demoConfig();
    if (!envLoaded) {
      loadDotEnv(path.resolve(cwd, envPath));
      envLoaded = true;
    }
    return loadConfig(path.resolve(cwd, configPath));
  };

  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader("x-content-type-options", "nosniff");
      res.setHeader("referrer-policy", "no-referrer");
      const url = new URL(req.url || "/", "http://localhost");
      const pathname = url.pathname.replace(/\/+$/, "") || "/";
      const method = (req.method || "GET").toUpperCase();
      const isDesktopUi = method === "GET" && (pathname === "/app" || pathname === "/desktop");
      const isDashboard = method === "GET" && (isDesktopUi || pathname === "/" || pathname === "/ui" || pathname === "/dashboard");
      if (token && !isDashboard) {
        const auth = String(req.headers.authorization || "");
        if (!auth.startsWith("Bearer ") || !safeEqual(auth.slice(7), token)) {
          sendJson(res, 401, { ok: false, error: "未授权：请提供 Authorization: Bearer <token>" });
          return;
        }
      }
      if (isDashboard) {
        sendText(
          res,
          200,
          isDesktopUi ? renderDesktopAppHtml({ version: VERSION }) : renderDashboardHtml({ version: VERSION }),
          "text/html; charset=utf-8"
        );
        return;
      }
      const outRootFromQuery = () => {
        const custom = url.searchParams.get("outDir");
        return custom && custom.trim() ? path.resolve(cwd, custom) : dataPaths().reports;
      };

      if (method === "GET" && pathname === "/health") {
        sendJson(res, 200, { ok: true, service: "pingshentuan", version: VERSION, demo });
        return;
      }

      if (method === "GET" && pathname === "/api/models") {
        const config = getConfig();
        sendJson(res, 200, {
          ok: true,
          chairman: config.chairman.name,
          reviewers: config.reviewers.map((r) => ({
            name: r.name,
            model: r.model,
            baseUrl: r.baseUrl || null,
            preset: r.preset || null,
            keyStatus: r.mock ? "mock" : resolveApiKey(r, process.env) ? "set" : r.apiKeyOptional ? "not-required" : "missing",
          })),
          options: { rounds: config.options.rounds, lang: config.options.lang, template: config.options.template, focus: config.options.focus },
        });
        return;
      }

      // MCP Streamable HTTP（无状态）：供豆包 / 千问办公 / WorkBuddy 等「HTTP 连接器」直接接入
      if (pathname === "/mcp") {
        if (method !== "POST") {
          res.setHeader("allow", "POST");
          sendJson(res, 405, { ok: false, error: "MCP HTTP 端点仅支持 POST（Streamable HTTP，无状态模式）" });
          return;
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) throw new ApiError(413, "请求体过大（上限 1MB）");
          chunks.push(chunk);
        }
        const rawBody = Buffer.concat(chunks).toString("utf8").trim();
        let message;
        try {
          if (!rawBody) throw new Error("empty body");
          message = JSON.parse(rawBody);
        } catch {
          sendJson(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
          return;
        }
        if (!mcpHttpHandler) {
          mcpHttpHandler = createMcpHandler({
            cwd,
            configPath,
            envPath,
            demo,
            log: (line) => console.error(`[pingshentuan http-mcp] ${line}`),
          });
        }
        const items = Array.isArray(message) ? message : [message];
        const replies = [];
        for (const item of items) {
          const reply = await mcpHttpHandler.handle(item);
          if (reply) replies.push(reply);
        }
        if (!replies.length) {
          res.writeHead(202, { "content-type": "application/json" });
          res.end();
          return;
        }
        sendJson(res, 200, Array.isArray(message) ? replies : replies[0]);
        return;
      }

      if (method === "GET" && pathname === "/api/setup") {
        sendJson(res, 200, {
          ok: true,
          demo,
          profiles: Object.fromEntries(Object.entries(SETUP_PROFILES).map(([k, v]) => [k, { label: v.label, providers: v.providers, chairman: v.chairman }])),
          providers: SETUP_PROVIDERS.map((k) => {
            const p = PRESETS[k];
            return { preset: k, name: p.label, defaultModel: p.model, apiKeyEnv: p.apiKeyEnv, apiKeyOptional: Boolean(p.apiKeyOptional) };
          }),
        });
        return;
      }

      if (method === "POST" && pathname === "/api/setup") {
        if (demo) {
          sendJson(res, 409, { ok: false, error: "当前为演示模式：请取消「演示模式」重启应用（或不用 --demo 启动）后再保存配置" });
          return;
        }
        const body = await readJsonBody(req);
        if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "请求体必须是 JSON 对象");
        if (!Array.isArray(body.providers) || body.providers.length === 0) throw new ApiError(400, "请至少选择一个模型提供商");
        const providers = body.providers.map((p) => String(p).trim().toLowerCase()).filter(Boolean);
        const models = body.models && typeof body.models === "object" && !Array.isArray(body.models) ? body.models : {};
        const keys = body.keys && typeof body.keys === "object" && !Array.isArray(body.keys) ? body.keys : {};
        const chairman = typeof body.chairman === "string" && body.chairman.trim() ? body.chairman.trim() : null;
        let written;
        try {
          written = writeSetupFiles({ outDir: cwd, providers, models, keys, chairman, envPath: path.resolve(cwd, envPath) });
        } catch (err) {
          throw new ApiError(400, errorMessage(err));
        }
        Object.assign(process.env, written.envUpdates);
        let agent = null;
        if (body.agent !== false) {
          agent = generateAgentTemplates({
            outDir: cwd,
            configPath: written.configPath,
            envPath: written.envPath,
            providers: written.config.reviewers.map((r) => r.preset),
          });
        }
        sendJson(res, 200, {
          ok: true,
          configPath: written.configPath,
          envPath: written.envPath,
          chairman: written.chairman,
          reviewers: written.reviewersInfo.map((r) => ({ ...r, keyReady: r.apiKeyOptional || Boolean(process.env[r.apiKeyEnv]) })),
          files: agent ? agent.files : [],
          message: "配置已保存并生效，模型列表已更新",
        });
        return;
      }

      const agentBody = async () => {
        const body = await readJsonBody(req);
        if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "请求体必须是 JSON 对象");
        const project = typeof body.project === "string" && body.project.trim() ? path.resolve(cwd, body.project) : cwd;
        return { body, project };
      };
      const agentEntry = () => buildMcpServerEntry({ configPath: path.resolve(cwd, configPath), envPath: path.resolve(cwd, envPath) });

      if (method === "GET" && pathname === "/api/agent/clients") {
        const ctx = agentContext({ project: cwd });
        const entry = agentEntry();
        const host = req.headers.host || "127.0.0.1";
        sendJson(res, 200, {
          ok: true,
          targets: listAgentTargets(ctx),
          entry,
          mcpHttpUrl: `http://${host}/mcp`,
          prompt: buildAgentPrompt({
            entry,
            configPath: path.resolve(cwd, configPath),
            envPath: path.resolve(cwd, envPath),
            serverUrl: `http://${host}`,
          }),
        });
        return;
      }

      if (method === "POST" && pathname === "/api/agent/install") {
        const { body, project } = await agentBody();
        let result;
        try {
          result = installAgents({ targets: body.targets ?? "auto", ctx: agentContext({ project }), configPath: path.resolve(cwd, configPath), envPath: path.resolve(cwd, envPath) });
        } catch (err) {
          throw new ApiError(400, errorMessage(err));
        }
        sendJson(res, 200, { ok: true, entry: result.entry, targets: result.targets, results: result.results });
        return;
      }

      if (method === "POST" && pathname === "/api/agent/uninstall") {
        const { body, project } = await agentBody();
        let result;
        try {
          result = uninstallAgents({ targets: body.targets ?? "auto", ctx: agentContext({ project }), project });
        } catch (err) {
          throw new ApiError(400, errorMessage(err));
        }
        sendJson(res, 200, { ok: true, targets: result.targets, results: result.results });
        return;
      }

      if (method === "GET" && pathname === "/api/tasks") {
        sendJson(res, 200, { ok: true, tasks: getTasks().list() });
        return;
      }

      if (method === "POST" && pathname === "/api/tasks") {
        const body = await readJsonBody(req);
        const prepared = await prepareReview(body, { cwd, getConfig });
        const manager = getTasks();
        const task = manager.create({
          title: prepared.docName || "未命名任务",
          docName: prepared.docName || "",
          agents: prepared.agents,
          options: prepared.options,
          meta: { kind: prepared.kind, followUp: prepared.options.followUp },
          run: (onEvent) => executeReview(prepared, { cwd, onEvent }),
        });
        sendJson(res, 202, { ok: true, task: manager.get(task.id) });
        return;
      }

      if (method === "POST" && pathname === "/api/tasks/clear") {
        const manager = getTasks();
        const removed = manager.clearFinished();
        sendJson(res, 200, { ok: true, removed, tasks: manager.list() });
        return;
      }

      const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(pathname);
      if (method === "GET" && taskMatch) {
        let id;
        try {
          id = decodeURIComponent(taskMatch[1]);
        } catch {
          throw new ApiError(400, "非法的任务 ID");
        }
        const task = getTasks().get(id);
        if (!task) {
          sendJson(res, 404, { ok: false, error: `找不到任务：${id}` });
          return;
        }
        sendJson(res, 200, { ok: true, task });
        return;
      }

      if (method === "POST" && pathname === "/api/review") {
        const body = await readJsonBody(req);
        const payload = await handleReview(body, { cwd, getConfig });
        sendJson(res, 200, payload);
        return;
      }

      if (method === "GET" && pathname === "/api/reports") {
        const { runs } = listReportRuns(outRootFromQuery());
        sendJson(res, 200, { ok: true, reports: runs.map(({ meta, dir, ...rest }) => rest) });
        return;
      }

      const exportMatch = /^\/api\/reports\/([^/]+)\/export$/.exec(pathname);
      if (method === "GET" && exportMatch) {
        let run;
        try {
          run = decodeURIComponent(exportMatch[1]);
        } catch {
          throw new ApiError(400, "非法的报告目录名");
        }
        let dir;
        try {
          dir = resolveReportRun(outRootFromQuery(), run);
        } catch (err) {
          sendJson(res, 404, { ok: false, error: errorMessage(err) });
          return;
        }
        const format = String(url.searchParams.get("format") || "md").trim().toLowerCase();
        if (format !== "md" && format !== "html" && format !== "docx") throw new ApiError(400, "format 只能是 md、html 或 docx");
        let result;
        try {
          result = exportReport(dir, { format });
        } catch (err) {
          sendJson(res, 404, { ok: false, error: errorMessage(err) });
          return;
        }
        const asciiName = `report-${run.replace(/[^\w.-]+/g, "_").slice(0, 60)}.${result.ext}`;
        const utf8Name = `${run}.${result.ext}`;
        res.writeHead(200, {
          "content-type": result.contentType,
          "content-length": result.data.length,
          "cache-control": "no-store",
          "content-disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`,
        });
        res.end(result.data);
        return;
      }

      const detailsMatch = /^\/api\/reports\/([^/]+)\/details$/.exec(pathname);
      if (method === "GET" && detailsMatch) {
        let run;
        try {
          run = decodeURIComponent(detailsMatch[1]);
        } catch {
          throw new ApiError(400, "非法的报告目录名");
        }
        let dir;
        try {
          dir = resolveReportRun(outRootFromQuery(), run);
        } catch (err) {
          sendJson(res, 404, { ok: false, error: errorMessage(err) });
          return;
        }
        let meta = null;
        try {
          meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
        } catch {
          // meta.json is optional
        }
        sendJson(res, 200, reportDetailsResponse(dir, run, meta));
        return;
      }

      const reportMatch = /^\/api\/reports\/([^/]+)(\/html)?$/.exec(pathname);
      if (method === "GET" && reportMatch) {
        let run;
        try {
          run = decodeURIComponent(reportMatch[1]);
        } catch {
          throw new ApiError(400, "非法的报告目录名");
        }
        let dir;
        try {
          dir = resolveReportRun(outRootFromQuery(), run);
        } catch (err) {
          sendJson(res, 404, { ok: false, error: errorMessage(err) });
          return;
        }
        if (reportMatch[2]) {
          const htmlPath = path.join(dir, "report.html");
          if (!fs.existsSync(htmlPath)) {
            sendJson(res, 404, { ok: false, error: "该报告没有 report.html（可能运行时使用了 --no-html）" });
            return;
          }
          sendText(res, 200, fs.readFileSync(htmlPath, "utf8"), "text/html; charset=utf-8");
          return;
        }
        let meta = null;
        try {
          meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
        } catch {
          // meta.json is optional
        }
        const finalReview = stripGeneratedHeader(fs.readFileSync(path.join(dir, "final-review.md"), "utf8"));
        sendJson(res, 200, {
          ok: true,
          run,
          finalReview,
          hasHtml: fs.existsSync(path.join(dir, "report.html")),
          stats: meta?.stats || null,
          meta,
        });
        return;
      }

      if (method === "GET" && pathname === "/v1/models") {
        const config = getConfig();
        const data = [];
        const seen = new Set();
        for (const agent of [...config.reviewers, config.chairman]) {
          const id = `pingshentuan/${agent.name}`;
          if (seen.has(id)) continue;
          seen.add(id);
          data.push({ id, object: "model", created: 0, owned_by: "pingshentuan" });
        }
        sendJson(res, 200, { object: "list", data });
        return;
      }

      if (method === "POST" && pathname === "/v1/chat/completions") {
        const body = await readJsonBody(req);
        const payload = await handleChatCompletion(body, { cwd, getConfig });
        sendJson(res, 200, payload);
        return;
      }

      sendJson(res, 404, { ok: false, error: `未找到路由：${method} ${pathname}` });
    } catch (err) {
      if (res.headersSent || res.writableEnded) return;
      if (err instanceof ApiError) {
        sendJson(res, err.status, { ok: false, error: err.message });
        return;
      }
      if (err instanceof ConfigError) {
        sendJson(res, 500, { ok: false, error: err.message });
        return;
      }
      if (err instanceof CouncilError) {
        sendJson(res, 502, { ok: false, error: err.message });
        return;
      }
      sendJson(res, 500, { ok: false, error: `内部错误：${errorMessage(err)}` });
    }
  });
  return server;
}

export function startApiServer(options = {}) {
  const { port = 8787, host = "127.0.0.1", portAttempts = 20, ...rest } = options;
  const basePort = Number(port);
  if (!Number.isInteger(basePort) || basePort < 0 || basePort > 65535) {
    return Promise.reject(new Error("端口必须是 0–65535 的整数"));
  }
  const server = createApiServer(rest);

  const tryListen = (listenPort) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener("error", onError);
        resolve();
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(listenPort, host);
    });

  return (async () => {
    let chosenPort = null;
    let fallbackFrom = null;
    let lastError = null;
    if (basePort === 0) {
      await tryListen(0);
      chosenPort = server.address().port;
    } else {
      const attempts = Math.max(1, Math.min(Number(portAttempts) || 1, 100));
      for (let i = 0; i < attempts; i++) {
        const candidate = basePort + i;
        if (candidate > 65535) break;
        try {
          await tryListen(candidate);
          chosenPort = candidate;
          if (i > 0) fallbackFrom = basePort;
          break;
        } catch (err) {
          lastError = err;
          if (err?.code !== "EADDRINUSE" && err?.code !== "EACCES") throw err;
        }
      }
      if (chosenPort === null) {
        try {
          await tryListen(0);
          chosenPort = server.address().port;
          fallbackFrom = basePort;
        } catch (err) {
          throw lastError || err;
        }
      }
    }
    return {
      server,
      host,
      port: chosenPort,
      url: `http://${host}:${chosenPort}`,
      fallbackFrom,
      close: () =>
        new Promise((done) => {
          server.closeAllConnections?.();
          server.close(() => done());
        }),
    };
  })();
}
