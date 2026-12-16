import fs from "node:fs/promises";
import path from "node:path";
import { chatCompletion } from "./providers.js";
import { runCouncil, selectAgents } from "./council.js";
import { parseStructured, stripStructuredBlock } from "./parse.js";
import { formatCost } from "./pricing.js";
import { dataPaths } from "./paths.js";
import { VERSION, slugify, timestamp } from "./utils.js";

function safeComment(value) {
  return String(value).replace(/--/g, "—").replace(/[\r\n]+/g, " ");
}

function escCell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function issueLines(result) {
  const issues = result.stats?.chairman?.parsed ? result.stats.chairman.issues : [];
  if (!issues.length) return "";
  return issues
    .map((it) => {
      const sev = String(it.severity || "P1").toUpperCase();
      const title = it.title || it.problem || "未命名问题";
      const suggestion = it.suggestion ? ` —— ${it.suggestion}` : "";
      return `- [${sev}] ${title}${suggestion}`;
    })
    .join("\n");
}

function summaryOf(result) {
  const ch = result.stats?.chairman || {};
  const lintCount = result.meta.lint ? result.meta.lint.findings.length : null;
  const cost = result.meta.cost;
  return {
    verdict: ch.parsed ? ch.verdict || "—" : "—",
    issues: ch.parsed ? ch.issueCount : "—",
    consensus: ch.parsed ? `${ch.consensus}/${ch.issueCount}（${ch.consensusRate ?? "—"}%）` : "—",
    disputes: ch.parsed ? ch.disputeCount : "—",
    actions: ch.parsed ? ch.actionCount : "—",
    severity: ch.parsed && ch.bySeverity ? `${ch.bySeverity.P0}/${ch.bySeverity.P1}/${ch.bySeverity.P2}` : "—",
    lint: lintCount === null ? "—" : lintCount,
    cost: cost ? formatCost(cost.total, cost.currency) : "—",
  };
}

function buildCompareMessages({ lang, a, b, customPrompt = "" }) {
  const zh = lang !== "en";
  const customBlock = String(customPrompt || "").trim()
    ? `\n\n${zh ? "【用户附加要求】" : "【User's additional instructions】"}\n${String(customPrompt).trim()}`
    : "";
  const system = zh
    ? "你是多模型评审团的主席。你会看到同一评审团对两份文档（A 与 B）分别给出的评审结果摘要。请以资深主编的口吻对比两份文档：判断哪一版更成熟、更适合进入下一阶段，指出关键差异、共同问题与下一步建议。不要客套，结论必须明确。最后输出一个 json 代码块。"
    : "You are the chairman of a multi-model review council. You will see the council's review results for two documents (A and B). Compare them like a senior editor: say which version is more mature and ready for the next stage, and point out key differences, shared issues and next steps. Be direct. End with a json code block.";
  const user = zh
    ? `【文档 A】${a.title}（${a.chars} 字，文件 ${a.name}）\n主席结论：${a.summary.verdict}　问题数：${a.summary.issues}　P0/P1/P2：${a.summary.severity}　共识：${a.summary.consensus}　行动项：${a.summary.actions}\n主要问题：\n${a.issues || "（无结构化问题）"}\n\n【文档 B】${b.title}（${b.chars} 字，文件 ${b.name}）\n主席结论：${b.summary.verdict}　问题数：${b.summary.issues}　P0/P1/P2：${b.summary.severity}　共识：${b.summary.consensus}　行动项：${b.summary.actions}\n主要问题：\n${b.issues || "（无结构化问题）"}\n\n请严格按以下结构输出：\n\n# 双稿对比结论\n\n## 综合判断\n（哪一版更成熟、更适合进入下一阶段，给出 1–3 条核心理由）\n\n## 关键差异\n- ...\n\n## 共同问题\n- ...\n\n## 下一步建议\n- ...\n\n## 结构化结果（必须输出）\n在回答最后输出一个 json 代码块：\n{"winner":"A|B|tie","confidence":"high|medium|low","reason":"不超过 60 字"}`
    : `【Document A】${a.title} (${a.chars} chars, file ${a.name})\nChairman verdict: ${a.summary.verdict} · issues: ${a.summary.issues} · P0/P1/P2: ${a.summary.severity} · consensus: ${a.summary.consensus} · actions: ${a.summary.actions}\nKey issues:\n${a.issues || "(no structured issues)"}\n\n【Document B】${b.title} (${b.chars} chars, file ${b.name})\nChairman verdict: ${b.summary.verdict} · issues: ${b.summary.issues} · P0/P1/P2: ${b.summary.severity} · consensus: ${b.summary.consensus} · actions: ${b.summary.actions}\nKey issues:\n${b.issues || "(no structured issues)"}\n\nFollow this exact structure:\n\n# Comparison Verdict\n\n## Overall judgement\n(Which version is more mature and ready for the next stage? Give 1–3 reasons.)\n\n## Key differences\n- ...\n\n## Shared issues\n- ...\n\n## Next steps\n- ...\n\n## Structured result (required)\nEnd with a json code block:\n{"winner":"A|B|tie","confidence":"high|medium|low","reason":"within 30 words"}`;
  return [
    { role: "system", content: system },
    { role: "user", content: user + customBlock },
  ];
}

