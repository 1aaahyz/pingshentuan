import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { chatCompletion } from "./providers.js";
import { buildMessages } from "./prompts.js";
import { loadPromptOverrides } from "./config.js";
import { buildBrief, normalizeFocus } from "./templates.js";
import { parseStructured, stripStructuredBlock, stripGeneratedHeader } from "./parse.js";
import { formatChecklist, loadPreviousReport } from "./followup.js";
import { computeStats } from "./stats.js";
import { renderReportHtml } from "./html.js";
import { exportDocx } from "./docx.js";
import { IMAGE_EXT_BY_MIME } from "./input.js";
import { computeCost, formatCost } from "./pricing.js";
import { renderLintMarkdown, runLint } from "./lint.js";
import { dataPaths, ensureDataHome } from "./paths.js";
import { VERSION, mapPool, slugify, timestamp } from "./utils.js";

export class CouncilError extends Error {
  constructor(message) {
    super(message);
    this.name = "CouncilError";
  }
}

const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ZERO_USAGE = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
const MAX_REASONING_CHARS = 20000;

// 统一的「思考过程」裁剪：保留前 2 万字，避免超长推理撑爆 meta / 任务记录
function clipReasoning(text, limit = MAX_REASONING_CHARS) {
  if (!text) return null;
  const s = String(text).trim();
  if (!s) return null;
  return s.length > limit ? `${s.slice(0, limit)}\n…（思考过程过长，已截断）` : s;
}

export function extractTitle(docText, fallback = "未命名文档") {
  const lines = String(docText).split(/\r?\n/);
  for (const line of lines) {
    const m = /^\s*#{1,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (m && m[1].trim()) return m[1].trim();
  }
  for (const line of lines) {
    const t = line.trim();
    if (t && !t.startsWith("-") && !t.startsWith(">")) return t.slice(0, 40);
  }
  return fallback;
}

export function selectAgents(config, { only = [], chair = null } = {}) {
  let reviewers = [...config.reviewers];
  if (only && only.length) {
    const picked = [];
    for (const rawName of only) {
      const name = String(rawName).trim();
      if (!name) continue;
      const found = config.reviewers.find((r) => r.name.toLowerCase() === name.toLowerCase());
      if (!found) {
        throw new CouncilError(
          `--only 指定的评审不存在：${name}（可选：${config.reviewers.map((r) => r.name).join("、")}）`
        );
      }
      if (!picked.includes(found)) picked.push(found);
    }
    if (!picked.length) throw new CouncilError("--only 至少需要指定一个评审");
    reviewers = picked;
  }

  const configuredChair = config.chairman;
  let chairman = configuredChair;
  if (chair) {
    const name = String(chair).trim();
    const inActive = reviewers.find((r) => r.name.toLowerCase() === name.toLowerCase());
    const inAll = config.reviewers.find((r) => r.name.toLowerCase() === name.toLowerCase());
    if (inActive) chairman = inActive;
    else if (inAll) chairman = inAll;
    else if (configuredChair && configuredChair.name.toLowerCase() === name.toLowerCase()) chairman = configuredChair;
    else {
      const choices = [...config.reviewers.map((r) => r.name)];
      if (configuredChair && !choices.includes(configuredChair.name)) choices.push(configuredChair.name);
      throw new CouncilError(`--chair 指定的主席不存在：${name}（可选：${choices.join("、")}）`);
    }
  } else if (config.reviewers.includes(configuredChair) && !reviewers.includes(configuredChair)) {
    // 配置的主席被 --only 过滤掉了：退回到当前第一位评审
    chairman = reviewers[0];
  }

  return { reviewers, chairman };
}

export function splitDocument(docText, maxChars) {
  const limit = Math.max(20, Number(maxChars) || 20);
  const text = String(docText ?? "");
  if (text.length <= limit) return [{ title: "", text }];

  const rawLines = text.split(/\r?\n/);
  const sections = [];
  let cur = { title: "", lines: [] };
  for (const line of rawLines) {
    const m = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m && cur.lines.length) {
      sections.push(cur);
      cur = { title: m[2].trim(), lines: [line] };
    } else {
      if (!cur.title && m) cur.title = m[2].trim();
      cur.lines.push(line);
    }
  }
  if (cur.lines.length) sections.push(cur);

  const pieces = [];
  for (const section of sections) {
    const secText = section.lines.join("\n");
    if (secText.length <= limit) {
      pieces.push({ title: section.title, text: secText });
      continue;
    }
    let buf = "";
    for (const line of section.lines) {
      const candidate = buf ? buf + "\n" + line : line;
      if (candidate.length <= limit) {
        buf = candidate;
        continue;
      }
      if (buf) {
        pieces.push({ title: section.title, text: buf });
        buf = "";
      }
      if (line.length <= limit) {
        buf = line;
      } else {
        for (let i = 0; i < line.length; i += limit) {
          pieces.push({ title: section.title, text: line.slice(i, i + limit) });
        }
      }
    }
    if (buf) pieces.push({ title: section.title, text: buf });
  }

  const chunks = [];
  let current = null;
  for (const piece of pieces) {
    if (!piece.text.trim()) continue;
    if (current && current.text.length + 2 + piece.text.length <= limit) {
      current.text += "\n\n" + piece.text;
    } else {
      current = { title: piece.title || `片段 ${chunks.length + 1}`, text: piece.text.trim() };
      chunks.push(current);
    }
  }
  return chunks.map((c) => ({ title: c.title, text: c.text }));
}

