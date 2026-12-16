import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { loadDotEnv } from "./env.js";
import { CONFIG_FILENAME, ConfigError, PRESETS, demoConfig, loadConfig, resolveConfig } from "./config.js";
import { CouncilError, extractTitle, runCouncil, selectAgents } from "./council.js";
import { ProviderError, chatCompletion, resolveApiKey } from "./providers.js";
import { buildMessages } from "./prompts.js";
import { DOC_TEMPLATES, buildBrief, normalizeFocus } from "./templates.js";
import { serveStdio } from "./mcp.js";
import { startApiServer } from "./server.js";
import { InputError, loadReviewInput } from "./input.js";
import { estimateCost, formatCost } from "./pricing.js";
import { runCompare } from "./compare.js";
import { EXPORT_FORMATS, exportReport } from "./exporter.js";
import { SETUP_PROFILES, generateAgentTemplates, writeSetupFiles } from "./setup.js";
import {
  agentContext,
  buildAgentPrompt,
  buildMcpServerEntry,
  installAgents,
  listAgentTargets,
  uninstallAgents,
} from "./agent.js";
import { listReportRuns } from "./reports.js";
import { dataPaths, ensureDataHome } from "./paths.js";
import { UsageError, formatMs, mapPool, parseFlags, slugify, VERSION } from "./utils.js";

const useColor = Boolean(process.stdout.isTTY) && !("NO_COLOR" in process.env) && process.env.TERM !== "dumb";
const paint = (code, value) => (useColor ? `\x1b[${code}m${value}\x1b[0m` : String(value));
const bold = (s) => paint("1", s);
const dim = (s) => paint("2", s);
const green = (s) => paint("32", s);
const red = (s) => paint("31", s);
const yellow = (s) => paint("33", s);
const cyan = (s) => paint("36", s);

function printHelp() {
  console.log(`pingshentuan v${VERSION} — 评审团：多模型文档评审 CLI

把一份文档同时交给多个大模型独立评审、匿名交叉质疑，再由主席模型汇总成一份可执行的修改清单。
零第三方依赖，支持任意 OpenAI 兼容接口（DeepSeek / Qwen / Kimi / GLM / 豆包 / 混元 / OpenAI / Ollama 本地模型…）。

用法：
  pingshentuan <命令> [参数]

命令：
  init      在当前目录生成 council.config.json 和 .env.example
  setup     接入向导：填模板 / Key 自动生成配置、.env 与 Agent 接入模板（MCP / Action）
  agent     接入本机 Agent：检测并写入 MCP 配置（Qoder / Claude Code / Cursor / Codex / OpenCode 等），或打印通用提示词
  models    查看已配置的评审模型与 API Key 状态
  doctor    逐个测试模型连通性
  mcp       以 MCP Server（stdio）方式运行，供 Qoder / Claude Code 等智能体挂载
  ui        启动 Web 控制台（本地 HTTP 服务 + 浏览器控制台，即 serve 的别名）
  serve     启动本地 HTTP API（REST + OpenAI 兼容 shim + 控制台）
  review    评审一份文档 / 文件夹 / .zip 压缩包（Markdown / 纯文本 / .docx / 图片）
  compare   双稿对比评审两份文档（A vs B），由主席给出综合对比结论
  export    导出指定报告为 Word / Markdown / HTML
  history   列出历史评审报告（支持搜索与 JSON 输出）
  help      显示帮助

常用示例：
  pingshentuan init
  pingshentuan setup                                   # 交互式接入向导（推荐）
  pingshentuan setup --profile starter --key deepseek=sk-xxx
  pingshentuan setup --providers deepseek,qwen --key deepseek=sk-xxx --key qwen=sk-yyy --check
  pingshentuan setup --profile lean --key deepseek=sk-xxx --install-agent  # 生成配置并直接写入 Agent
  pingshentuan agent list                              # 查看本机检测到的 Agent 客户端
  pingshentuan agent install                           # 一键写入已检测客户端的 MCP 配置
  pingshentuan agent prompt                            # 打印可粘贴给任意 Agent 的提示词
  pingshentuan doctor
  pingshentuan review 我的方案.md
  pingshentuan review 我的方案.md --template prd --focus logic,metrics
  pingshentuan review 设计稿.png --image 原型图.png
  pingshentuan review ./docs                           # 评审整个文件夹（自动收集并合并为文档集合）
  pingshentuan review 方案资料.zip                     # 评审 .zip 压缩包（自动解包并合并）
  pingshentuan review 修改稿.md --follow-up reports/我的方案-20261216-183000
  pingshentuan review 我的方案.md --resume reports/我的方案-20261216-183000
  pingshentuan review 我的方案.md --rounds 1 --only DeepSeek,Qwen --chair Qwen
  pingshentuan review examples/demo-doc.md --demo     # 不需要 API Key，本地模拟跑通全流程
  pingshentuan compare 旧版.md 新版.md                 # 双稿对比评审
  pingshentuan export reports/xxx --format docx        # 导出 Word / md / html
  pingshentuan history --search 方案                   # 查看历史报告
  pingshentuan ui --port 8787                          # 打开 Web 控制台 http://127.0.0.1:8787/
  pingshentuan mcp --print-config                      # 输出 MCP 客户端配置片段
  pingshentuan mcp -c council.config.json              # 作为 MCP 工具接入智能体

数据目录：
  评审报告、缓存与临时文件统一放在默认数据目录（不会散落在当前工作目录）：
    D:\\Pingshentuan\\reports\\   评审 / 对比报告（默认 --out）
    D:\\Pingshentuan\\cache\\     跨运行缓存（默认 options.cacheDir）
    D:\\Pingshentuan\\tasks\\     桌面端任务记录（进行中 / 已完成任务与逐 AI 过程事件）
    D:\\Pingshentuan\\tmp\\       临时文件
  （非 Windows 或没有 D 盘时为 ~/Pingshentuan；用 --out 指定单次输出目录，
   或用环境变量 PINGSHENTUAN_HOME 把整个数据目录改到别处）

review 选项：
  -c, --config <path>     配置文件路径（默认 council.config.json）
  -o, --out <dir>         报告输出根目录（默认数据目录的 reports/，见下方「数据目录」）
      --rounds <1|2>      评审轮次：1=独立评审，2=独立评审+交叉质疑（默认取配置，通常为 2）
      --only <a,b>        只使用指定评审（按名称，逗号分隔）
      --chair <name>      指定主席模型（评审名称）
      --template <name>   评审模板：${Object.keys(DOC_TEMPLATES).join("|")}
      --focus <a,b>       评审维度：logic,facts,compliance,metrics,structure,feasibility,competitive,writing（或 all）
      --lang <zh|en>      提示词与报告语言（默认 zh）
      --image <path|url>  附加图片作为多模态输入（可重复；支持 png/jpg/webp/gif、本地路径/URL/data URL）
      --docx-images       输入为 .docx 时，一并将内嵌图片作为多模态输入
      --follow-up <path>  复审模式：传入上一轮报告目录（或 final-review.md），逐条核销修改
      --resume <dir>      断点续跑：复用该报告目录中已成功的调用，只补失败/缺失的部分
      --no-cache          关闭跨运行结果缓存（默认开启，缓存在数据目录 cache/）
      --no-html           不生成 report.html 可视化报告
      --no-docx           不生成 final-review.docx Word 文档
      --no-lint           关闭本地规则检查（默认开启，不消耗模型调用）
      --budget <金额>     预算上限（按 options.currency 计价）；预计超支时在阶段间中止
      --prompt <text>     自定义附加提示词（如“请以投资人视角评审，重点看商业模式”；作用于评审、复审与主席汇总）
      --prompt-file <path> 从文件读取自定义提示词（可与 --prompt 同时使用，按顺序拼入）
      --env <path>        .env 文件路径（默认当前目录 .env）
      --demo              演示模式：不联网、不需要 Key，用本地模拟模型跑通全流程
      --dry-run           只打印评审计划、费用预估与提示词预览，不调用模型、不写文件
  -h, --help              显示帮助

compare 选项：-c/--config, -o/--out, --rounds 1|2, --only, --chair, --template, --focus, --lang, --prompt, --prompt-file, --no-cache, --no-html, --no-docx, --env, --demo
export 用法：pingshentuan export <报告目录> [--format docx|md|html] [-o <输出文件>]
history 选项：--out <目录> [--search <关键词>] [--limit <n>] [--json]

setup 选项：
  （无参数）              交互式向导：选模板 → 填 API Key → 自动生成配置与 Agent 模板
      --profile <name>    接入模板：starter（DeepSeek+Qwen+Kimi）| lean（DeepSeek+Qwen）| local（Ollama+vLLM）| overseas（OpenAI+OpenRouter）
      --providers <a,b>   直接用逗号分隔的预设列表（覆盖 --profile）
      --key <preset=key>  填写 API Key（可重复，如 --key deepseek=sk-xxx）；也可直接写环境变量名 DEEPSEEK_API_KEY=sk-xxx
      --model <preset=model> 覆盖默认模型名（可重复）
      --chair <name>      指定主席（默认模板主席或第一个评审）
  -o, --out <dir>         配置输出目录（默认当前目录；桌面端即数据目录 D:\\Pingshentuan）
      --env <path>        .env 输出路径（默认 <out>/.env；与已有文件合并，不覆盖其它行）
      --no-agent          不生成 Agent 接入模板（默认生成 pingshentuan-integrations/）
      --install-agent     保存后直接把 MCP 配置写入已检测到的本机 Agent 客户端（没有检测到时写入 <out>/.mcp.json）
      --check             保存后立即测试各模型连通性
  生成的文件：council.config.json、.env、pingshentuan-integrations/{mcp.json, agent-prompt.md, review-docs.yml, README.md}

agent 子命令（Agent 直接接入）：
  pingshentuan agent list [--json]                    列出检测到的 Agent 客户端与接入状态
  pingshentuan agent install [--target auto|all|<ids>] [--project <dir>] [-c <config>] [--env <path>] [--json]
      自动写入 MCP 配置（原文件备份为 *.pingshentuan.bak，重复执行幂等）
      target：auto=已检测到的用户级客户端（默认）；all=已检测客户端 + 当前项目 .mcp.json；
              也可指定 qoder / claude-code / cursor / codex / opencode / windsurf / claude-desktop / gemini / project / vscode
  pingshentuan agent uninstall [--target auto|all|<ids>] [--project <dir>] [--json]
      移除此前写入的 pingshentuan 配置（默认 auto=所有已接入的目标）
  pingshentuan agent prompt [--lang zh|en] [-c <config>] [--env <path>]
      打印可粘贴给任意 Agent（或加入 AGENTS.md）的提示词；不依赖 MCP 也能通过 CLI / HTTP 调用评审团

文档输入支持：Markdown / 纯文本 / 代码文件、.docx（自动提取正文）、图片（png/jpg/webp/gif，可直接作为被评审对象或与文档一起以 --image 附加）；
  另支持 文件夹 与 .zip 压缩包——自动收集其中的文档 / 代码 / .docx / HTML / 图片（跳过 node_modules / .git / 隐藏文件与二进制），
  合并为一份「文档集合」后交给评审团（文件夹内图片会作为多模态图片附件，最多取 maxImages 张）

mcp 选项：
  -c, --config <path>     配置文件路径（默认 council.config.json）
      --env <path>        .env 文件路径（默认当前目录 .env）
      --demo              演示模式：使用本地模拟模型
      --print-config      打印可直接粘贴到 MCP 客户端（Qoder CN / WorkBuddy / CodeBuddy / Claude Code / Codex…）的配置片段后退出
  HTTP 方式：启动 pingshentuan serve 或桌面端后，POST http://127.0.0.1:8787/mcp 即 MCP（Streamable HTTP，无状态），
  可在豆包 / 千问办公等的「自定义连接器 → HTTP」中直接填该 URL（客户端不支持本地 stdio 时使用）。

serve 选项：
  -c, --config <path>     配置文件路径（默认 council.config.json）
      --env <path>        .env 文件路径（默认当前目录 .env）
  -p, --port <port|auto>  监听端口（默认 8787；auto/0 由系统分配空闲端口；端口被占用时自动顺延）
      --host <host>       监听地址（默认 127.0.0.1，仅本机可访问）
      --token <token>     Bearer Token 鉴权（默认读环境变量 PINGSHENTUAN_TOKEN）
      --demo              演示模式：使用本地模拟模型

退出码：0 成功；1 运行失败；2 参数或配置错误
`);
}

