import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCouncil } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { chatCompletion } from "../src/providers.js";
import { renderReportHtml } from "../src/html.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const DOC = "# 高级测试\n\n- a\n- b\n- c\n\n正文内容 BODY_MARKER。\n";
const ENV = { PST_ADV_KEY: "sk-test" };

function makeHandler(failModels = new Set()) {
  return (record, res) => {
    const model = record.body?.model || "?";
    const sys = record.body?.messages?.[0]?.content || "";
    if (failModels.has(model)) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "boom" } }));
      return;
    }
    let content;
    if (sys.includes("主席")) content = `# 合并评审意见\n\n- 来自 ${model} 的主席汇总`;
    else if (sys.includes("交叉质疑")) content = `## 质疑\n\n- ${model} 的交叉质疑`;
    else content = `## 评审\n\n- ${model} 的独立评审`;
    jsonReply(res, content);
  };
}

function makeStructuredHandler() {
  return (record, res) => {
    const model = record.body?.model || "?";
    const sys = record.body?.messages?.[0]?.content || "";
    let content;
    if (sys.includes("主席")) {
      content =
        '# 合并评审意见\n\n- 来自 ' +
        model +
        ' 的主席汇总\n\n```json\n{"verdict":"revise","issues":[{"severity":"P0","title":"X","raisedBy":["Alpha","Beta"]}],"disputes":[],"actions":["a"]}\n```';
    } else if (sys.includes("交叉质疑")) {
      content = `## 质疑\n\n- ${model} 的交叉质疑`;
    } else {
      content = '## 评审\n\n- ' + model + ' 的独立评审\n\n```json\n{"findings":[{"severity":"P1","location":"x","problem":"p","suggestion":"s"}]}\n```';
    }
    jsonReply(res, content);
  };
}

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeConfig(url, options = {}) {
  return resolveConfig({
    reviewers: [
      { name: "Alpha", baseUrl: url, model: "model-a", apiKeyEnv: "PST_ADV_KEY" },
      { name: "Beta", baseUrl: url, model: "model-b", apiKeyEnv: "PST_ADV_KEY" },
    ],
    chairman: "Alpha",
    options: { retries: 0, retryBaseMs: 1, timeoutMs: 3000, ...options },
  });
}

test("cache: identical runs reuse cached responses; cache:false bypasses it", async () => {
  const server = await startMockServer(makeHandler());
  const cwd = tmpDir("pst-adv-");
  try {
    const cfg = makeConfig(server.url);
    const r1 = await runCouncil({ docText: DOC, docName: "doc.md", config: cfg, outRoot: path.join(cwd, "out1"), env: ENV, cwd });
    assert.equal(server.requests.length, 5);
    assert.equal(r1.meta.cache.enabled, true);
    assert.equal(r1.meta.cache.hits, 0);
    assert.ok(fs.existsSync(path.join(process.env.PINGSHENTUAN_HOME, "cache")));

    const r2 = await runCouncil({ docText: DOC, docName: "doc.md", config: cfg, outRoot: path.join(cwd, "out2"), env: ENV, cwd });
    assert.equal(server.requests.length, 5, "second run must not hit the API");
    assert.equal(r2.meta.cache.hits, 5);
    assert.ok(fs.existsSync(r2.finalPath));
    const meta2 = JSON.parse(fs.readFileSync(path.join(r2.runDir, "meta.json"), "utf8"));
    assert.ok(meta2.stages.reviews.every((x) => x.cached === true));
    assert.equal(meta2.stages.final.cached, true);

    const r3 = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      config: cfg,
      outRoot: path.join(cwd, "out3"),
      env: ENV,
      cwd,
      overrides: { options: { cache: false } },
    });
    assert.equal(server.requests.length, 10);
    assert.equal(r3.meta.cache.enabled, false);
  } finally {
    await server.close();
  }
});

test("resume: reuses successful calls and only retries failed or missing ones", async () => {
  const cwd = tmpDir("pst-adv-");
  const outRoot = path.join(cwd, "out");
  const server1 = await startMockServer(makeHandler(new Set(["model-b"])));
  let first;
  try {
    first = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      config: makeConfig(server1.url),
      outRoot,
      env: ENV,
      cwd,
      overrides: { options: { cache: false } },
    });
    assert.equal(server1.requests.length, 3); // alpha ok, beta fail, chairman ok
    assert.equal(first.meta.stages.reviews[1].status, "failed");
    assert.equal(first.meta.stages.final.status, "ok");
  } finally {
    await server1.close();
  }

  const server2 = await startMockServer(makeHandler());
  try {
    await runCouncil({
      docText: DOC,
      docName: "doc.md",
      config: makeConfig(server2.url),
      outRoot,
      env: ENV,
      cwd,
      resumeDir: first.runDir,
      overrides: { options: { cache: false } },
    });
    // beta review retried + two critiques now possible; alpha review and final reused
    assert.equal(server2.requests.length, 3);
    const meta = JSON.parse(fs.readFileSync(path.join(first.runDir, "meta.json"), "utf8"));
    assert.equal(meta.options.rounds, 2);
    assert.equal(meta.stages.reviews[0].status, "ok");
    assert.equal(meta.stages.reviews[0].reused, true);
    assert.equal(meta.stages.reviews[1].status, "ok");
    assert.ok(!meta.stages.reviews[1].reused);
    assert.equal(meta.stages.critiques.length, 2);
    assert.equal(meta.stages.final.status, "ok");
    assert.equal(meta.stages.final.reused, true);
    assert.equal(meta.resumedAt.length, 1);
  } finally {
    await server2.close();
  }
});