export function buildOutline(docText) {
  const headings = [];
  for (const line of String(docText).split(/\r?\n/)) {
    const m = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) headings.push(`${m[1]} ${m[2]}`);
  }
  const body = headings.length ? headings.join("\n") : "（文档无标题结构）";
  return `（文档较长，评审团已分块评审；此处仅提供文档标题大纲，正文略）\n\n${body}`;
}

function safeComment(value) {
  return String(value).replace(/--/g, "—").replace(/[\r\n]+/g, " ");
}

function formatReviews(reviews) {
  return reviews
    .map((r) => `### ${r.agent.name}（${r.agent.model}）\n\n${r.content}`)
    .join("\n\n---\n\n");
}

function formatCritiques(critiques) {
  return critiques
    .map((c) => `### ${c.agent.name}（${c.agent.model}）\n\n${c.content}`)
    .join("\n\n---\n\n");
}

function anonymizePeers(reviews, selfAgent) {
  const others = reviews.filter((r) => r.agent !== selfAgent);
  return others
    .map((r, i) => `### 评审 ${LABELS[i] || `#${i + 1}`}\n\n${r.content}`)
    .join("\n\n---\n\n");
}

function addUsage(total, usage) {
  if (!usage) return total;
  return {
    promptTokens: total.promptTokens + (usage.promptTokens || 0),
    completionTokens: total.completionTokens + (usage.completionTokens || 0),
    totalTokens: total.totalTokens + (usage.totalTokens || 0),
  };
}

export async function runCouncil({
  docText,
  docName,
  config,
  overrides = {},
  outRoot = null,
  env = process.env,
  fetchImpl,
  cwd = process.cwd(),
  onEvent = () => {},
  followUpTarget = null,
  resumeDir = null,
  images = [],
}) {
  const startedAt = new Date();
  const docSha = crypto.createHash("sha256").update(docText).digest("hex");

  // ---- resume metadata peek (before option resolution, so rounds can be inherited) ----
  let existingMeta = null;
  let runDir = null;
  const optionOverrides = { ...(overrides.options || {}) };
  if (resumeDir) {
    runDir = path.resolve(cwd, resumeDir);
    let metaText;
    try {
      metaText = await fs.readFile(path.join(runDir, "meta.json"), "utf8");
    } catch {
      throw new CouncilError(`--resume 目录中缺少 meta.json：${runDir}`);
    }
    try {
      existingMeta = JSON.parse(metaText);
    } catch {
      throw new CouncilError(`--resume 的 meta.json 无法解析：${runDir}`);
    }
    const prevSha = existingMeta?.document?.sha256;
    if (prevSha && prevSha !== docSha) {
      throw new CouncilError("--resume 的文档与上次运行的文档不一致（sha256 不同），请确认传入的是同一份文档");
    }
    if (!followUpTarget && existingMeta?.followUp?.from) followUpTarget = existingMeta.followUp.from;
    if (optionOverrides.rounds === undefined && existingMeta?.options?.rounds) {
      optionOverrides.rounds = existingMeta.options.rounds;
    }
    if ((!Array.isArray(images) || images.length === 0) && Array.isArray(existingMeta?.document?.images) && existingMeta.document.images.length) {
      const reloaded = [];
      for (const mi of existingMeta.document.images) {
        try {
          const buf = await fs.readFile(path.join(runDir, ...String(mi.file).split("/")));
          reloaded.push({ name: mi.name, mimeType: mi.mimeType, sha256: mi.sha256, dataBase64: buf.toString("base64") });
        } catch {
          // ignore missing input copies
        }
      }
      if (reloaded.length) images = reloaded;
    }
  }

  const { reviewers, chairman } = selectAgents(config, overrides);
  const options = { ...config.options, ...optionOverrides };
  const rounds = Number(options.rounds);
  if (![1, 2].includes(rounds)) throw new CouncilError("rounds 只能是 1 或 2");
  const lang = options.lang === "en" ? "en" : "zh";
  const demo = Boolean(config.demo);
  const promptOverrides = loadPromptOverrides(config);
  const templateKey = String(options.template || "general");
  let brief;
  try {
    brief = buildBrief({ lang, template: templateKey, focus: options.focus });
  } catch (err) {
    throw new CouncilError(err.message);
  }
  const htmlEnabled = options.html !== false;
  const docxEnabled = options.docx !== false;
  const lintEnabled = options.lint !== false;
  const budget = options.budget === null || options.budget === undefined ? null : Number(options.budget);
  if (budget !== null && (!Number.isFinite(budget) || budget < 0)) throw new CouncilError("budget 必须是非负数字");
  const customPrompt = options.customPrompt === undefined || options.customPrompt === null ? "" : String(options.customPrompt).trim();
  if (customPrompt.length > 8000) throw new CouncilError("自定义提示词过长（上限 8000 字）");

  // ---- follow-up previous report ----
  let followUp = null;
  if (followUpTarget) {
    let previous;
    try {
      previous = loadPreviousReport(path.resolve(cwd, followUpTarget));
    } catch (err) {
      throw new CouncilError(err.message);
    }
    if (runDir && path.resolve(previous.dir) === runDir) {
      throw new CouncilError("不能把本次运行自己的目录作为 --follow-up 的上轮报告");
    }
    followUp = previous;
  }
  const checklistText = followUp ? formatChecklist(followUp.checklist, followUp.finalText, lang) : "";

  // ---- multimodal image inputs ----
  const maxImages = Number(options.maxImages) > 0 ? Number(options.maxImages) : 6;
  if (Array.isArray(images) && images.length > maxImages) {
    throw new CouncilError(`图片数量超过上限 ${maxImages} 张`);
  }
  const inputImages = (Array.isArray(images) ? images : []).map((img, i) => {
    if (!img || typeof img !== "object" || typeof img.dataBase64 !== "string" || !img.dataBase64) {
      throw new CouncilError("images 中的每一项都需要 mimeType 与 dataBase64");
    }
    const buffer = Buffer.from(img.dataBase64, "base64");
    return {
      name: String(img.name || `image-${i + 1}`),
      mimeType: String(img.mimeType || "image/png"),
      bytes: buffer.length,
      sha256: img.sha256 || crypto.createHash("sha256").update(buffer).digest("hex"),
      dataBase64: img.dataBase64,
    };
  });
  const hasImages = inputImages.length > 0;

  // ---- long document handling: split (map) or truncate ----
  let effectiveDoc = docText;
  let truncated = false;
  let chunked = false;
  let chunks = [];
  if (options.maxInputChars && docText.length > options.maxInputChars) {
    if (options.chunkLongDocs && !followUp) {
      chunks = splitDocument(docText, options.maxInputChars);
      chunked = chunks.length > 1;
    }
    if (chunked) {
      onEvent({ type: "warn", message: `文档较长（${docText.length} 字），已按标题拆成 ${chunks.length} 块分别评审` });
    } else {
      effectiveDoc = docText.slice(0, options.maxInputChars);
      truncated = true;
      onEvent({
        type: "warn",
        message: `文档较长（${docText.length} 字），已按 maxInputChars=${options.maxInputChars} 截断后发送`,
      });
    }
  }
  const promptText = effectiveDoc.trim()
    ? effectiveDoc
    : hasImages
      ? lang === "en"
        ? "(No body text was provided. Review the attached image(s).)"
        : "（本次评审没有正文文本，请评审随附的图片材料。）"
      : effectiveDoc;
  const promptDoc = chunked ? buildOutline(docText) : promptText;
  const title = extractTitle(docText, docName);
  const slug = slugify(docName, "doc");
  const resolvedOutRoot = outRoot ? path.resolve(cwd, outRoot) : ensureDataHome().reports;
  if (!runDir) {
    const baseName = `${slug}-${timestamp(startedAt)}`;
    runDir = path.resolve(resolvedOutRoot, baseName);
    let suffix = 2;
    for (;;) {
      try {
        await fs.stat(runDir);
      } catch {
        break;
      }
      runDir = path.resolve(resolvedOutRoot, `${baseName}-${suffix}`);
      suffix += 1;
    }
  }

  await fs.mkdir(path.join(runDir, "reviews"), { recursive: true });
  const imageMeta = [];
  if (hasImages) {
    await fs.mkdir(path.join(runDir, "inputs"), { recursive: true });
    for (let i = 0; i < inputImages.length; i++) {
      const img = inputImages[i];
      const ext = IMAGE_EXT_BY_MIME[img.mimeType] || ".png";
      const base = slugify(img.name, `image-${i + 1}`) || `image-${i + 1}`;
      const fileRel = `inputs/${i + 1}-${base}${ext}`;
      await fs.writeFile(path.join(runDir, ...fileRel.split("/")), Buffer.from(img.dataBase64, "base64"));
      imageMeta.push({ name: img.name, mimeType: img.mimeType, bytes: img.bytes, sha256: img.sha256, file: fileRel });
    }
  }
  const inputCopy = docText.trim()
    ? docText
    : hasImages
      ? lang === "en"
        ? `(Image-only input, no body text)\n\nAttached images:\n${inputImages.map((im) => `- ${im.name} (${im.mimeType}, ${im.bytes} bytes)`).join("\n")}`
        : `（图片输入，无正文文本）\n\n附图：\n${inputImages.map((im) => `- ${im.name}（${im.mimeType}，${im.bytes} 字节）`).join("\n")}`
      : docText;
  await fs.writeFile(path.join(runDir, "00-input.md"), inputCopy, "utf8");

  const lint = docText.trim() && lintEnabled ? runLint(docText) : null;
  if (lint) await fs.writeFile(path.join(runDir, "lint.md"), renderLintMarkdown(lint, lang), "utf8");

  const prevReviewEntries = resumeDir && Array.isArray(existingMeta?.stages?.reviews) ? existingMeta.stages.reviews : [];
  const prevCritiqueEntries = resumeDir && Array.isArray(existingMeta?.stages?.critiques) ? existingMeta.stages.critiques : [];
  const prevFinalEntry = resumeDir ? existingMeta?.stages?.final || null : null;
  const prevStats = resumeDir ? existingMeta?.stats || null : null;

  const cacheEnabled = options.cache !== false && !demo;
  const cacheDir = options.cacheDir ? path.resolve(cwd, options.cacheDir) : dataPaths().cache;
  const keyableMessages = (messages) =>
    messages.map((msg) => {
      if (!msg || typeof msg !== "object" || !Array.isArray(msg.content)) return msg;
      return {
        ...msg,
        content: msg.content.map((part) => {
          if (part && part.type === "image_url" && part.image_url && part.image_url.url) {
            return { type: "image_url", hash: crypto.createHash("sha256").update(part.image_url.url).digest("hex") };
          }
          return part;
        }),
      };
    });
  const cacheKeyFor = (agent, messages) =>
    crypto
      .createHash("sha256")
      .update(
        JSON.stringify({
          v: 2,
          baseUrl: agent.baseUrl || "",
          model: agent.model || "",
          messages: keyableMessages(messages),
          temperature: options.temperature ?? 0.3,
          maxTokens: options.maxTokens ?? 4096,
        })
      )
      .digest("hex");

  const imagesFor = (agent) => (hasImages && agent.vision !== false ? inputImages : []);
  const notesFor = (agent) => {
    if (!hasImages || agent.vision !== false) return "";
    const names = inputImages.map((im) => im.name).join(lang === "en" ? ", " : "、");
    return lang === "en"
      ? `【Attached images】This review includes ${inputImages.length} image(s): ${names}. They were not attached for you (vision: false), so review the text only and mention that visual material was not available.`
      : `【附图说明】本次评审附带 ${inputImages.length} 张图片（${names}）。你的配置为不支持视觉（vision: false），因此未发送图片，请仅基于文本评审，并在结论中注明未看到图片。`;
  };

  const meta = {
    tool: "pingshentuan",
    version: VERSION,
    demo,
    startedAt: existingMeta?.startedAt || startedAt.toISOString(),
    finishedAt: null,
    resumedAt: resumeDir ? [...(Array.isArray(existingMeta?.resumedAt) ? existingMeta.resumedAt : []), startedAt.toISOString()] : [],
    document: {
      name: docName,
      title,
      chars: docText.length,
      truncated,
      chunked,
      ...(chunked ? { chunks: chunks.map((c) => ({ title: c.title, chars: c.text.length })) } : {}),
      images: imageMeta,
      sha256: docSha,
    },
    options: {
      rounds,
      temperature: options.temperature,
      maxTokens: options.maxTokens,
      timeoutMs: options.timeoutMs,
      retries: options.retries,
      lang,
      template: templateKey,
      focus: normalizeFocus(options.focus),
      html: htmlEnabled,
      docx: docxEnabled,
      lint: lintEnabled,
      currency: options.currency,
      budget,
      ...(customPrompt ? { customPrompt } : {}),
    },
    chairman: chairman.name,
    followUp: followUp
      ? { from: followUp.dir, previousTitle: followUp.previousTitle || "", checklistCount: followUp.checklist.length }
      : null,
    cache: { enabled: cacheEnabled, hits: 0 },
    lint,
    cost: null,
    stages: { reviews: [], critiques: [], final: null },
    stats: null,
  };
  const metaPath = path.join(runDir, "meta.json");
  const writeMeta = () => fs.writeFile(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");
  await writeMeta();

  const readCache = async (key) => {
    try {
      const cached = JSON.parse(await fs.readFile(path.join(cacheDir, key + ".json"), "utf8"));
      return cached && typeof cached.content === "string" && cached.content ? cached : null;
    } catch {
      return null;
    }
  };
  const writeCache = async (key, value) => {
    try {
      await fs.mkdir(cacheDir, { recursive: true });
      await fs.writeFile(path.join(cacheDir, key + ".json"), JSON.stringify(value), "utf8");
    } catch {
      // caching is best-effort
    }
  };

  const callAgent = async ({ agent, stage, messages, mockMeta = {} }) => {
    const t0 = Date.now();
    const callOptions = { ...options, env, fetchImpl };
    const metaForMock = { stage, lang, title, docText: effectiveDoc, checklist: followUp?.checklist || [], ...mockMeta };
    if (cacheEnabled) {
      const key = cacheKeyFor(agent, messages);
      const cached = await readCache(key);
      if (cached) {
        meta.cache.hits += 1;
        return { ok: true, agent, content: cached.content, usage: cached.usage || { ...ZERO_USAGE }, reasoning: clipReasoning(cached.reasoning), durationMs: Date.now() - t0, cached: true };
      }
      try {
        const result = await chatCompletion({ agent, messages, options: callOptions, meta: metaForMock });
        const reasoning = clipReasoning(result.reasoning);
        await writeCache(key, { content: result.content, usage: result.usage, reasoning: reasoning || undefined, model: agent.model, createdAt: new Date().toISOString() });
        return { ok: true, agent, content: result.content, usage: result.usage, reasoning, durationMs: Date.now() - t0 };
      } catch (err) {
        return { ok: false, agent, error: err?.message || String(err), durationMs: Date.now() - t0 };
      }
    }
    try {
      const result = await chatCompletion({ agent, messages, options: callOptions, meta: metaForMock });
      return { ok: true, agent, content: result.content, usage: result.usage, reasoning: clipReasoning(result.reasoning), durationMs: Date.now() - t0 };
    } catch (err) {
      return { ok: false, agent, error: err?.message || String(err), durationMs: Date.now() - t0 };
    }
  };

  // ① independent review (or follow-up verification)
  const stage1Kind = followUp ? "followup" : "review";
  const stage1Template = followUp ? promptOverrides.followup : promptOverrides.review;
  onEvent({
    type: "stage",
    stage: stage1Kind,
    message: followUp ? `① 复审（逐条核销上轮问题，${reviewers.length} 个模型）` : `① 独立评审（${reviewers.length} 个模型）`,
  });

  const reviewResults = await mapPool(reviewers, options.concurrency, async (agent, index) => {
    const fileRel = `reviews/${index + 1}-${slugify(agent.name, "reviewer")}.md`;
    if (resumeDir) {
      const prev = prevReviewEntries.find((e) => e && e.name === agent.name);
      if (prev && prev.status === "ok" && prev.file) {
        try {
          const content = (await fs.readFile(path.join(runDir, ...String(prev.file).split("/")), "utf8")).trim();
          if (content) {
            const prevReasoning = clipReasoning(prev.reasoning);
            onEvent({ type: "result", stage: stage1Kind, name: agent.name, model: agent.model, ok: true, durationMs: 0, skipped: true, content, reasoning: prevReasoning || undefined });
            return { entry: { ...prev, reused: true }, res: { ok: true, content, reasoning: prevReasoning }, agent };
          }
        } catch {
          // re-run below
        }
      }
    }

    if (!chunked) {
      const messages = buildMessages({
        stage: stage1Kind,
        template: stage1Template,
        lang,
        title,
        document: promptText,
        brief,
        checklist: checklistText,
        images: imagesFor(agent),
        notes: notesFor(agent),
        customPrompt,
      });
      const res = await callAgent({ agent, stage: stage1Kind, messages, mockMeta: { reviewerIndex: index } });
      const entry = {
        name: agent.name,
        model: agent.model,
        status: res.ok ? "ok" : "failed",
        durationMs: res.durationMs,
        usage: res.ok ? res.usage : null,
        file: null,
        error: res.ok ? null : res.error,
        cached: Boolean(res.cached),
        reasoning: res.ok ? clipReasoning(res.reasoning) : null,
      };
      if (res.ok) {
        await fs.writeFile(path.join(runDir, ...fileRel.split("/")), res.content.trim() + "\n", "utf8");
        entry.file = fileRel;
      }
      onEvent({
        type: "result",
        stage: stage1Kind,
        name: agent.name,
        model: agent.model,
        ok: res.ok,
        durationMs: res.durationMs,
        error: entry.error,
        cached: entry.cached,
        content: res.ok ? res.content : undefined,
        reasoning: res.ok && res.reasoning ? clipReasoning(res.reasoning) : undefined,
      });
      return { entry, res, agent };
    }

    // chunked map stage: one review per chunk, then concatenated per reviewer
    const parts = [];
    const reasoningParts = [];
    let usageTotal = { ...ZERO_USAGE };
    let durationMs = 0;
    let failure = null;
    for (let ci = 0; ci < chunks.length; ci++) {
      const chunk = chunks[ci];
      const chunkTitle = chunk.title && chunk.title !== title ? `${title} · ${chunk.title}` : title;
      const messages = buildMessages({
        stage: "review",
        template: promptOverrides.review,
        lang,
        title: chunkTitle,
        document: chunk.text,
        brief,
        images: imagesFor(agent),
        notes: notesFor(agent),
        customPrompt,
      });
      const res = await callAgent({
        agent,
        stage: "review",
        messages,
        mockMeta: { reviewerIndex: index, title: chunkTitle, docText: chunk.text },
      });
      durationMs += res.durationMs;
      if (!res.ok) {
        failure = `第 ${ci + 1}/${chunks.length} 块失败：${String(res.error).split("\n")[0]}`;
        break;
      }
      usageTotal = addUsage(usageTotal, res.usage);
      parts.push(res.content);
      if (res.reasoning) reasoningParts.push(res.reasoning);
    }
    if (failure) {
      const entry = { name: agent.name, model: agent.model, status: "failed", durationMs, usage: null, file: null, error: failure, cached: false, chunks: chunks.length, reasoning: null };
      onEvent({ type: "result", stage: "review", name: agent.name, model: agent.model, ok: false, durationMs, error: failure });
      return { entry, res: { ok: false }, agent };
    }
    const combined = parts
      .map((content, i) => `**〔第 ${i + 1} 部分 · ${chunks[i].title || `片段 ${i + 1}`}〕**\n\n${String(content).trim()}`)
      .join("\n\n---\n\n");
    const combinedReasoning = clipReasoning(reasoningParts.join("\n\n---\n\n"));
    await fs.writeFile(path.join(runDir, ...fileRel.split("/")), combined + "\n", "utf8");
    const entry = { name: agent.name, model: agent.model, status: "ok", durationMs, usage: usageTotal, file: fileRel, error: null, cached: false, chunks: chunks.length, reasoning: combinedReasoning };
    onEvent({ type: "result", stage: "review", name: agent.name, model: agent.model, ok: true, durationMs, error: null, content: combined, reasoning: combinedReasoning || undefined });
    return { entry, res: { ok: true, content: combined, reasoning: combinedReasoning }, agent };
  });

  meta.stages.reviews = reviewResults.map((r) => r.entry);
  const okReviews = reviewResults.filter((r) => r.res.ok).map((r) => ({ agent: r.agent, content: r.res.content }));
  await writeMeta();

  if (!okReviews.length) {
    meta.finishedAt = new Date().toISOString();
    await writeMeta();
    const details = reviewResults.map((r) => `- ${r.agent.name}：${r.entry.error}`).join("\n");
    throw new CouncilError(`全部 ${reviewers.length} 个评审模型均调用失败，运行记录已保留：${runDir}\n${details}`);
  }

  if (budget !== null) {
    const overCost = computeCost({ meta, pricing: options.pricing, currency: options.currency });
    if (overCost.total > budget) {
      meta.cost = overCost;
      meta.finishedAt = new Date().toISOString();
      await writeMeta();
      throw new CouncilError(
        `已超出预算：累计约 ${formatCost(overCost.total, overCost.currency)} > 预算 ${formatCost(budget, overCost.currency)}，已在「独立评审」完成后中止。已完成内容保留：${runDir}`
      );
    }
  }

  // ② anonymous cross-critique
  let okCritiques = [];
  if (rounds >= 2 && okReviews.length >= 2) {
    onEvent({ type: "stage", stage: "critiques", message: "② 交叉质疑（匿名互评）" });
    await fs.mkdir(path.join(runDir, "critiques"), { recursive: true });
    const critiqueResults = await mapPool(okReviews, options.concurrency, async (review) => {
      const agent = review.agent;
      const order = reviewers.indexOf(agent) + 1;
      if (resumeDir) {
        const prev = prevCritiqueEntries.find((e) => e && e.name === agent.name);
        if (prev && prev.status === "ok" && prev.file) {
          try {
            const content = (await fs.readFile(path.join(runDir, ...String(prev.file).split("/")), "utf8")).trim();
            if (content) {
              const prevReasoning = clipReasoning(prev.reasoning);
              onEvent({ type: "result", stage: "critiques", name: agent.name, model: agent.model, ok: true, durationMs: 0, skipped: true, content, reasoning: prevReasoning || undefined });
              return { entry: { ...prev, reused: true }, res: { ok: true, content, reasoning: prevReasoning }, agent };
            }
          } catch {
            // re-run below
          }
        }
      }
      const peerText = anonymizePeers(okReviews, agent);
      const messages = buildMessages({
        stage: "critique",
        template: promptOverrides.critique,
        lang,
        title,
        document: promptDoc,
        reviews: peerText,
        brief,
        images: imagesFor(agent),
        notes: notesFor(agent),
      });
      const res = await callAgent({
        agent,
        stage: "critique",
        messages,
        mockMeta: { reviewerIndex: reviewers.indexOf(agent) },
      });
      const entry = {
        name: agent.name,
        model: agent.model,
        status: res.ok ? "ok" : "failed",
        durationMs: res.durationMs,
        usage: res.ok ? res.usage : null,
        file: null,
        error: res.ok ? null : res.error,
        cached: Boolean(res.cached),
        reasoning: res.ok ? clipReasoning(res.reasoning) : null,
      };
      if (res.ok) {
        const fileRel = `critiques/${order}-${slugify(agent.name, "reviewer")}.md`;
        await fs.writeFile(path.join(runDir, ...fileRel.split("/")), res.content.trim() + "\n", "utf8");
        entry.file = fileRel;
      }
      onEvent({
        type: "result",
        stage: "critiques",
        name: agent.name,
        model: agent.model,
        ok: res.ok,
        durationMs: res.durationMs,
        error: entry.error,
        cached: entry.cached,
        content: res.ok ? res.content : undefined,
        reasoning: res.ok && res.reasoning ? clipReasoning(res.reasoning) : undefined,
      });
      return { entry, res, agent };
    });
    meta.stages.critiques = critiqueResults.map((r) => r.entry);
    okCritiques = critiqueResults.filter((r) => r.res.ok).map((r) => ({ agent: r.agent, content: r.res.content }));
    await writeMeta();
  } else if (rounds >= 2 && okReviews.length < 2) {
    onEvent({ type: "warn", message: "有效评审不足 2 个，跳过交叉质疑环节" });
  }

  if (budget !== null) {
    const overCost = computeCost({ meta, pricing: options.pricing, currency: options.currency });
    if (overCost.total > budget) {
      meta.cost = overCost;
      meta.finishedAt = new Date().toISOString();
      await writeMeta();
      throw new CouncilError(
        `已超出预算：累计约 ${formatCost(overCost.total, overCost.currency)} > 预算 ${formatCost(budget, overCost.currency)}，已在「交叉质疑」完成后中止。已完成内容保留：${runDir}`
      );
    }
  }

  // ③ chairman merge
  const finalStage = followUp ? "chairmanFollowup" : "chairman";
  const chairmanTemplate = followUp ? promptOverrides.chairmanFollowup : promptOverrides.chairman;
  let finalClean = "";
  let finalParsed = null;
  let finalEntry = null;
  let reusedFinal = false;

  if (resumeDir && prevFinalEntry && prevFinalEntry.status === "ok" && prevFinalEntry.file) {
    try {
      const text = await fs.readFile(path.join(runDir, ...String(prevFinalEntry.file).split("/")), "utf8");
      finalClean = stripGeneratedHeader(text);
      finalEntry = { ...prevFinalEntry, reused: true };
      reusedFinal = true;
      onEvent({ type: "stage", stage: "final", message: `③ 主席汇总（${chairman.name}）· 复用已有结果` });
      onEvent({ type: "result", stage: "final", name: chairman.name, model: chairman.model, ok: true, durationMs: 0, skipped: true, content: finalClean, reasoning: clipReasoning(finalEntry.reasoning) || undefined });
    } catch {
      reusedFinal = false;
    }
  }

  if (!reusedFinal) {
    onEvent({ type: "stage", stage: "final", message: `③ 主席汇总（${chairman.name}）` });
    const chairmanMessages = buildMessages({
      stage: finalStage,
      template: chairmanTemplate,
      lang,
      title,
      document: promptDoc,
      reviews: formatReviews(okReviews),
      critiques: okCritiques.length ? formatCritiques(okCritiques) : "",
      brief,
      checklist: checklistText,
      images: imagesFor(chairman),
      notes: notesFor(chairman),
      customPrompt,
    });
    const finalRes = await callAgent({
      agent: chairman,
      stage: finalStage,
      messages: chairmanMessages,
      mockMeta: { reviewerIndex: -1, reviewerNames: okReviews.map((r) => r.agent.name), reviewCount: okReviews.length },
    });
    if (!finalRes.ok) {
      meta.stages.final = {
        name: chairman.name,
        model: chairman.model,
        status: "failed",
        durationMs: finalRes.durationMs,
        usage: null,
        file: null,
        error: finalRes.error,
        reasoning: null,
      };
      meta.finishedAt = new Date().toISOString();
      await writeMeta();
      onEvent({ type: "result", stage: "final", name: chairman.name, model: chairman.model, ok: false, durationMs: finalRes.durationMs, error: finalRes.error });
      throw new CouncilError(`主席模型「${chairman.name}」汇总失败：${finalRes.error}\n各评审原始输出已保留：${runDir}`);
    }
    finalParsed = parseStructured(finalRes.content, { expectKeys: ["issues"] });
    finalClean = finalParsed.ok ? stripStructuredBlock(finalRes.content, finalParsed.raw) : finalRes.content.trim();
    if (!finalClean) finalClean = finalRes.content.trim();

    const generatedAt = new Date().toISOString();
    const headerNote = `<!-- 由 评审团 pingshentuan v${VERSION} 生成 | 文档: ${safeComment(docName)} | 评审: ${safeComment(okReviews.map((r) => r.agent.name).join(", "))} | 主席: ${safeComment(chairman.name)}${followUp ? " | 复审" : ""}${demo ? " | 演示模式（本地模拟输出）" : ""} | 生成时间: ${generatedAt} -->\n\n`;
    await fs.writeFile(path.join(runDir, "final-review.md"), headerNote + finalClean + "\n", "utf8");
    finalEntry = {
      name: chairman.name,
      model: chairman.model,
      status: "ok",
      durationMs: finalRes.durationMs,
      usage: finalRes.usage,
      file: "final-review.md",
      error: null,
      cached: Boolean(finalRes.cached),
      reasoning: clipReasoning(finalRes.reasoning),
    };
    onEvent({
      type: "result",
      stage: "final",
      name: chairman.name,
      model: chairman.model,
      ok: true,
      durationMs: finalRes.durationMs,
      error: null,
      cached: finalEntry.cached,
      content: finalClean,
      reasoning: finalEntry.reasoning || undefined,
    });
  }

  meta.stages.final = finalEntry;
  const stats =
    reusedFinal && prevStats
      ? prevStats
      : computeStats({
          reviews: okReviews.map((r) => ({ name: r.agent.name, content: r.content })),
          chairmanParsed: finalParsed,
          followUpMode: Boolean(followUp),
        });
  meta.stats = stats;
  meta.cost = computeCost({ meta, pricing: options.pricing, currency: options.currency });
  if (budget !== null && meta.cost.total > budget) {
    onEvent({ type: "warn", message: `最终费用估算约 ${formatCost(meta.cost.total, meta.cost.currency)}，超出预算 ${formatCost(budget, meta.cost.currency)}` });
  }
  meta.finishedAt = new Date().toISOString();
  await writeMeta();

  let docxPath = null;
  if (docxEnabled) {
    try {
      const docxBuffer = exportDocx({ title, markdown: finalClean, meta });
      docxPath = path.join(runDir, "final-review.docx");
      await fs.writeFile(docxPath, docxBuffer);
    } catch (err) {
      docxPath = null;
      onEvent({ type: "warn", message: `DOCX 导出失败（不影响评审结果）：${err?.message || err}` });
    }
  }

  let htmlPath = null;
  if (htmlEnabled) {
    try {
      const htmlImages = [];
      let embedBudget = 5 * 1024 * 1024;
      for (const mi of imageMeta) {
        let dataUrl = null;
        if (mi.bytes <= embedBudget) {
          try {
            const buf = await fs.readFile(path.join(runDir, ...String(mi.file).split("/")));
            dataUrl = `data:${mi.mimeType};base64,${buf.toString("base64")}`;
            embedBudget -= mi.bytes;
          } catch {
            dataUrl = null;
          }
        }
        htmlImages.push({ name: mi.name, mimeType: mi.mimeType, bytes: mi.bytes, dataUrl });
      }
      const html = renderReportHtml({
        meta,
        finalMarkdown: finalClean,
        reviews: okReviews.map((r) => ({ name: r.agent.name, model: r.agent.model, content: r.content })),
        critiques: okCritiques.map((c) => ({ name: c.agent.name, model: c.agent.model, content: c.content })),
        stats,
        lang,
        images: htmlImages,
      });
      htmlPath = path.join(runDir, "report.html");
      await fs.writeFile(htmlPath, html, "utf8");
    } catch (err) {
      htmlPath = null;
      onEvent({ type: "warn", message: `HTML 报告生成失败（不影响评审结果）：${err?.message || err}` });
    }
  }

  return {
    runDir,
    finalPath: path.join(runDir, "final-review.md"),
    htmlPath,
    docxPath,
    meta,
    stats,
    cost: meta.cost,
    demo,
    title,
    totalReviewers: reviewers.length,
    okReviews: okReviews.length,
  };
}