async function ensureUniqueDir(outRoot, baseName) {
  let dir = path.resolve(outRoot, baseName);
  let suffix = 2;
  for (;;) {
    try {
      await fs.stat(dir);
    } catch {
      return dir;
    }
    dir = path.resolve(outRoot, `${baseName}-${suffix}`);
    suffix += 1;
  }
}

export async function runCompare({
  inputA,
  inputB,
  config,
  overrides = {},
  outRoot = null,
  env = process.env,
  cwd = process.cwd(),
  fetchImpl,
  onEvent = () => {},
}) {
  const startedAt = new Date();
  const { chairman } = selectAgents(config, overrides);
  const options = { ...config.options, ...(overrides.options || {}) };
  const lang = options.lang === "en" ? "en" : "zh";
  const demo = Boolean(config.demo);
  const customPrompt = options.customPrompt ? String(options.customPrompt).trim() : "";
  const slug = `${slugify(inputA.docName, "a")}-vs-${slugify(inputB.docName, "b")}`;
  const resolvedOutRoot = outRoot ? path.resolve(cwd, outRoot) : dataPaths().reports;
  const compareDir = await ensureUniqueDir(resolvedOutRoot, `compare-${slug}-${timestamp(startedAt)}`);
  await fs.mkdir(compareDir, { recursive: true });

  onEvent({ type: "stage", stage: "compare", message: `◆ 双稿对比评审：A=${inputA.docName}　B=${inputB.docName}` });

  const runOne = async (label, input) => {
    onEvent({ type: "stage", stage: "compare", message: `── 文档 ${label}：${input.docName} ──` });
    return runCouncil({
      docText: input.docText,
      docName: input.docName,
      images: input.images || [],
      config,
      overrides,
      outRoot: path.join(compareDir, label.toLowerCase()),
      env,
      cwd,
      fetchImpl,
      onEvent: (event) => onEvent({ ...event, doc: label }),
    });
  };

  const resultA = await runOne("A", inputA);
  const resultB = await runOne("B", inputB);

  const a = { title: resultA.title, name: inputA.docName, chars: resultA.meta.document.chars, summary: summaryOf(resultA), issues: issueLines(resultA) };
  const b = { title: resultB.title, name: inputB.docName, chars: resultB.meta.document.chars, summary: summaryOf(resultB), issues: issueLines(resultB) };

  // synthesis by the chairman model
  const ai = { title: resultA.title, name: inputA.docName, chars: a.chars, summary: a.summary, issues: a.issues };
  const bi = { title: resultB.title, name: inputB.docName, chars: b.chars, summary: b.summary, issues: b.issues };
  onEvent({ type: "stage", stage: "compare", message: `◆ 综合对比（${chairman.name}）` });
  const synthesis = { status: "ok", content: "", parsed: null, durationMs: 0, error: null, usage: null };
  const t0 = Date.now();
  try {
    const res = await chatCompletion({
      agent: chairman,
      messages: buildCompareMessages({ lang, a: ai, b: bi, customPrompt }),
      options: { ...options, env, fetchImpl },
      meta: { stage: "compare", lang, title: `${ai.title} vs ${bi.title}`, titleA: ai.title, titleB: bi.title },
    });
    synthesis.durationMs = Date.now() - t0;
    synthesis.usage = res.usage;
    const parsed = parseStructured(res.content, { expectKeys: ["winner"] });
    if (parsed.ok) {
      synthesis.parsed = {
        winner: String(parsed.data.winner || "tie").trim().toLowerCase(),
        confidence: String(parsed.data.confidence || "").trim().toLowerCase(),
        reason: String(parsed.data.reason || "").trim(),
      };
      synthesis.content = stripStructuredBlock(res.content, parsed.raw);
    } else {
      synthesis.content = res.content.trim();
    }
    onEvent({ type: "result", stage: "final", name: chairman.name, model: chairman.model, ok: true, durationMs: synthesis.durationMs, error: null });
  } catch (err) {
    synthesis.durationMs = Date.now() - t0;
    synthesis.status = "failed";
    synthesis.error = err?.message || String(err);
    onEvent({ type: "result", stage: "final", name: chairman.name, model: chairman.model, ok: false, durationMs: synthesis.durationMs, error: synthesis.error });
  }

  const zh = lang !== "en";
  const generatedAt = new Date().toISOString();
  const label = zh
    ? {
        title: "# 双稿对比评审",
        overview: "## 评审指标对比",
        col: "指标",
        issues: (x) => `## ${x} 的主要问题`,
        synth: `## 综合对比结论（${chairman.name}）`,
        synthFailed: "（综合对比生成失败，仅展示客观指标对比）",
        reports: "## 报告位置",
        none: "（无结构化问题）",
        winner: (w) => ({ a: "综合判断：**A 版更好**", b: "综合判断：**B 版更好**", tie: "综合判断：**两版相当**" }[w] || ""),
        confidence: { high: "高", medium: "中", low: "低" },
      }
    : {
        title: "# Two-Draft Comparison",
        overview: "## Metric comparison",
        col: "Metric",
        issues: (x) => `## Key issues — ${x}`,
        synth: `## Comparative verdict (${chairman.name})`,
        synthFailed: "(Comparison synthesis failed; only objective metrics are shown.)",
        reports: "## Report locations",
        none: "(no structured issues)",
        winner: (w) => ({ a: "Verdict: **Version A is stronger**", b: "Verdict: **Version B is stronger**", tie: "Verdict: **On par**" }[w] || ""),
        confidence: { high: "high", medium: "medium", low: "low" },
      };

  const rows = zh
    ? [
        ["标题", a.title, b.title],
        ["字数", a.chars, b.chars],
        ["主席结论", a.summary.verdict, b.summary.verdict],
        ["问题数", a.summary.issues, b.summary.issues],
        ["P0 / P1 / P2", a.summary.severity, b.summary.severity],
        ["共识问题（率）", a.summary.consensus, b.summary.consensus],
        ["分歧", a.summary.disputes, b.summary.disputes],
        ["行动项", a.summary.actions, b.summary.actions],
        ["机器检查提示", a.summary.lint, b.summary.lint],
        ["费用估算", a.summary.cost, b.summary.cost],
      ]
    : [
        ["Title", a.title, b.title],
        ["Chars", a.chars, b.chars],
        ["Verdict", a.summary.verdict, b.summary.verdict],
        ["Issues", a.summary.issues, b.summary.issues],
        ["P0 / P1 / P2", a.summary.severity, b.summary.severity],
        ["Consensus (rate)", a.summary.consensus, b.summary.consensus],
        ["Disputes", a.summary.disputes, b.summary.disputes],
        ["Actions", a.summary.actions, b.summary.actions],
        ["Lint hints", a.summary.lint, b.summary.lint],
        ["Est. cost", a.summary.cost, b.summary.cost],
      ];
  const table = [
    `| ${label.col} | A · ${escCell(a.title)} | B · ${escCell(b.title)} |`,
    "| --- | --- | --- |",
    ...rows.map(([k, va, vb]) => `| ${k} | ${escCell(va)} | ${escCell(vb)} |`),
  ].join("\n");

  const parsed = synthesis.parsed;
  const winnerLine = parsed ? label.winner(parsed.winner) + (parsed.reason ? `——${parsed.reason}` : "") + (parsed.confidence && label.confidence[parsed.confidence] ? `（置信度：${label.confidence[parsed.confidence]}）` : "") : "";

  const header = `<!-- 由 评审团 pingshentuan v${VERSION} 生成 | 双稿对比 | A: ${safeComment(inputA.docName)} | B: ${safeComment(inputB.docName)}${demo ? " | 演示模式（本地模拟输出）" : ""} | 生成时间: ${generatedAt} -->\n\n`;
  const md = [
    header + label.title,
    "",
    `- **A**：${inputA.docName} — 《${a.title}》（${a.chars} ${zh ? "字" : "chars"}）`,
    `- **B**：${inputB.docName} — 《${b.title}》（${b.chars} ${zh ? "字" : "chars"}）`,
    "",
    ...(winnerLine ? [winnerLine, ""] : []),
    label.overview,
    "",
    table,
    "",
    label.issues("A"),
    "",
    a.issues || label.none,
    "",
    label.issues("B"),
    "",
    b.issues || label.none,
    "",
    label.synth,
    "",
    synthesis.status === "ok" ? synthesis.content : `${label.synthFailed}\n\n${String(synthesis.error || "").split("\n")[0]}`,
    "",
    label.reports,
    "",
    `- A：\`a/${path.basename(resultA.runDir)}/final-review.md\`（另有 report.html / final-review.docx）`,
    `- B：\`b/${path.basename(resultB.runDir)}/final-review.md\`（另有 report.html / final-review.docx）`,
    "",
  ].join("\n");

  const comparePath = path.join(compareDir, "compare.md");
  await fs.writeFile(comparePath, md, "utf8");
  const jsonPath = path.join(compareDir, "compare.json");
  const data = {
    tool: "pingshentuan",
    version: VERSION,
    demo,
    createdAt: generatedAt,
    directory: compareDir,
    a: {
      name: inputA.docName,
      title: a.title,
      chars: a.chars,
      run: path.basename(resultA.runDir),
      runDir: resultA.runDir,
      finalPath: resultA.finalPath,
      htmlPath: resultA.htmlPath,
      docxPath: resultA.docxPath,
      summary: a.summary,
      cost: resultA.meta.cost,
    },
    b: {
      name: inputB.docName,
      title: b.title,
      chars: b.chars,
      run: path.basename(resultB.runDir),
      runDir: resultB.runDir,
      finalPath: resultB.finalPath,
      htmlPath: resultB.htmlPath,
      docxPath: resultB.docxPath,
      summary: b.summary,
      cost: resultB.meta.cost,
    },
    synthesis: {
      status: synthesis.status,
      winner: parsed?.winner || null,
      confidence: parsed?.confidence || null,
      reason: parsed?.reason || null,
      durationMs: synthesis.durationMs,
      error: synthesis.error,
    },
  };
  await fs.writeFile(jsonPath, JSON.stringify(data, null, 2) + "\n", "utf8");

  return { compareDir, comparePath, jsonPath, data, resultA, resultB, winnerLine };
}