test("resume rejects a different document", async () => {
  const cwd = tmpDir("pst-adv-");
  const first = await runCouncil({ docText: DOC, docName: "doc.md", config: demoConfig(), outRoot: path.join(cwd, "out"), cwd });
  await assert.rejects(
    runCouncil({ docText: DOC + "改动", docName: "doc.md", config: demoConfig(), outRoot: path.join(cwd, "out"), cwd, resumeDir: first.runDir }),
    /不一致/
  );
});

test("chunking: long documents are split by heading and reviewed per chunk", async () => {
  const server = await startMockServer(makeStructuredHandler());
  const cwd = tmpDir("pst-adv-");
  try {
    const sections = Array.from({ length: 4 }, (_, i) => `## 第${i + 1}节\n\n${"内容".repeat(60)} UNIQUE_PART_${i + 1}`);
    const longDoc = `# 长文档\n\n${sections.join("\n\n")}`;
    const cfg = makeConfig(server.url, { maxInputChars: 200, chunkLongDocs: true, rounds: 1 });
    const result = await runCouncil({
      docText: longDoc,
      docName: "long.md",
      config: cfg,
      outRoot: path.join(cwd, "out"),
      env: ENV,
      cwd,
      overrides: { options: { cache: false } },
    });
    assert.equal(result.meta.document.chunked, true);
    assert.equal(result.meta.document.truncated, false);
    const chunkCount = result.meta.document.chunks.length;
    assert.ok(chunkCount >= 3, `chunks=${chunkCount}`);
    assert.equal(result.meta.stages.reviews[0].chunks, chunkCount);
    assert.equal(server.requests.length, 2 * chunkCount + 1);
    const reviewFile = fs.readFileSync(path.join(result.runDir, "reviews", "1-alpha.md"), "utf8");
    assert.match(reviewFile, /第 1 部分/);
    assert.match(reviewFile, new RegExp(`第 ${chunkCount} 部分`));
    const chairReq = server.requests.find((r) => r.body.messages[0].content.includes("主席"));
    const chairUser = chairReq.body.messages[1].content;
    assert.match(chairUser, /文档标题大纲/);
    assert.ok(!chairUser.includes("UNIQUE_PART_4"), "raw body must not be sent to the chairman in chunked mode");
    assert.ok(result.stats.reviewerFindings[0].total >= 3, "findings aggregated across chunks");
    assert.equal(result.stats.chairman.parsed, true);
    assert.equal(result.stats.chairman.consensus, 1);
  } finally {
    await server.close();
  }
});

test("demo: structured stats, html report and English mode", async () => {
  const cwd = tmpDir("pst-adv-");
  const zh = await runCouncil({ docText: DOC, docName: "doc.md", config: demoConfig(), outRoot: path.join(cwd, "out"), cwd });
  assert.equal(zh.stats.chairman.parsed, true);
  assert.equal(zh.stats.chairman.verdict, "revise");
  assert.ok(zh.stats.chairman.consensus >= 2);
  assert.ok(zh.stats.chairman.consensusRate > 0);
  assert.ok(zh.stats.reviewerFindings.every((r) => r.parsed && r.total >= 3));
  const html = fs.readFileSync(zh.htmlPath, "utf8");
  assert.ok(html.startsWith("<!doctype html>"));
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /高级测试/);
  assert.match(html, /需要修改/);
  assert.match(html, /评审团构成/);
  assert.match(html, /合并评审意见/);
  assert.match(html, /prefers-color-scheme: dark/);
  const finalText = fs.readFileSync(zh.finalPath, "utf8");
  assert.ok(!finalText.includes("```json"), "structured block stripped from final-review.md");
  assert.match(finalText, /# 合并评审意见/);

  const noHtml = await runCouncil({
    docText: DOC,
    docName: "doc.md",
    config: demoConfig(),
    outRoot: path.join(cwd, "out2"),
    cwd,
    overrides: { options: { html: false } },
  });
  assert.equal(noHtml.htmlPath, null);
  assert.ok(!fs.existsSync(path.join(noHtml.runDir, "report.html")));

  const en = await runCouncil({ docText: DOC, docName: "doc.md", config: demoConfig({ lang: "en" }), outRoot: path.join(cwd, "out3"), cwd });
  assert.equal(en.meta.options.lang, "en");
  const enFinal = fs.readFileSync(en.finalPath, "utf8");
  assert.match(enFinal, /Merged Review/);
  const enHtml = fs.readFileSync(en.htmlPath, "utf8");
  assert.match(enHtml, /<html lang="en">/);
  assert.match(enHtml, /Needs revision/);
  assert.equal(en.meta.stats.chairman.verdict, "revise");
});

