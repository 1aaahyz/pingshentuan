import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CouncilError, extractTitle, runCouncil, selectAgents } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const DOC = "# 测试方案\n\n## 目标\n\n- 条目一\n- 条目二\n- 条目三\n\n正文内容 TEST_DOC_BODY。\n";
const ENV = { PST_TEST_KEY: "sk-test" };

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
    jsonReply(res, content, { usage: { prompt_tokens: 11, completion_tokens: 22, total_tokens: 33 } });
  };
}

function tmpOut() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "pst-out-"));
}

function makeConfig(url, options = {}) {
  return resolveConfig({
    reviewers: [
      { name: "Alpha", baseUrl: url, model: "model-a", apiKeyEnv: "PST_TEST_KEY" },
      { name: "Beta", baseUrl: url, model: "model-b", apiKeyEnv: "PST_TEST_KEY" },
    ],
    chairman: "Alpha",
    options: { retries: 0, retryBaseMs: 1, timeoutMs: 3000, ...options },
  });
}

test("extractTitle: first markdown heading, else first plain line, else fallback", () => {
  assert.equal(extractTitle(DOC), "测试方案");
  assert.equal(extractTitle("普通一行\n第二行"), "普通一行");
  assert.equal(extractTitle("", "x.md"), "x.md");
  assert.equal(extractTitle("- 列表项\n> 引用"), "未命名文档");
});

test("selectAgents: --only / --chair / chairman fallback when filtered out", () => {
  const cfg = resolveConfig({
    reviewers: [{ preset: "deepseek" }, { preset: "qwen" }, { preset: "kimi" }],
    chairman: "DeepSeek",
  });
  const a = selectAgents(cfg, { only: ["qwen", "KIMI"] });
  assert.deepEqual(a.reviewers.map((r) => r.name), ["Qwen", "Kimi"]);
  assert.equal(a.chairman.name, "Qwen");

  const b = selectAgents(cfg, { only: ["Qwen"], chair: "kimi" });
  assert.equal(b.chairman.name, "Kimi");

  const c = selectAgents(cfg, {});
  assert.equal(c.reviewers.length, 3);
  assert.equal(c.chairman.name, "DeepSeek");

  assert.throws(() => selectAgents(cfg, { only: ["nobody"] }), /--only 指定的评审不存在/);
  assert.throws(() => selectAgents(cfg, { chair: "nobody" }), /--chair 指定的主席不存在/);
});

