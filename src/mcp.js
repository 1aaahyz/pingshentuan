import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { CONFIG_FILENAME, ConfigError, demoConfig, loadConfig } from "./config.js";
import { CouncilError, runCouncil, selectAgents } from "./council.js";
import { resolveApiKey } from "./providers.js";
import { loadDotEnv } from "./env.js";
import { listReportRuns, resolveReportRun } from "./reports.js";
import { InputError, loadReviewInput } from "./input.js";
import { runCompare } from "./compare.js";
import { dataPaths } from "./paths.js";
import { loadPreviousReport } from "./followup.js";
import { VERSION } from "./utils.js";

const DEFAULT_PROTOCOL_VERSION = "2025-06-18";

export const TOOLS = [
  {
    name: "review_document",
    description:
      "把一份文档（Markdown / 纯文本 / .docx）、图片、文件夹或 .zip 压缩包交给多个大模型独立评审、匿名交叉质疑，再由主席模型汇总成可执行的修改意见。支持附加多模态图片（images）。文件夹 / 压缩包会自动收集其中的文档、代码、.docx、HTML 与图片并合并为「文档集合」。返回最终评审 Markdown、报告文件路径与共识度统计。",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "要评审的路径（与 text 二选一，相对路径基于服务进程的 cwd；支持 .md/.txt/.docx、图片文件、文件夹或 .zip 压缩包）" },
        text: { type: "string", description: "直接传入文档正文（与 path 二选一）" },
        name: { type: "string", description: "配合 text 使用的文档名称（默认 mcp-document.md）" },
        images: { type: "array", items: { type: "string" }, description: "附加图片（本地路径 / http(s) URL / data URL；png/jpg/webp/gif）" },
        docxImages: { type: "boolean", description: "输入为 .docx 时，一并将内嵌图片作为多模态输入" },
        rounds: { type: "integer", enum: [1, 2], description: "1=独立评审+主席汇总；2=再加匿名交叉质疑（默认取配置，通常为 2）" },
        only: { type: "array", items: { type: "string" }, description: "只使用指定名称的评审" },
        chair: { type: "string", description: "指定主席模型（评审名称）" },
        template: { type: "string", enum: ["general", "prd", "paper", "pitch", "resume", "report"], description: "评审模板（文档类型）" },
        focus: { type: "array", items: { type: "string" }, description: "关注维度：logic, facts, compliance, metrics, structure, feasibility, competitive, writing" },
        lang: { type: "string", enum: ["zh", "en"], description: "提示词与报告语言（默认 zh）" },
        prompt: { type: "string", description: "自定义附加提示词（作用于独立评审、复审与主席汇总）" },
        followUp: { type: "string", description: "复审模式：上一轮报告目录名（位于默认报告目录）或报告目录 / final-review.md 的路径；提交修改后的文档，逐条核销上轮问题" },
        outDir: { type: "string", description: "报告输出根目录（默认 reports）" },
      },
    },
  },
  {
    name: "list_models",
    description: "列出当前 council.config.json 中配置的评审模型、主席，以及各模型 API Key 是否已设置。",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_reports",
    description: "列出报告输出目录（默认 reports）中已生成的评审报告，按时间倒序。",
    inputSchema: {
      type: "object",
      properties: {
        outDir: { type: "string", description: "报告输出根目录（默认 reports）" },
      },
    },
  },
  {
    name: "get_report",
    description: "读取某次评审报告的 final-review.md 全文。",
    inputSchema: {
      type: "object",
      required: ["run"],
      properties: {
        run: { type: "string", description: "报告目录名（可用 list_reports 查询）" },
        outDir: { type: "string", description: "报告输出根目录（默认 reports）" },
      },
    },
  },
  {
    name: "compare_documents",
    description: "双稿对比评审：分别对两份文档运行评审团，并由主席模型给出综合对比结论（哪一版更好、关键差异、共同问题、下一步）。返回 compare.md 全文与报告路径。",
    inputSchema: {
      type: "object",
      properties: {
        pathA: { type: "string", description: "文档 A 路径（与 textA 二选一；也支持文件夹 / .zip 压缩包）" },
        pathB: { type: "string", description: "文档 B 路径（与 textB 二选一；也支持文件夹 / .zip 压缩包）" },
        textA: { type: "string", description: "文档 A 正文" },
        textB: { type: "string", description: "文档 B 正文" },
        rounds: { type: "integer", enum: [1, 2] },
        only: { type: "array", items: { type: "string" } },
        chair: { type: "string" },
        template: { type: "string", enum: ["general", "prd", "paper", "pitch", "resume", "report"] },
        focus: { type: "array", items: { type: "string" } },
        lang: { type: "string", enum: ["zh", "en"] },
        prompt: { type: "string", description: "自定义附加提示词（作用于两稿评审与综合对比）" },
        outDir: { type: "string", description: "对比输出根目录（默认 reports）" },
      },
    },
  },
];