test("renderReportHtml escapes every user-controlled field", () => {
  const html = renderReportHtml({
    meta: {
      demo: false,
      chairman: "Chair",
      document: { name: "<img src=x onerror=alert(1)>.md", title: "<script>alert(1)</script>", sha256: "abc" },
      stages: { reviews: [] },
      options: {},
    },
    finalMarkdown: "<script>evil()</script>\n\n**safe**",
    reviews: [{ name: "<b>Reviewer</b>", model: "m", content: "<iframe src=x></iframe>" }],
    critiques: [],
    stats: null,
  });
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("<b>Reviewer</b>"));
  assert.ok(!html.includes("<iframe"));
  assert.ok(!html.includes("<script>evil()</script>"));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /<strong>safe<\/strong>/);
});

test("renderReportHtml includes consensus SVG chart when stats has issues", () => {
  const html = renderReportHtml({
    meta: { demo: false, chairman: "Chair", document: { name: "test.md", title: "Test", sha256: "abc" }, stages: { reviews: [] }, options: {} },
    finalMarkdown: "# Test",
    reviews: [],
    critiques: [],
    stats: {
      chairman: {
        parsed: true,
        verdict: "revise",
        consensus: 3,
        disputeCount: 2,
        issueCount: 5,
        actionCount: 4,
        consensusRate: 60,
        issues: [
          { title: "问题一", raisedBy: ["评审A", "评审B", "评审C"] },
          { title: "问题二", raisedBy: ["评审A", "评审B"] },
          { title: "问题三", raisedBy: ["评审A"] },
          { title: "问题四", raisedBy: ["评审B", "评审C"] },
          { title: "问题五", raisedBy: ["评审C"] },
        ],
      },
    },
  });
  assert.ok(html.includes("consensus-chart"), "should render consensus chart section");
  assert.ok(html.includes("<svg"), "should include SVG elements");
  assert.ok(html.includes("共识分布") || html.includes("Consensus distribution"), "should have chart title");
  assert.ok(html.includes("柱状图") || html.includes("bar"), "should have bar chart explanation");
  assert.ok(!html.includes("NaN"), "chart should not contain NaN");
  assert.ok(html.includes('height="100"'), "bar for 3 reviewers should reach full height");
  assert.ok(html.includes('cx="60"'), "donut should be centered inside its 120-wide viewBox");
});

test("renderReportHtml omits consensus chart when no issues data", () => {
  const html = renderReportHtml({
    meta: { demo: false, chairman: "Chair", document: { name: "test.md", title: "Test", sha256: "abc" }, stages: { reviews: [] }, options: {} },
    finalMarkdown: "# Test",
    reviews: [],
    critiques: [],
    stats: { chairman: { parsed: true, verdict: "pass", consensus: 0, disputeCount: 0, issueCount: 0, actionCount: 0, consensusRate: 0, issues: [] } },
  });
  assert.ok(!html.includes("consensus-chart"), "should omit chart when no issues");
});

test("ollama preset: apiKeyOptional allows keyless local requests", async () => {
  const server = await startMockServer(async (record, res) => {
    jsonReply(res, "本地模型 OK");
  });
  try {
    const cfg = resolveConfig({ reviewers: [{ preset: "ollama", baseUrl: server.url, model: "qwen3:8b" }] });
    assert.equal(cfg.reviewers[0].apiKeyOptional, true);
    assert.equal(cfg.reviewers[0].apiKeyEnv, "OLLAMA_API_KEY");
    const result = await chatCompletion({
      agent: cfg.reviewers[0],
      messages: [{ role: "user", content: "hi" }],
      options: { env: {}, maxTokens: 16 },
    });
    assert.equal(result.content, "本地模型 OK");
    assert.equal(server.requests.length, 1);
    assert.equal(server.requests[0].headers.authorization, undefined);
  } finally {
    await server.close();
  }
});

test("config validation: template / focus / lang / new presets", () => {
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { template: "nope" } }), /未知的评审模板/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { focus: "nope" } }), /未知的评审维度/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { lang: "fr" } }), /lang/);
  const cfg = resolveConfig({
    reviewers: [{ preset: "siliconflow" }, { preset: "hunyuan" }, { preset: "modelscope" }, { preset: "vllm" }],
    options: { template: "paper", focus: "logic, metrics", lang: "en" },
  });
  assert.equal(cfg.options.focus.length, 2);
  assert.equal(cfg.options.template, "paper");
  assert.equal(cfg.reviewers[3].apiKeyOptional, true);
  assert.equal(cfg.reviewers[0].apiKeyEnv, "SILICONFLOW_API_KEY");
  assert.equal(cfg.reviewers[1].apiKeyEnv, "HUNYUAN_API_KEY");
  assert.equal(cfg.reviewers[2].apiKeyEnv, "MODELSCOPE_API_KEY");
});