const INIT_SPEC = {
  force: { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};
const MODELS_SPEC = {
  config: { type: "string", alias: "c" },
  env: { type: "string" },
  help: { type: "boolean", alias: "h" },
};
const DOCTOR_SPEC = {
  config: { type: "string", alias: "c" },
  env: { type: "string" },
  demo: { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};
const REVIEW_SPEC = {
  config: { type: "string", alias: "c" },
  out: { type: "string", alias: "o" },
  rounds: { type: "string" },
  only: { type: "string" },
  chair: { type: "string" },
  template: { type: "string" },
  focus: { type: "string" },
  lang: { type: "string" },
  image: { type: "string", multiple: true },
  "docx-images": { type: "boolean" },
  "follow-up": { type: "string" },
  resume: { type: "string" },
  "no-cache": { type: "boolean" },
  "no-html": { type: "boolean" },
  "no-docx": { type: "boolean" },
  "no-lint": { type: "boolean" },
  budget: { type: "string" },
  prompt: { type: "string" },
  "prompt-file": { type: "string" },
  env: { type: "string" },
  demo: { type: "boolean" },
  "dry-run": { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};
const COMPARE_SPEC = {
  config: { type: "string", alias: "c" },
  out: { type: "string", alias: "o" },
  rounds: { type: "string" },
  only: { type: "string" },
  chair: { type: "string" },
  template: { type: "string" },
  focus: { type: "string" },
  lang: { type: "string" },
  prompt: { type: "string" },
  "prompt-file": { type: "string" },
  "no-cache": { type: "boolean" },
  "no-html": { type: "boolean" },
  "no-docx": { type: "boolean" },
  env: { type: "string" },
  demo: { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};
const EXPORT_SPEC = {
  format: { type: "string", alias: "f" },
  out: { type: "string", alias: "o" },
  help: { type: "boolean", alias: "h" },
};
const HISTORY_SPEC = {
  out: { type: "string", alias: "o" },
  search: { type: "string", alias: "s" },
  limit: { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};
const MCP_SPEC = {
  config: { type: "string", alias: "c" },
  env: { type: "string" },
  demo: { type: "boolean" },
  "print-config": { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};
const SERVE_SPEC = {
  config: { type: "string", alias: "c" },
  env: { type: "string" },
  demo: { type: "boolean" },
  port: { type: "string", alias: "p" },
  host: { type: "string" },
  token: { type: "string" },
  help: { type: "boolean", alias: "h" },
};

async function cmdInit(args) {
  const { flags } = parseFlags(args, INIT_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const cwd = process.cwd();
  const configPath = path.join(cwd, CONFIG_FILENAME);
  const envExamplePath = path.join(cwd, ".env.example");
  if (fs.existsSync(configPath) && !flags.force) {
    throw new UsageError(`当前目录已存在 ${CONFIG_FILENAME}；如需覆盖请加 --force`);
  }
  const configTemplate = fs.readFileSync(new URL("../templates/council.config.json", import.meta.url), "utf8");
  const envTemplate = fs.readFileSync(new URL("../templates/.env.example", import.meta.url), "utf8");
  fs.writeFileSync(configPath, configTemplate, "utf8");
  let wroteEnv = true;
  if (fs.existsSync(envExamplePath) && !flags.force) {
    wroteEnv = false;
  } else {
    fs.writeFileSync(envExamplePath, envTemplate, "utf8");
  }
  console.log(green("已生成："));
  console.log(`  ${CONFIG_FILENAME}   （3 个默认评审：DeepSeek / Qwen / Kimi，主席 DeepSeek）`);
  console.log(`  .env.example${wroteEnv ? "" : "（已存在，未覆盖）"}`);
  console.log("");
  console.log("接下来：");
  console.log("  1. 复制 .env.example 为 .env，填入至少一个模型的 API Key");
  console.log("  2. 运行 pingshentuan doctor 检查连通性");
  console.log("  3. 运行 pingshentuan review 你的文档.md");
  console.log("");
  console.log(dim(`评审报告默认输出到：${dataPaths().reports}`));
  console.log(dim("不想配 Key？先试试演示模式：pingshentuan review examples/demo-doc.md --demo"));
  return 0;
}

function keyStateLabel(agent) {
  if (agent.mock) return cyan("模拟");
  if (resolveApiKey(agent, process.env)) return green("已设置");
  if (agent.apiKeyOptional) return green("无需 Key");
  return yellow("未设置");
}

async function cmdModels(args) {
  const { flags } = parseFlags(args, MODELS_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  loadDotEnv(path.resolve(flags.env || ".env"));
  const configPath = flags.config || CONFIG_FILENAME;
  const config = loadConfig(path.resolve(configPath));
  console.log(bold(`配置文件：${configPath}`));
  console.log(bold("评审模型："));
  config.reviewers.forEach((r, i) => {
    console.log(`  ${i + 1}. ${bold(r.name)}  ${dim(`[${r.model}]`)}`);
    console.log(`     接口：${r.baseUrl}`);
    console.log(`     Key：${r.apiKeyEnv || "（无需 Key）"}（${keyStateLabel(r)}）`);
  });
  const isReviewer = config.reviewers.includes(config.chairman);
  console.log(`主席：${bold(config.chairman.name)} ${dim(`[${config.chairman.model}]`)}${isReviewer ? "（来自评审列表）" : "（独立配置）"}`);
  if (!isReviewer) {
    console.log(`     Key：${config.chairman.apiKeyEnv || "（无需 Key）"}（${keyStateLabel(config.chairman)}）`);
  }
  console.log(dim(`\n评审模板：${Object.keys(DOC_TEMPLATES).join(" / ")}　语言：${config.options.lang}　缓存：${config.options.cache ? "开启" : "关闭"}`));
  return 0;
}

async function cmdDoctor(args) {
  const { flags } = parseFlags(args, DOCTOR_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  if (!flags.demo) loadDotEnv(path.resolve(flags.env || ".env"));
  const config = flags.demo ? demoConfig() : loadConfig(path.resolve(flags.config || CONFIG_FILENAME));
  const agents = [...config.reviewers];
  if (!config.reviewers.includes(config.chairman)) agents.push(config.chairman);
  console.log(bold(`连通性测试（${agents.length} 个模型）${flags.demo ? " · 演示模式" : ""}`));
  const options = {
    ...config.options,
    env: process.env,
    temperature: 0,
    maxTokens: 16,
    retries: 0,
    timeoutMs: Math.min(Number(config.options.timeoutMs) || 30000, 30000),
  };
  let failures = 0;
  await mapPool(agents, config.options.concurrency || 4, async (agent) => {
    const t0 = Date.now();
    try {
      await chatCompletion({ agent, messages: [{ role: "user", content: "请只回复两个字母：OK" }], options });
      console.log(`  ${green("✓")} ${agent.name} ${dim(`[${agent.model}]`)} · ${formatMs(Date.now() - t0)}`);
    } catch (err) {
      failures++;
      console.log(`  ${red("✗")} ${agent.name} ${dim(`[${agent.model}]`)} · ${formatMs(Date.now() - t0)}`);
      const message = err?.message || String(err);
      console.log(dim(message.split("\n").map((line) => `      ${line}`).join("\n")));
    }
  });
  if (failures) {
    console.log(yellow(`\n${failures} 个模型不可用，请检查 API Key、模型名或网络。`));
    return 1;
  }
  console.log(green("\n全部可用。"));
  return 0;
}

const SETUP_SPEC = {
  profile: { type: "string" },
  providers: { type: "string" },
  key: { type: "string", multiple: true },
  model: { type: "string", multiple: true },
  chair: { type: "string" },
  out: { type: "string", alias: "o" },
  env: { type: "string" },
  "no-agent": { type: "boolean" },
  "install-agent": { type: "boolean" },
  check: { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};

const AGENT_SPEC = {
  config: { type: "string", alias: "c" },
  env: { type: "string" },
  target: { type: "string" },
  project: { type: "string" },
  lang: { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", alias: "h" },
};

function parseKeyValues(list, label) {
  const out = {};
  for (const item of list || []) {
    const text = String(item);
    const idx = text.indexOf("=");
    if (idx <= 0) throw new UsageError(`${label} 需要 key=value 形式：${item}`);
    out[text.slice(0, idx).trim()] = text.slice(idx + 1).trim();
  }
  return out;
}

async function runSetupWizard() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (question, def = "") => {
    const answer = (await rl.question(question)).trim();
    return answer || def;
  };
  try {
    console.log(bold("评审团 · 接入向导"));
    console.log("选择接入模板：");
    const profileKeys = Object.keys(SETUP_PROFILES);
    profileKeys.forEach((key, i) => console.log(`  ${i + 1}) ${key} — ${SETUP_PROFILES[key].label}`));
    const pick = await ask(`选择模板 [1-${profileKeys.length}，默认 1]: `, "1");
    const profile = SETUP_PROFILES[profileKeys[Number(pick) - 1]] || SETUP_PROFILES[profileKeys[0]];
    const providers = profile.providers.slice();
    console.log(dim(`已选：${providers.map((p) => `${PRESETS[p].label}（${PRESETS[p].model}）`).join("、")}`));
    const models = {};
    const keys = {};
    console.log("");
    console.log(bold("填写 API Key（回车跳过；Key 写入 .env，不会写进 council.config.json）"));
    for (const p of providers) {
      const info = PRESETS[p];
      if (info.apiKeyOptional) {
        const modelVal = await ask(`  ${info.label} 模型名 [默认 ${info.model}，可留空沿用]: `, "");
        if (modelVal) models[p] = modelVal;
        continue;
      }
      const hasEnv = Boolean(process.env[info.apiKeyEnv]);
      const keyVal = await ask(`  ${info.label} · ${info.apiKeyEnv}（${hasEnv ? "环境变量已设置，回车沿用" : "留空跳过"}）: `);
      if (keyVal) keys[p] = keyVal;
      const modelVal = await ask(`  ${info.label} 模型名 [默认 ${info.model}]: `, "");
      if (modelVal) models[p] = modelVal;
    }
    const defaultChair = profile.chairman || PRESETS[providers[0]].label;
    const chairman = await ask(`主席模型 [默认 ${defaultChair}]: `, defaultChair);
    const withAgent = (await ask("生成 Agent 接入模板（MCP 客户端配置 + GitHub Action 工作流）？[Y/n]: ", "y")).toLowerCase() !== "n";
    let installAgent = false;
    const detected = listAgentTargets(agentContext()).filter((t) => t.scope === "user" && t.detected);
    if (detected.length) {
      console.log("");
      console.log(bold(`检测到本机 Agent 客户端：${detected.map((t) => t.label.replace(/（.*）$/, "")).join("、")}`));
      installAgent = (await ask("直接写入它们的 MCP 配置（原文件自动备份，可随时用 agent uninstall 移除）？[Y/n]: ", "y")).toLowerCase() !== "n";
    } else {
      console.log(dim("\n未检测到本机 Agent 客户端（Qoder CLI / Claude Code / Cursor / Codex / OpenCode 等）；稍后可用 pingshentuan agent prompt 获取通用提示词。"));
    }
    const doCheck = (await ask("保存后立即测试连通性？[y/N]: ", "n")).toLowerCase() === "y";
    return { providers, models, keys, chairman, withAgent, installAgent, doCheck };
  } finally {
    rl.close();
  }
}

async function cmdSetup(args) {
  const { flags } = parseFlags(args, SETUP_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const outDir = path.resolve(flags.out || process.cwd());
  const envPath = flags.env ? path.resolve(flags.env) : path.join(outDir, ".env");
  const hasFlags = flags.profile !== undefined || flags.providers !== undefined;
  const interactive = !hasFlags && Boolean(process.stdin.isTTY);
  if (!hasFlags && !interactive) {
    throw new UsageError("非交互环境请使用：pingshentuan setup --profile starter  或  --providers deepseek,qwen [--key deepseek=sk-xxx]");
  }

  let providers;
  let models = {};
  let keys = {};
  let chairman = flags.chair || null;
  let withAgent = !flags["no-agent"];
  let installAgent = Boolean(flags["install-agent"]);
  let doCheck = Boolean(flags.check);
  if (hasFlags) {
    if (flags.profile !== undefined) {
      const profile = SETUP_PROFILES[String(flags.profile).trim().toLowerCase()];
      if (!profile) throw new UsageError(`未知的接入模板：${flags.profile}（可选：${Object.keys(SETUP_PROFILES).join("、")}）`);
      providers = profile.providers.slice();
      if (!chairman) chairman = profile.chairman;
    }
    if (flags.providers !== undefined) {
      providers = String(flags.providers)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    }
    models = parseKeyValues(flags.model, "--model");
    keys = parseKeyValues(flags.key, "--key");
  } else {
    const answers = await runSetupWizard();
    providers = answers.providers;
    models = answers.models;
    keys = answers.keys;
    chairman = answers.chairman;
    withAgent = answers.withAgent;
    installAgent = answers.installAgent;
    doCheck = answers.doCheck;
  }

  let written;
  try {
    written = writeSetupFiles({ outDir, providers, models, keys, chairman, envPath });
  } catch (err) {
    throw new UsageError(err.message || String(err));
  }
  Object.assign(process.env, written.envUpdates);

  let agent = null;
  if (withAgent) {
    agent = generateAgentTemplates({
      outDir,
      configPath: written.configPath,
      envPath: written.envPath,
      providers: written.config.reviewers.map((r) => r.preset),
    });
  }

  let agentInstall = null;
  if (installAgent) {
    const ctx = agentContext({ project: outDir });
    const auto = installAgents({ targets: "auto", ctx, configPath: written.configPath, envPath: written.envPath });
    if (auto.targets.length) {
      agentInstall = auto;
    } else {
      // 没检测到任何客户端：仍写入项目级 .mcp.json，保证“直接可用”
      agentInstall = { ...installAgents({ targets: "project", ctx, configPath: written.configPath, envPath: written.envPath }), fallbackToProject: true };
    }
  }

  console.log("");
  console.log(green("配置已自动生成："));
  console.log(`  ${written.configPath}`);
  const wroteKeys = Object.keys(written.envUpdates);
  console.log(`  ${written.envPath}${wroteKeys.length ? dim(`（已写入 ${wroteKeys.join("、")}）`) : dim("（未写入新的 Key）")}`);
  console.log("");
  console.log(bold("评审模型："));
  written.reviewersInfo.forEach((r, i) => {
    let status;
    if (r.apiKeyOptional) status = green("无需 Key");
    else if (process.env[r.apiKeyEnv]) status = green("Key 已就绪");
    else status = yellow(`缺少 ${r.apiKeyEnv}`);
    console.log(`  ${i + 1}. ${r.name} ${dim(`[${r.model}]`)}　${status}`);
  });
  console.log(`  主席：${written.chairman}`);
  if (agent) {
    console.log("");
    console.log(green("Agent 接入模板已生成："));
    for (const file of agent.files) console.log(`  ${file}`);
    console.log(dim(`  按 ${path.join(agent.dir, "README.md")} 的说明合并到 MCP 客户端 / 仓库 .github/workflows/`));
  }
  if (agentInstall) {
    console.log("");
    console.log(green(agentInstall.fallbackToProject ? "未检测到本机 Agent 客户端，已写入项目级 .mcp.json：" : "Agent 直接接入结果："));
    for (const r of agentInstall.results) {
      if (!r.ok) {
        console.log(`  ${red("✗")} ${r.label}：${r.error}`);
        continue;
      }
      const actionText = r.action === "created" ? "已创建" : r.action === "updated" ? "已更新" : "已是最新";
      console.log(`  ${green("✓")} ${r.label} · ${actionText}${r.backup ? dim(`（原文件已备份为 ${path.basename(r.backup)}）`) : ""}`);
      console.log(`      ${dim(r.path)}`);
    }
    console.log(dim("  重启 / 重载 Agent 后，直接说「用评审团评审 xxx.md」即可（Qoder CLI 可执行 /mcp reload）"));
  }
  const missingKeys = written.reviewersInfo.filter((r) => !r.apiKeyOptional && !process.env[r.apiKeyEnv]);
  if (missingKeys.length) {
    console.log(yellow(`\n提示：${missingKeys.map((r) => `${r.name} 需要 ${r.apiKeyEnv}`).join("；")}，请写入 ${written.envPath} 或环境变量`));
  }
  if (doCheck) {
    console.log("");
    console.log(bold("连通性测试："));
    try {
      const resolved = resolveConfig(written.config);
      for (const agentCfg of resolved.reviewers) {
        const t0 = Date.now();
        try {
          await chatCompletion({
            agent: agentCfg,
            messages: [{ role: "user", content: "请只回复两个字母：OK" }],
            options: { ...resolved.options, env: process.env, maxTokens: 16, temperature: 0, retries: 0, timeoutMs: Math.min(Number(resolved.options.timeoutMs) || 30000, 30000) },
          });
          console.log(`  ${green("✓")} ${agentCfg.name} ${dim(`[${agentCfg.model}]`)} · ${formatMs(Date.now() - t0)}`);
        } catch (err) {
          console.log(`  ${red("✗")} ${agentCfg.name} ${dim(`[${agentCfg.model}]`)} · ${formatMs(Date.now() - t0)}`);
          console.log(dim(String(err?.message || err).split("\n").slice(0, 2).map((line) => `      ${line}`).join("\n")));
        }
      }
    } catch (err) {
      console.log(yellow(`  跳过连通性测试：${err.message}`));
    }
  }
  console.log("");
  console.log("下一步：");
  console.log("  1. pingshentuan doctor         # 再次检查连通性");
  console.log("  2. pingshentuan review 文档.md  # 开始评审");
  console.log("  3. pingshentuan agent install  # 把评审团接入本机 Agent（或 agent prompt 获取通用提示词）");
  console.log(dim("  4. 或者打开 Web 控制台 / 桌面端「模型与接入」直接开始"));
  return 0;
}

async function cmdAgent(args) {
  const { flags, positionals } = parseFlags(args, AGENT_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const action = String(positionals[0] || "list").toLowerCase();
  const project = path.resolve(flags.project || process.cwd());
  const ctx = agentContext({ project });
  const configPath = path.resolve(process.cwd(), flags.config || CONFIG_FILENAME);
  const envPath = flags.env ? path.resolve(process.cwd(), flags.env) : path.join(path.dirname(configPath), ".env");

  if (action === "list" || action === "status") {
    const targets = listAgentTargets(ctx);
    if (flags.json) {
      console.log(JSON.stringify({ home: ctx.home, project: ctx.project, targets }, null, 2));
      return 0;
    }
    console.log(bold("Agent 客户端（MCP 直连）"));
    for (const t of targets) {
      const mark = t.installed ? green("✓ 已接入") : t.detected ? cyan("○ 已检测") : dim("- 未检测");
      const scope = t.scope === "user" ? "用户级" : "项目级";
      console.log(`  ${mark}  ${t.label} · ${scope}`);
      console.log(`            ${dim(t.path)}`);
    }
    console.log("");
    console.log("提示：");
    console.log("  pingshentuan agent install                     接入已检测到的本机客户端（auto）");
    console.log("  pingshentuan agent install --target project    写入当前项目 .mcp.json（Qoder / Claude Code 等自动读取）");
    console.log("  pingshentuan agent install --target all        已检测客户端 + 当前项目 .mcp.json");
    console.log("  pingshentuan agent prompt                      打印可粘贴给任意 Agent 的提示词");
    return 0;
  }

  if (action === "install") {
    let res;
    try {
      res = installAgents({ targets: flags.target || "auto", ctx, configPath, envPath });
    } catch (err) {
      throw new UsageError(err.message || String(err));
    }
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return res.results.every((r) => r.ok) ? 0 : 1;
    }
    if (!res.targets.length) {
      console.log(yellow("未检测到已安装的 Agent 客户端（Qoder CLI / Claude Code / Cursor / Codex CLI / OpenCode / Windsurf / Claude Desktop / Gemini CLI）。"));
      console.log("可选：");
      console.log("  pingshentuan agent install --target project          写入当前项目 .mcp.json");
      console.log("  pingshentuan agent install --target codex,opencode   指定要写入的客户端");
      console.log("  pingshentuan agent prompt                            复制通用提示词给任意 Agent");
      return 0;
    }
    console.log(bold("Agent MCP 配置写入结果："));
    for (const r of res.results) {
      if (!r.ok) {
        console.log(`  ${red("✗")} ${r.label}：${r.error}`);
        continue;
      }
      const actionText = r.action === "created" ? "已创建" : r.action === "updated" ? "已更新" : "已是最新，无需改动";
      console.log(`  ${green("✓")} ${r.label} · ${actionText}${r.backup ? dim(`（原文件已备份为 ${path.basename(r.backup)}）`) : ""}`);
      console.log(`      ${dim(r.path)}`);
    }
    if (res.results.some((r) => r.ok)) {
      console.log("");
      console.log(dim("下一步：重启 / 重载你的 Agent（Qoder CLI 可执行 /mcp reload），之后直接说「用评审团评审 xxx.md」即可。"));
      console.log(dim("撤销：pingshentuan agent uninstall"));
    }
    return res.results.every((r) => r.ok) ? 0 : 1;
  }

  if (action === "uninstall" || action === "remove") {
    let res;
    try {
      res = uninstallAgents({ targets: flags.target || "auto", ctx, project });
    } catch (err) {
      throw new UsageError(err.message || String(err));
    }
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return res.results.every((r) => r.ok) ? 0 : 1;
    }
    if (!res.targets.length) {
      console.log("没有发现已接入的 pingshentuan Agent 配置。");
      return 0;
    }
    console.log(bold("Agent MCP 配置移除结果："));
    for (const r of res.results) {
      if (!r.ok) {
        console.log(`  ${red("✗")} ${r.label}：${r.error}`);
        continue;
      }
      const text = r.action === "removed" ? "已移除" : "本来就没有";
      console.log(`  ${r.action === "removed" ? green("✓") : dim("-")} ${r.label} · ${text}`);
      console.log(`      ${dim(r.path)}`);
    }
    return res.results.every((r) => r.ok) ? 0 : 1;
  }

  if (action === "prompt") {
    const entry = buildMcpServerEntry({ configPath, envPath });
    const lang = String(flags.lang || "zh").toLowerCase() === "en" ? "en" : "zh";
    const prompt = buildAgentPrompt({ entry, configPath, envPath, lang, platform: process.platform });
    if (flags.json) {
      console.log(JSON.stringify({ prompt, entry }, null, 2));
      return 0;
    }
    console.log(prompt);
    return 0;
  }

  throw new UsageError(`未知的 agent 子命令：${action}（可选：list、install、uninstall、prompt）`);
}

async function cmdMcp(args) {
  const { flags } = parseFlags(args, MCP_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  if (flags["print-config"]) {
    const entry = buildMcpServerEntry({ configPath: flags.config || CONFIG_FILENAME, envPath: flags.env || ".env" });
    if (flags.demo) entry.args.push("--demo");
    console.log(JSON.stringify({ mcpServers: { pingshentuan: entry } }, null, 2));
    return 0;
  }
  // stdout 保留给 JSON-RPC 协议，日志一律走 stderr
  process.stderr.write(`[pingshentuan mcp] v${VERSION} 已启动（stdio），等待 MCP 客户端请求…\n`);
  await serveStdio({
    input: process.stdin,
    output: process.stdout,
    cwd: process.cwd(),
    configPath: flags.config || CONFIG_FILENAME,
    envPath: flags.env || ".env",
    demo: Boolean(flags.demo),
    log: (message) => process.stderr.write(message + "\n"),
  });
  return 0;
}

async function cmdServe(args) {
  const { flags } = parseFlags(args, SERVE_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const portFlag = flags.port !== undefined ? String(flags.port).trim().toLowerCase() : "8787";
  const port = portFlag === "auto" ? 0 : Number(portFlag);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UsageError("--port 必须是 0–65535 的整数，或 auto");
  const host = flags.host || "127.0.0.1";
  const token = flags.token || process.env.PINGSHENTUAN_TOKEN || "";
  let inst;
  try {
    inst = await startApiServer({
      port,
      host,
      cwd: process.cwd(),
      configPath: flags.config || CONFIG_FILENAME,
      envPath: flags.env || ".env",
      demo: Boolean(flags.demo),
      token,
    });
  } catch (err) {
    if (err && (err.code === "EADDRINUSE" || err.code === "EACCES")) {
      throw new UsageError(`无法监听 ${host}:${portFlag}：${err.code}（${err.message}）`);
    }
    throw err;
  }
  console.log(bold(`评审团 HTTP API 已启动：${inst.url}`));
  if (inst.fallbackFrom) {
    console.log(yellow(`  提示：端口 ${inst.fallbackFrom} 已被占用，已自动改用 ${inst.port}`));
  }
  console.log(bold(`  Web 控制台    ${inst.url}/  （浏览器打开即可发起评审、查看历史与导出）`));
  console.log(dim(`  默认报告目录  ${dataPaths().reports}`));
  console.log(dim(`  健康检查      GET  ${inst.url}/health`));
  console.log(dim(`  模型列表      GET  ${inst.url}/api/models`));
  console.log(dim(`  评审文档      POST ${inst.url}/api/review`));
  console.log(dim(`  报告列表      GET  ${inst.url}/api/reports`));
  console.log(dim(`  读取报告      GET  ${inst.url}/api/reports/<run>`));
  console.log(dim(`  可视化报告    GET  ${inst.url}/api/reports/<run>/html`));
  console.log(dim(`  OpenAI 兼容   POST ${inst.url}/v1/chat/completions`));
  console.log(dim(`  MCP (HTTP)    POST ${inst.url}/mcp  （Streamable HTTP，供豆包 / 千问办公等 HTTP 连接器接入）`));
  if (token) {
    console.log(dim("  已启用 Bearer Token 鉴权"));
  } else if (host !== "127.0.0.1" && host !== "localhost") {
    console.log(yellow("  警告：服务绑定在非本机地址且未设置 --token，请注意访问控制！"));
  }
  console.log(dim("\n按 Ctrl+C 停止服务。详细用法见 docs/http-api.md"));
  await new Promise((resolve) => {
    let stopping = false;
    const stop = async () => {
      if (stopping) return;
      stopping = true;
      await inst.close();
      resolve();
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });
  return 0;
}

function printStatsSummary(result) {
  const stats = result.stats;
  if (!stats || !stats.chairman) return;
  console.log("");
  console.log(bold("评审团速览"));
  const findings = stats.reviewerFindings || [];
  if (findings.length) {
    console.log(dim(`  评审发现  ${findings.map((r) => `${r.name} P0×${r.findings.P0} P1×${r.findings.P1} P2×${r.findings.P2}`).join("　")}`));
  }
  const ch = stats.chairman;
  if (ch.parsed) {
    const sev = ch.bySeverity ? `　P0×${ch.bySeverity.P0} P1×${ch.bySeverity.P1} P2×${ch.bySeverity.P2}` : "";
    console.log(`  主席结论  ${ch.verdict || "—"}　共识问题 ${ch.consensus}/${ch.issueCount}（共识率 ${ch.consensusRate ?? "—"}%）　分歧 ${ch.disputeCount}　行动项 ${ch.actionCount}${sev}`);
    if (stats.followUp) {
      const fu = stats.followUp;
      console.log(`  复审核销  已解决 ${fu.resolved} · 部分解决 ${fu.partial} · 未解决 ${fu.unresolved}（解决率 ${fu.resolutionRate ?? "—"}%）`);
    }
  } else {
    console.log(yellow("  主席未按约定输出结构化结果，共识度统计不可用（报告正文不受影响）"));
  }
  const lint = result.meta?.lint;
  if (lint) {
    if (lint.findings.length) {
      const preview = lint.findings.slice(0, 2).map((f) => f.message).join("；");
      console.log(dim(`  机器检查  ${lint.findings.length} 条提示：${preview}${lint.findings.length > 2 ? " …" : ""}`));
    } else {
      console.log(dim("  机器检查  未发现结构性提示"));
    }
  }
  const cost = result.meta?.cost;
  if (cost) {
    const saved = cost.saved > 0 ? `（缓存/复用节省 ≈ ${formatCost(cost.saved, cost.currency)}）` : "";
    const unknown = cost.unknownModels && cost.unknownModels.length ? `　未计价模型：${cost.unknownModels.join("、")}` : "";
    console.log(dim(`  费用估算  ≈ ${formatCost(cost.total, cost.currency)}${saved}${unknown}　* 按参考价估算，以实际账单为准`));
  }
  if (result.meta?.cache && result.meta.cache.hits) {
    console.log(dim(`  缓存命中  ${result.meta.cache.hits} 次`));
  }
}

function resolveCustomPrompt(flags) {
  const parts = [];
  if (flags["prompt-file"] !== undefined) {
    const file = path.resolve(String(flags["prompt-file"]));
    try {
      parts.push(fs.readFileSync(file, "utf8").trim());
    } catch (err) {
      throw new UsageError(`读取提示词文件失败：${flags["prompt-file"]}（${err.code || err.message}）`);
    }
  }
  if (flags.prompt !== undefined) parts.push(String(flags.prompt).trim());
  const merged = parts.filter(Boolean).join("\n");
  if (merged.length > 8000) throw new UsageError("自定义提示词过长（上限 8000 字）");
  return merged;
}

async function cmdReview(args) {
  const { flags, positionals } = parseFlags(args, REVIEW_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const docArg = positionals[0];
  if (positionals.length > 1) throw new UsageError("一次只能评审一个文档，请把多个文件分别运行");
  if (!docArg && !(flags.image && flags.image.length)) {
    throw new UsageError("请提供要评审的文档路径或至少一张 --image 图片，例如：pingshentuan review 我的方案.md");
  }

  const overrides = { only: [], chair: flags.chair || null, options: {} };
  if (flags.only) {
    overrides.only = flags.only
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (flags.rounds !== undefined) {
    const rounds = Number(flags.rounds);
    if (![1, 2].includes(rounds)) throw new UsageError("--rounds 只能是 1 或 2");
    overrides.options.rounds = rounds;
  }
  if (flags.template !== undefined) {
    const templateKey = String(flags.template).trim().toLowerCase();
    if (!DOC_TEMPLATES[templateKey]) {
      throw new UsageError(`未知的评审模板：${flags.template}（可选：${Object.keys(DOC_TEMPLATES).join(", ")}）`);
    }
    overrides.options.template = templateKey;
  }
  if (flags.focus !== undefined) {
    try {
      overrides.options.focus = normalizeFocus(flags.focus);
    } catch (err) {
      throw new UsageError(err.message);
    }
  }
  if (flags.lang !== undefined) {
    const lang = String(flags.lang).trim().toLowerCase();
    if (!["zh", "en"].includes(lang)) throw new UsageError("--lang 只能是 zh 或 en");
    overrides.options.lang = lang;
  }
  if (flags["no-cache"]) overrides.options.cache = false;
  if (flags["no-html"]) overrides.options.html = false;
  if (flags["no-docx"]) overrides.options.docx = false;
  if (flags["no-lint"]) overrides.options.lint = false;
  if (flags.budget !== undefined) {
    const budget = Number(flags.budget);
    if (!Number.isFinite(budget) || budget < 0) throw new UsageError("--budget 必须是非负数字");
    overrides.options.budget = budget;
  }
  const cliCustomPrompt = resolveCustomPrompt(flags);
  if (cliCustomPrompt) overrides.options.customPrompt = cliCustomPrompt;

  if (!flags.demo) loadDotEnv(path.resolve(flags.env || ".env"));
  const config = flags.demo ? demoConfig({ lang: overrides.options.lang || "zh" }) : loadConfig(path.resolve(flags.config || CONFIG_FILENAME));

  let selection;
  try {
    selection = selectAgents(config, overrides);
  } catch (err) {
    if (err instanceof CouncilError) throw new UsageError(err.message);
    throw err;
  }
  const { reviewers, chairman } = selection;
  const effectiveOptions = { ...config.options, ...overrides.options };

  let input;
  try {
    input = await loadReviewInput({
      docPath: docArg || undefined,
      images: flags.image || [],
      docxImages: Boolean(flags["docx-images"]),
      cwd: process.cwd(),
      maxImages: effectiveOptions.maxImages,
      maxImageBytes: effectiveOptions.maxImageBytes,
    });
  } catch (err) {
    if (err instanceof InputError) throw new UsageError(err.message);
    throw err;
  }
  for (const warning of input.warnings) console.log(yellow(`  ! ${warning}`));
  if (!input.docText.trim() && !input.images.length) throw new UsageError(`文档内容为空：${docArg}`);
  const docText = input.docText;
  const docName = input.docName;
  const images = input.images;
  const srcLabel = docArg
    ? `${docArg}（${docText.length.toLocaleString()} 字${images.length ? ` + ${images.length} 张图片` : ""}）`
    : `图片输入（${images.map((im) => im.name).join("、")}）`;

  const rounds = Number(effectiveOptions.rounds);
  const title = extractTitle(docText, docName);
  const calls = (rounds >= 2 && reviewers.length >= 2 ? reviewers.length * 2 : reviewers.length) + 1;
  const outRoot = flags.out ? path.resolve(flags.out) : flags["dry-run"] ? dataPaths().reports : ensureDataHome().reports;

  if (flags["dry-run"]) {
    console.log(bold(`评审团 v${VERSION} · 评审计划（--dry-run，不会调用任何模型）`));
    console.log(`文档：${srcLabel}`);
    console.log(`标题：《${title}》`);
    console.log(`评审：${reviewers.map((r) => `${r.name} ${dim(`[${r.model}]`)}`).join("、")}`);
    console.log(`主席：${chairman.name} ${dim(`[${chairman.model}]`)}`);
    console.log(`轮次：${rounds === 2 ? "2（独立评审 → 交叉质疑 → 主席汇总）" : "1（独立评审 → 主席汇总）"}`);
    console.log(`模板：${effectiveOptions.template}　关注维度：${effectiveOptions.focus && effectiveOptions.focus.length ? effectiveOptions.focus.join(", ") : "（默认）"}　语言：${effectiveOptions.lang}`);
    if (effectiveOptions.customPrompt) {
      const cp = String(effectiveOptions.customPrompt);
      console.log(`自定义提示词：${cp.slice(0, 60)}${cp.length > 60 ? "…" : ""}（${cp.length} 字）`);
    }
    if (flags["follow-up"]) console.log(`复审：上轮报告 ${flags["follow-up"]}`);
    if (flags.resume) console.log(`续跑：复用目录 ${flags.resume}`);
    console.log(`输出目录：${flags.resume ? path.resolve(flags.resume) : path.join(outRoot, `${slugify(docName)}-<时间戳>`)}`);
    console.log(`估算调用次数：${calls}${flags.demo ? "（演示模式：本地模拟，不联网）" : ""}`);
    const est = estimateCost({
      reviewers,
      chairman,
      inputChars: docText.length,
      maxTokens: Number(effectiveOptions.maxTokens) || 4096,
      rounds,
      pricing: effectiveOptions.pricing,
      currency: effectiveOptions.currency,
    });
    console.log(
      `预估费用上限：≈ ${formatCost(est.total, est.currency)}（${est.note}${est.unknownModels.length ? `；未计价模型：${est.unknownModels.join("、")}` : ""}）${effectiveOptions.budget !== null && effectiveOptions.budget !== undefined ? `　预算：${formatCost(effectiveOptions.budget, est.currency)}` : ""}`
    );
    console.log("");
    console.log(bold("第一条评审提示词预览："));
    let previewBrief = "";
    try {
      previewBrief = buildBrief({ lang: effectiveOptions.lang, template: effectiveOptions.template, focus: effectiveOptions.focus });
    } catch {
      previewBrief = "";
    }
    const previewDoc = docText.trim()
      ? docText.slice(0, 1500) + (docText.length > 1500 ? "\n…（已截断预览）" : "")
      : images.length
        ? effectiveOptions.lang === "en"
          ? "(No body text. Review the attached image(s).)"
          : "（本次评审没有正文文本，请评审随附的图片材料。）"
        : "";
    const preview = buildMessages({
      stage: "review",
      lang: effectiveOptions.lang,
      title,
      document: previewDoc,
      brief: previewBrief,
      customPrompt: effectiveOptions.customPrompt || "",
    })[1].content;
    console.log(dim(preview.split("\n").map((line) => `  │ ${line}`).join("\n")));
    if (images.length) console.log(dim(`  （已附加 ${images.length} 张图片作为多模态输入；文本预览不包含图片）`));
    return 0;
  }

  console.log(`${bold(`评审团 v${VERSION}`)}${flags.demo ? yellow(" · 演示模式（本地模拟，不调用真实 API）") : ""}`);
  console.log(`文档：${srcLabel}　标题：《${title}》`);
  console.log(`评审：${reviewers.map((r) => r.name).join("、")}　主席：${chairman.name}　轮次：${rounds}　语言：${effectiveOptions.lang}`);
  console.log("");

  const onEvent = (event) => {
    if (event.type === "stage") {
      console.log(bold(event.message));
    } else if (event.type === "warn") {
      console.log(yellow(`  ! ${event.message}`));
    } else if (event.type === "result") {
      const label = `${event.name} ${dim(`(${event.model})`)}`;
      if (event.ok && event.skipped) {
        console.log(`  ${cyan("↺")} ${label} · ${dim("已复用")}`);
      } else if (event.ok && event.cached) {
        console.log(`  ${green("✓")} ${label} · ${formatMs(event.durationMs)} ${dim("（缓存）")}`);
      } else if (event.ok) {
        console.log(`  ${green("✓")} ${label} · ${formatMs(event.durationMs)}`);
      } else {
        console.log(`  ${red("✗")} ${label} · ${formatMs(event.durationMs)}`);
        console.log(dim(`      ${String(event.error).split("\n")[0]}`));
      }
    }
  };

  const result = await runCouncil({
    docText,
    docName,
    images,
    config,
    overrides,
    outRoot,
    env: process.env,
    onEvent,
    followUpTarget: flags["follow-up"] || null,
    resumeDir: flags.resume || null,
  });

  if (result.demo) {
    console.log(yellow("\n演示模式：以上评审意见由本地模拟模型生成，未调用任何真实 API。"));
  }
  const failed = result.meta.stages.reviews.filter((r) => r.status !== "ok").length;
  if (failed) {
    console.log(yellow(`注意：${failed} 个评审调用失败，最终报告基于其余 ${result.okReviews}/${result.totalReviewers} 个评审生成（详见 meta.json）。`));
  }
  printStatsSummary(result);

  console.log(`\n${green("报告已生成：")}${result.finalPath}`);
  if (result.htmlPath) console.log(`  ├─ ${bold("report.html")}       可视化报告（浏览器打开）`);
  if (result.docxPath) console.log(`  ├─ ${bold("final-review.docx")} Word 文档`);
  console.log(dim("  ├─ final-review.md     合并评审意见"));
  if (result.meta.lint) console.log(dim("  ├─ lint.md             本地规则检查"));
  console.log(dim("  ├─ reviews/            各评审独立输出"));
  if (rounds >= 2 && result.okReviews >= 2) console.log(dim("  ├─ critiques/          交叉质疑输出"));
  if (images.length) console.log(dim("  ├─ inputs/             本次评审的图片输入副本"));
  console.log(dim("  ├─ 00-input.md         本次评审的文档副本"));
  console.log(dim("  └─ meta.json           运行元数据（耗时、用量、状态、共识度统计）"));
  if (result.meta.cache && result.meta.cache.hits) {
    console.log(dim(`  · 本次命中缓存 ${result.meta.cache.hits} 次`));
  }
  return 0;
}

async function cmdCompare(args) {
  const { flags, positionals } = parseFlags(args, COMPARE_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  if (positionals.length < 2) throw new UsageError("请提供两份文档，例如：pingshentuan compare 旧版.md 新版.md");
  if (positionals.length > 2) throw new UsageError("compare 只需要两份文档（先用 --follow-up 做单稿复审）");

  const overrides = { only: [], chair: flags.chair || null, options: {} };
  if (flags.only) {
    overrides.only = flags.only
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (flags.rounds !== undefined) {
    const rounds = Number(flags.rounds);
    if (![1, 2].includes(rounds)) throw new UsageError("--rounds 只能是 1 或 2");
    overrides.options.rounds = rounds;
  }
  if (flags.template !== undefined) {
    const templateKey = String(flags.template).trim().toLowerCase();
    if (!DOC_TEMPLATES[templateKey]) {
      throw new UsageError(`未知的评审模板：${flags.template}（可选：${Object.keys(DOC_TEMPLATES).join(", ")}）`);
    }
    overrides.options.template = templateKey;
  }
  if (flags.focus !== undefined) {
    try {
      overrides.options.focus = normalizeFocus(flags.focus);
    } catch (err) {
      throw new UsageError(err.message);
    }
  }
  if (flags.lang !== undefined) {
    const lang = String(flags.lang).trim().toLowerCase();
    if (!["zh", "en"].includes(lang)) throw new UsageError("--lang 只能是 zh 或 en");
    overrides.options.lang = lang;
  }
  if (flags["no-cache"]) overrides.options.cache = false;
  if (flags["no-html"]) overrides.options.html = false;
  if (flags["no-docx"]) overrides.options.docx = false;
  const comparePrompt = resolveCustomPrompt(flags);
  if (comparePrompt) overrides.options.customPrompt = comparePrompt;

  if (!flags.demo) loadDotEnv(path.resolve(flags.env || ".env"));
  const config = flags.demo ? demoConfig({ lang: overrides.options.lang || "zh" }) : loadConfig(path.resolve(flags.config || CONFIG_FILENAME));

  let selection;
  try {
    selection = selectAgents(config, overrides);
  } catch (err) {
    if (err instanceof CouncilError) throw new UsageError(err.message);
    throw err;
  }
  const effectiveOptions = { ...config.options, ...overrides.options };

  const load = async (arg) => {
    try {
      return await loadReviewInput({
        docPath: arg,
        cwd: process.cwd(),
        maxImages: effectiveOptions.maxImages,
        maxImageBytes: effectiveOptions.maxImageBytes,
      });
    } catch (err) {
      if (err instanceof InputError) throw new UsageError(err.message);
      throw err;
    }
  };
  const inputA = await load(positionals[0]);
  const inputB = await load(positionals[1]);
  if (!inputA.docText.trim() && !inputA.images.length) throw new UsageError(`文档内容为空：${positionals[0]}`);
  if (!inputB.docText.trim() && !inputB.images.length) throw new UsageError(`文档内容为空：${positionals[1]}`);

  const outRoot = flags.out ? path.resolve(flags.out) : ensureDataHome().reports;
  console.log(`${bold(`评审团对比 v${VERSION}`)}${flags.demo ? yellow(" · 演示模式（本地模拟，不调用真实 API）") : ""}`);
  console.log(`A：${positionals[0]}（${inputA.docText.length.toLocaleString()} 字）　B：${positionals[1]}（${inputB.docText.length.toLocaleString()} 字）`);
  console.log(`评审：${selection.reviewers.map((r) => r.name).join("、")}　主席：${selection.chairman.name}　轮次：${Number(effectiveOptions.rounds)}　语言：${effectiveOptions.lang}`);
  console.log("");

  const onEvent = (event) => {
    const docPrefix = event.doc ? dim(`[${event.doc}] `) : "";
    if (event.type === "stage") {
      console.log(docPrefix + bold(event.message));
    } else if (event.type === "warn") {
      console.log(yellow(`  ! ${event.message}`));
    } else if (event.type === "result") {
      const label = `${event.name} ${dim(`(${event.model})`)}`;
      if (event.ok && event.skipped) console.log(`  ${cyan("↺")} ${docPrefix}${label} · ${dim("已复用")}`);
      else if (event.ok && event.cached) console.log(`  ${green("✓")} ${docPrefix}${label} · ${formatMs(event.durationMs)} ${dim("（缓存）")}`);
      else if (event.ok) console.log(`  ${green("✓")} ${docPrefix}${label} · ${formatMs(event.durationMs)}`);
      else {
        console.log(`  ${red("✗")} ${docPrefix}${label} · ${formatMs(event.durationMs)}`);
        console.log(dim(`      ${String(event.error).split("\n")[0]}`));
      }
    }
  };

  const result = await runCompare({ inputA, inputB, config, overrides, outRoot, env: process.env, onEvent });
  const a = result.data.a;
  const b = result.data.b;
  console.log("");
  console.log(bold("双稿对比速览"));
  console.log(`  A《${a.title}》 ${a.summary.verdict}　问题 ${a.summary.issues}（P0/P1/P2 ${a.summary.severity}）　共识 ${a.summary.consensus}　行动项 ${a.summary.actions}　费用 ${a.summary.cost}`);
  console.log(`  B《${b.title}》 ${b.summary.verdict}　问题 ${b.summary.issues}（P0/P1/P2 ${b.summary.severity}）　共识 ${b.summary.consensus}　行动项 ${b.summary.actions}　费用 ${b.summary.cost}`);
  if (result.winnerLine) {
    console.log(`  ${bold(result.winnerLine.replace(/\*\*/g, ""))}`);
  } else if (result.data.synthesis.status === "failed") {
    console.log(yellow("  综合对比生成失败（仅输出客观指标对比）"));
  }
  if (result.data.demo) console.log(yellow("  演示模式：对比内容由本地模拟模型生成，未调用真实 API。"));
  console.log(`\n${green("对比报告已生成：")}${result.comparePath}`);
  console.log(dim("  ├─ compare.md / compare.json   对比结论与结构化数据"));
  console.log(dim(`  ├─ a/${a.run}/     A 的完整评审（report.html / final-review.docx / final-review.md）`));
  console.log(dim(`  └─ b/${b.run}/     B 的完整评审`));
  return 0;
}

async function cmdExport(args) {
  const { flags, positionals } = parseFlags(args, EXPORT_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const target = positionals[0];
  if (!target) throw new UsageError("请提供报告目录，例如：pingshentuan export reports/我的方案-20261216-183000 --format docx");
  const format = String(flags.format || "docx").trim().toLowerCase();
  if (!EXPORT_FORMATS.includes(format)) throw new UsageError(`--format 只能是 ${EXPORT_FORMATS.join(" / ")}`);
  const resolved = path.resolve(target);
  let info;
  try {
    info = exportReport(resolved, { format });
  } catch (err) {
    throw new UsageError(err.message);
  }
  let runDir = resolved;
  try {
    if (fs.statSync(resolved).isFile()) runDir = path.dirname(resolved);
  } catch {
    // keep resolved
  }
  const defaultPath = path.join(runDir, info.defaultFile);
  const outFile = flags.out ? path.resolve(flags.out) : defaultPath;
  if (outFile !== defaultPath) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, info.data);
  }
  console.log(`${green("已导出：")}${outFile}（${info.data.length.toLocaleString()} 字节）`);
  return 0;
}

async function cmdHistory(args) {
  const { flags } = parseFlags(args, HISTORY_SPEC);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const outRoot = flags.out ? path.resolve(flags.out) : dataPaths().reports;
  const { exists, runs } = listReportRuns(outRoot);
  const kw = flags.search ? String(flags.search).trim().toLowerCase() : "";
  let list = runs;
  if (kw) list = list.filter((r) => `${r.title} ${r.run}`.toLowerCase().includes(kw));
  let limit = 20;
  if (flags.limit !== undefined) {
    limit = Number(flags.limit);
    if (!Number.isInteger(limit) || limit <= 0) throw new UsageError("--limit 必须是正整数");
  }
  const rows = list.slice(0, limit).map((r) => ({
    run: r.run,
    title: r.title,
    startedAt: r.startedAt,
    verdict: r.verdict,
    followUp: r.followUp,
    demo: r.demo,
    hasHtml: r.hasHtml,
    dir: r.dir,
  }));
  if (flags.json) {
    console.log(JSON.stringify(rows, null, 2));
    return 0;
  }
  if (!exists) {
    console.log(dim(`还没有报告目录：${outRoot}（运行一次 pingshentuan review 后自动创建）`));
    return 0;
  }
  if (!rows.length) {
    console.log(dim(kw ? `没有匹配「${flags.search}」的报告` : "还没有报告"));
    return 0;
  }
  console.log(bold(`评审历史（${outRoot}，共 ${list.length} 份${rows.length < list.length ? `，显示前 ${rows.length} 份` : ""}）`));
  rows.forEach((row, i) => {
    const tags = [row.verdict ? `verdict=${row.verdict}` : "", row.followUp ? "复审" : "", row.demo ? "demo" : ""].filter(Boolean).join(" ");
    const date = row.startedAt ? new Date(row.startedAt).toLocaleString("zh-CN", { hour12: false }) : "";
    console.log(`  ${String(i + 1).padStart(2, " ")}. ${dim(date)}  ${bold(row.run)}  《${row.title || "?"}》${tags ? `  ${dim(tags)}` : ""}`);
  });
  console.log(dim("\n查看：打开对应目录的 report.html；导出：pingshentuan export <报告目录> --format docx|md|html"));
  return 0;
}

export async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return 0;
  }
  if (command === "--version" || command === "-v" || command === "version") {
    console.log(VERSION);
    return 0;
  }
  try {
    switch (command) {
      case "init":
        return await cmdInit(rest);
      case "setup":
        return await cmdSetup(rest);
      case "agent":
        return await cmdAgent(rest);
      case "models":
        return await cmdModels(rest);
      case "doctor":
        return await cmdDoctor(rest);
      case "mcp":
        return await cmdMcp(rest);
      case "serve":
      case "ui":
        return await cmdServe(rest);
      case "compare":
        return await cmdCompare(rest);
      case "export":
        return await cmdExport(rest);
      case "history":
        return await cmdHistory(rest);
      case "review":
        return await cmdReview(rest);
      default:
        console.error(`未知命令：${command}\n`);
        printHelp();
        return 2;
    }
  } catch (err) {
    if (err instanceof UsageError || err instanceof ConfigError) {
      console.error(red("错误：") + err.message);
      return 2;
    }
    if (err instanceof CouncilError || err instanceof ProviderError) {
      console.error(red("错误：") + err.message);
      return 1;
    }
    throw err;
  }
}