test("runCouncil: full two-round pipeline writes reports, meta and anonymized critiques", async () => {
  const server = await startMockServer(makeHandler());
  const outRoot = tmpOut();
  try {
    const events = [];
    const result = await runCouncil({
      docText: DOC,
      docName: "我的 方案.md",
      config: makeConfig(server.url),
      outRoot,
      env: ENV,
      cwd: outRoot,
      onEvent: (e) => events.push(e),
    });
    assert.equal(result.okReviews, 2);
    assert.equal(result.totalReviewers, 2);
    assert.equal(result.demo, false);
    const runDir = result.runDir;
    for (const rel of [
      "00-input.md",
      "meta.json",
      "final-review.md",
      "reviews/1-alpha.md",
      "reviews/2-beta.md",
      "critiques/1-alpha.md",
      "critiques/2-beta.md",
    ]) {
      assert.ok(fs.existsSync(path.join(runDir, rel)), `missing ${rel}`);
    }
    assert.equal(fs.readFileSync(path.join(runDir, "reviews", "1-alpha.md"), "utf8").trim(), "## 评审\n\n- model-a 的独立评审");
    const finalText = fs.readFileSync(path.join(runDir, "final-review.md"), "utf8");
    assert.match(finalText, /^<!-- 由 评审团 pingshentuan v/);
    assert.match(finalText, /来自 model-a 的主席汇总/);

    const meta = JSON.parse(fs.readFileSync(path.join(runDir, "meta.json"), "utf8"));
    assert.equal(meta.stages.reviews.length, 2);
    assert.ok(meta.stages.reviews.every((r) => r.status === "ok" && r.usage.totalTokens === 33));
    assert.equal(meta.stages.critiques.length, 2);
    assert.equal(meta.stages.final.status, "ok");
    assert.equal(meta.stages.final.file, "final-review.md");
    assert.equal(meta.options.rounds, 2);
    assert.equal(meta.document.title, "测试方案");
    assert.equal(meta.document.chars, DOC.length);
    assert.match(meta.document.sha256, /^[0-9a-f]{64}$/);
    assert.equal(meta.chairman, "Alpha");

    // 2 reviews + 2 critiques + 1 chairman = 5 requests
    assert.equal(server.requests.length, 5);
    const critiqueReqs = server.requests.filter((r) => r.body.messages[0].content.includes("交叉质疑环节"));
    assert.equal(critiqueReqs.length, 2);
    const alphaCritiqueReq = critiqueReqs.find((r) => r.body.model === "model-a");
    const alphaUser = alphaCritiqueReq.body.messages[1].content;
    assert.match(alphaUser, /### 评审 A/);
    assert.match(alphaUser, /model-b 的独立评审/);
    assert.ok(!alphaUser.includes("model-a 的独立评审"), "own review must not be shown");
    const chairReq = server.requests.find((r) => r.body.messages[0].content.includes("主席"));
    assert.equal(chairReq.body.model, "model-a");
    assert.match(chairReq.body.messages[1].content, /### Alpha（model-a）/);
    assert.match(chairReq.body.messages[1].content, /### Beta（model-b）/);
    assert.ok(events.some((e) => e.type === "result" && e.stage === "final" && e.ok));
  } finally {
    await server.close();
  }
});

test("runCouncil: a failed reviewer does not block the final report", async () => {
  const server = await startMockServer(makeHandler(new Set(["model-b"])));
  try {
    const outRoot = tmpOut();
    const result = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      config: makeConfig(server.url),
      outRoot,
      env: ENV,
      cwd: outRoot,
    });
    assert.equal(result.okReviews, 1);
    const meta = JSON.parse(fs.readFileSync(path.join(result.runDir, "meta.json"), "utf8"));
    assert.equal(meta.stages.reviews[0].status, "ok");
    assert.equal(meta.stages.reviews[1].status, "failed");
    assert.match(meta.stages.reviews[1].error, /HTTP 500/);
    assert.equal(meta.stages.reviews[1].file, null);
    assert.equal(meta.stages.critiques.length, 0);
    assert.equal(meta.stages.final.status, "ok");
    assert.ok(!fs.existsSync(path.join(result.runDir, "reviews", "2-beta.md")));
    // 1 alpha review + 1 failed beta review + 1 chairman = 3 requests
    assert.equal(server.requests.length, 3);
  } finally {
    await server.close();
  }
});

test("runCouncil: all reviewers failing throws CouncilError and keeps meta", async () => {
  const server = await startMockServer(makeHandler(new Set(["model-a", "model-b"])));
  const outRoot = tmpOut();
  try {
    await assert.rejects(
      runCouncil({ docText: DOC, docName: "doc.md", config: makeConfig(server.url), outRoot, env: ENV, cwd: outRoot }),
      CouncilError
    );
    const dirs = fs.readdirSync(outRoot);
    assert.equal(dirs.length, 1);
    const meta = JSON.parse(fs.readFileSync(path.join(outRoot, dirs[0], "meta.json"), "utf8"));
    assert.ok(meta.stages.reviews.every((r) => r.status === "failed"));
    assert.ok(meta.finishedAt);
    assert.equal(meta.stages.final, null);
  } finally {
    await server.close();
  }
});

test("runCouncil: rounds=1 skips the critique stage", async () => {
  const server = await startMockServer(makeHandler());
  try {
    const outRoot = tmpOut();
    const result = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      config: makeConfig(server.url, { rounds: 1 }),
      outRoot,
      env: ENV,
      cwd: outRoot,
    });
    assert.equal(result.meta.options.rounds, 1);
    assert.equal(result.meta.stages.critiques.length, 0);
    assert.equal(result.meta.stages.final.status, "ok");
    assert.ok(!fs.existsSync(path.join(result.runDir, "critiques")));
    assert.equal(server.requests.length, 3);
  } finally {
    await server.close();
  }
});

test("runCouncil: long documents are truncated according to maxInputChars", async () => {
  const server = await startMockServer(makeHandler());
  try {
    const longDoc = "# 长文\n\n" + "开头".repeat(30) + "TAIL_MARKER";
    const result = await runCouncil({
      docText: longDoc,
      docName: "long.md",
      config: makeConfig(server.url, { maxInputChars: 40, chunkLongDocs: false, rounds: 1 }),
      outRoot: tmpOut(),
      env: ENV,
      cwd: tmpOut(),
    });
    assert.equal(result.meta.document.truncated, true);
    assert.equal(result.meta.document.chars, longDoc.length);
    const reviewReq = server.requests.find((r) => r.body.messages[0].content.includes("评审专家"));
    assert.ok(!reviewReq.body.messages[1].content.includes("TAIL_MARKER"));
    assert.ok(reviewReq.body.messages[1].content.includes("长文"));
  } finally {
    await server.close();
  }
});

test("runCouncil: demo mode runs the full pipeline locally without network", async () => {
  const outRoot = tmpOut();
  const result = await runCouncil({ docText: DOC, docName: "demo.md", config: demoConfig(), outRoot, env: {} });
  assert.equal(result.demo, true);
  assert.equal(result.okReviews, 3);
  const finalText = fs.readFileSync(result.finalPath, "utf8");
  assert.match(finalText, /演示模式/);
  assert.match(finalText, /《测试方案》/);
  const meta = JSON.parse(fs.readFileSync(path.join(result.runDir, "meta.json"), "utf8"));
  assert.equal(meta.demo, true);
  assert.equal(meta.stages.reviews.length, 3);
  assert.equal(meta.stages.critiques.length, 3);
  assert.equal(meta.stages.final.name, "模拟主席");
  assert.equal(meta.stages.final.status, "ok");
  assert.equal(fs.readdirSync(path.join(result.runDir, "reviews")).length, 3);
  assert.equal(fs.readdirSync(path.join(result.runDir, "critiques")).length, 3);
});