class McpError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

function keyStateText(agent) {
  if (agent.mock) return "mock";
  if (resolveApiKey(agent, process.env)) return "已设置";
  return agent.apiKeyOptional ? "无需 Key" : "未设置";
}

function listModelsText(config) {
  const lines = [];
  config.reviewers.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.name} [${r.model}] ${r.baseUrl || ""} — Key(${r.apiKeyEnv || "-"}): ${keyStateText(r)}`);
  });
  const isReviewer = config.reviewers.includes(config.chairman);
  lines.push(`主席：${config.chairman.name} [${config.chairman.model}]${isReviewer ? "" : "（独立配置）"}`);
  if (!isReviewer) lines.push(`主席 Key(${config.chairman.apiKeyEnv || "-"}): ${keyStateText(config.chairman)}`);
  return lines.join("\n");
}

function resolveOutRoot(args, cwd) {
  if (typeof args?.outDir === "string" && args.outDir.trim()) return path.resolve(cwd, args.outDir);
  return dataPaths().reports;
}

function listReportsText(args, cwd) {
  const outRoot = resolveOutRoot(args, cwd);
  const { exists, runs } = listReportRuns(outRoot);
  if (!exists) return `暂无报告：目录不存在（${outRoot}）`;
  if (!runs.length) return `暂无报告：${outRoot} 下还没有可用的 final-review.md`;
  return runs
    .map((r) => {
      const tags = [r.verdict ? `verdict=${r.verdict}` : "", r.followUp ? "复审" : "", r.demo ? "demo" : ""].filter(Boolean).join(" ");
      return `- ${r.run}${r.title ? ` | 《${r.title}》` : ""}${r.startedAt ? ` | ${r.startedAt}` : ""}${tags ? ` | ${tags}` : ""}`;
    })
    .join("\n");
}

function getReportText(args, cwd) {
  const run = typeof args?.run === "string" ? args.run.trim() : "";
  if (!run) throw new CouncilError("请提供 run 参数（报告目录名，可用 list_reports 查询）");
  const outRoot = resolveOutRoot(args, cwd);
  let dir;
  try {
    dir = resolveReportRun(outRoot, run);
  } catch (err) {
    throw new CouncilError(err.message);
  }
  return fs.readFileSync(path.join(dir, "final-review.md"), "utf8");
}

async function reviewDocument(config, args, ctx) {
  let input;
  try {
    input = await loadReviewInput({
      docPath: typeof args.path === "string" && args.path.trim() ? args.path : undefined,
      text: typeof args.text === "string" ? args.text : undefined,
      name: typeof args.name === "string" ? args.name : undefined,
      images: Array.isArray(args.images) ? args.images.map(String) : [],
      docxImages: Boolean(args.docxImages),
      cwd: ctx.cwd,
      maxImages: config.options.maxImages,
      maxImageBytes: config.options.maxImageBytes,
    });
  } catch (err) {
    if (err instanceof InputError) throw new CouncilError(err.message);
    throw err;
  }
  const docText = input.docText;
  const docName = input.docName;
  const images = input.images;
  if (!docText.trim() && !images.length) throw new CouncilError("文档内容为空");

  const optionsOverride = {};
  const overrides = {
    only: Array.isArray(args.only) ? args.only.map(String) : [],
    chair: typeof args.chair === "string" && args.chair.trim() ? args.chair.trim() : null,
    options: optionsOverride,
  };
  if (args.rounds !== undefined) {
    const rounds = Number(args.rounds);
    if (![1, 2].includes(rounds)) throw new CouncilError("rounds 只能是 1 或 2");
    optionsOverride.rounds = rounds;
  }
  if (typeof args.template === "string" && args.template.trim()) optionsOverride.template = args.template.trim();
  if (Array.isArray(args.focus)) optionsOverride.focus = args.focus.map(String);
  else if (typeof args.focus === "string" && args.focus.trim()) optionsOverride.focus = args.focus;
  if (typeof args.lang === "string" && args.lang.trim()) optionsOverride.lang = args.lang.trim();
  if (typeof args.prompt === "string" && args.prompt.trim()) optionsOverride.customPrompt = args.prompt.trim();
  selectAgents(config, overrides);

  const outRoot = resolveOutRoot(args, ctx.cwd);
  let followUpTarget = null;
  if (typeof args.followUp === "string" && args.followUp.trim()) {
    const raw = args.followUp.trim();
    const candidates = path.isAbsolute(raw) ? [raw] : [path.resolve(ctx.cwd, raw), path.resolve(outRoot, raw), path.resolve(dataPaths().reports, raw)];
    followUpTarget = candidates.find((p) => fs.existsSync(p)) || candidates[0];
    try {
      loadPreviousReport(followUpTarget);
    } catch (err) {
      throw new CouncilError(`复审失败：${err.message}`);
    }
  }
  const result = await runCouncil({ docText, docName, images, config, overrides, outRoot, env: process.env, cwd: ctx.cwd, followUpTarget });

  const failed = result.meta.stages.reviews.filter((r) => r.status !== "ok");
  const finalContent = fs.readFileSync(result.finalPath, "utf8");
  const lines = [
    `评审完成：${result.finalPath}`,
    `标题：《${result.title}》`,
    `评审：${result.meta.stages.reviews.map((r) => `${r.name}(${r.status})`).join("、")}；主席：${result.meta.stages.final.name}`,
  ];
  const ch = result.stats?.chairman;
  if (ch && ch.parsed) {
    lines.push(
      `主席结论：${ch.verdict || "-"}；共识问题 ${ch.consensus}/${ch.issueCount}（共识率 ${ch.consensusRate ?? "-"}%）；分歧 ${ch.disputeCount}；行动项 ${ch.actionCount}`
    );
  }
  if (result.htmlPath) lines.push(`HTML 报告：${result.htmlPath}`);
  if (result.docxPath) lines.push(`Word 报告：${result.docxPath}`);
  if (images.length) lines.push(`图片输入：${images.length} 张（${images.map((im) => im.name).join("、")}）`);
  if (failed.length) {
    lines.push(`部分评审失败：${failed.map((r) => `${r.name}: ${String(r.error).split("\n")[0]}`).join("；")}`);
  }
  if (result.demo) lines.push("演示模式：内容由本地模拟模型生成，未调用真实 API");
  lines.push("", "----- final-review.md -----", "", finalContent.trim());
  return lines.join("\n");
}

async function compareDocuments(config, args, ctx) {
  const optionsOverride = {};
  const overrides = {
    only: Array.isArray(args.only) ? args.only.map(String) : [],
    chair: typeof args.chair === "string" && args.chair.trim() ? args.chair.trim() : null,
    options: optionsOverride,
  };
  if (args.rounds !== undefined) {
    const rounds = Number(args.rounds);
    if (![1, 2].includes(rounds)) throw new CouncilError("rounds 只能是 1 或 2");
    optionsOverride.rounds = rounds;
  }
  if (typeof args.template === "string" && args.template.trim()) optionsOverride.template = args.template.trim();
  if (Array.isArray(args.focus)) optionsOverride.focus = args.focus.map(String);
  else if (typeof args.focus === "string" && args.focus.trim()) optionsOverride.focus = args.focus;
  if (typeof args.lang === "string" && args.lang.trim()) optionsOverride.lang = args.lang.trim();
  if (typeof args.prompt === "string" && args.prompt.trim()) optionsOverride.customPrompt = args.prompt.trim();
  selectAgents(config, overrides);
  const load = async (p, t, name) => {
    try {
      return await loadReviewInput({
        docPath: typeof p === "string" && p.trim() ? p : undefined,
        text: typeof t === "string" ? t : undefined,
        name,
        cwd: ctx.cwd,
        maxImages: config.options.maxImages,
        maxImageBytes: config.options.maxImageBytes,
      });
    } catch (err) {
      if (err instanceof InputError) throw new CouncilError(err.message);
      throw err;
    }
  };
  const inputA = await load(args.pathA, args.textA, "document-a.md");
  const inputB = await load(args.pathB, args.textB, "document-b.md");
  const outRoot = resolveOutRoot(args, ctx.cwd);
  const result = await runCompare({ inputA, inputB, config, overrides, outRoot, env: process.env, cwd: ctx.cwd });
  const compareMd = fs.readFileSync(result.comparePath, "utf8");
  const lines = [
    `对比完成：${result.comparePath}`,
    `A：${result.data.a.title}（${result.data.a.summary.verdict}）`,
    `B：${result.data.b.title}（${result.data.b.summary.verdict}）`,
  ];
  if (result.data.synthesis.winner) {
    lines.push(`综合判断：${String(result.data.synthesis.winner).toUpperCase()}${result.data.synthesis.reason ? ` —— ${result.data.synthesis.reason}` : ""}`);
  }
  lines.push(`A 报告：${result.resultA.finalPath}`, `B 报告：${result.resultB.finalPath}`, "", "----- compare.md -----", "", compareMd);
  return lines.join("\n");
}

export function createMcpHandler({ cwd = process.cwd(), configPath, envPath, demo = false, log = () => {} } = {}) {
  const resolvedConfigPath = path.resolve(cwd, configPath || CONFIG_FILENAME);
  const resolvedEnvPath = path.resolve(cwd, envPath || ".env");
  let envLoaded = false;

  const getConfig = () => {
    if (demo) return demoConfig();
    if (!envLoaded) {
      loadDotEnv(resolvedEnvPath);
      envLoaded = true;
    }
    return loadConfig(resolvedConfigPath);
  };

  const callTool = async (name, args) => {
    if (name === "list_models") return listModelsText(getConfig());
    if (name === "review_document") {
      const config = demo && args?.lang === "en" ? demoConfig({ lang: "en" }) : getConfig();
      return reviewDocument(config, args, { cwd, demo, log });
    }
    if (name === "list_reports") return listReportsText(args, cwd);
    if (name === "get_report") return getReportText(args, cwd);
    if (name === "compare_documents") {
      const config = demo && args?.lang === "en" ? demoConfig({ lang: "en" }) : getConfig();
      return compareDocuments(config, args, { cwd, demo, log });
    }
    throw new McpError(-32602, `未知工具：${name}`);
  };

  return {
    async handle(message) {
      const isObject = message && typeof message === "object" && !Array.isArray(message);
      if (!isObject || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
        if (isObject && message.id !== undefined) return fail(message.id, -32600, "Invalid Request");
        return null;
      }
      if (message.id === undefined || message.id === null) return null; // notifications need no response
      const { id, method, params } = message;
      try {
        switch (method) {
          case "initialize":
            return ok(id, {
              protocolVersion: typeof params?.protocolVersion === "string" ? params.protocolVersion : DEFAULT_PROTOCOL_VERSION,
              capabilities: { tools: {} },
              serverInfo: { name: "pingshentuan", version: VERSION },
            });
          case "ping":
            return ok(id, {});
          case "tools/list":
            return ok(id, { tools: TOOLS });
          case "tools/call": {
            const toolName = params?.name;
            const args = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};
            try {
              const text = await callTool(toolName, args);
              return ok(id, { content: [{ type: "text", text }], isError: false });
            } catch (err) {
              if (err instanceof McpError) throw err;
              if (err instanceof ConfigError || err instanceof CouncilError) {
                return ok(id, { content: [{ type: "text", text: `错误：${err.message}` }], isError: true });
              }
              throw err;
            }
          }
          default:
            return fail(id, -32601, `Method not found: ${method}`);
        }
      } catch (err) {
        if (err instanceof McpError) return fail(id, err.code, err.message);
        log(`[pingshentuan mcp] internal error: ${err?.stack || err}`);
        return fail(id, -32603, `Internal error: ${err?.message || err}`);
      }
    },
  };
}

export function serveStdio({ input = process.stdin, output = process.stdout, log = () => {}, ...options } = {}) {
  const handler = createMcpHandler({ ...options, log });
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  const pending = new Set();
  const write = (obj) => {
    try {
      output.write(JSON.stringify(obj) + "\n");
    } catch (err) {
      log(`[pingshentuan mcp] write failed: ${err?.message || err}`);
    }
  };

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      write(fail(null, -32700, "Parse error"));
      return;
    }
    const task = (async () => {
      const items = Array.isArray(message) ? message : [message];
      const responses = await Promise.all(items.map((item) => handler.handle(item)));
      for (const response of responses) if (response) write(response);
    })().catch((err) => log(`[pingshentuan mcp] ${err?.stack || err}`));
    pending.add(task);
    task.finally(() => pending.delete(task));
  });

  return new Promise((resolve) => {
    rl.on("close", async () => {
      await Promise.allSettled([...pending]);
      resolve();
    });
  });
}
