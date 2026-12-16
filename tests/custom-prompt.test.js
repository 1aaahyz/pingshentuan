import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runCouncil } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { buildMessages } from "../src/prompts.js";
import { renderReportHtml } from "../src/html.js";
import { renderDashboardHtml } from "../src/dashboard.js";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";
import { createMcpHandler } from "../src/mcp.js";
import { startApiServer } from "../src/server.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");
const DEMO_DOC = path.join(ROOT, "examples", "demo-doc.md");
const DEMO_DOC_B = path.join(ROOT, "examples", "demo-doc-v2.md");

// 隔离默认数据目录
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

function tmpDir(prefix = "pst-cp-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}
function runCli(args, cwd) {
  const res = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });
  return { code: res.status, stdout: res.stdout || "", stderr: res.stderr || "" };
}

test("prompts: buildMessages appends the user's custom instructions for zh / en", () => {
  const zh = buildMessages({ stage: "review", title: "T", document: "D", customPrompt: "只关注第三章的数据" });
  assert.match(zh[1].content, /【用户附加要求】\n只关注第三章的数据/);
  const en = buildMessages({ stage: "chairman", lang: "en", title: "T", document: "D", reviews: "R", critiques: "C", customPrompt: "Focus on facts" });
  assert.match(en[1].content, /【User's additional instructions】\nFocus on facts/);
  const none = buildMessages({ stage: "review", title: "T", document: "D" });
  assert.ok(!none[1].content.includes("用户附加要求"));
  assert.ok(!none[1].content.includes("User's additional instructions"));
});

test("config: options.customPrompt defaults to empty and validates type / length", () => {
  const cfg = resolveConfig({ reviewers: [{ preset: "deepseek" }] });
  assert.equal(cfg.options.customPrompt, "");
  const cfg2 = resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { customPrompt: "  以投资人视角评审  " } });
  assert.equal(cfg2.options.customPrompt, "以投资人视角评审");
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { customPrompt: 123 } }), /customPrompt 需为字符串/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { customPrompt: "x".repeat(8001) } }), /过长/);
});

test("runCouncil: custom prompt reaches reviews and chairman (not critique), is recorded in meta and report html", async () => {
  const server = await startMockServer((record, res) => {
    const sys = record.body?.messages?.[0]?.content || "";
    let content;
    if (sys.includes("主席")) content = "# 合并评审意见\n\n- 主席汇总";
    else if (sys.includes("交叉质疑环节")) content = "## 质疑\n\n- 质疑输出";
    else content = "## 评审\n\n- 独立评审";
    jsonReply(res, content);
  });
  const cwd = tmpDir();
  const custom = "请以投资人视角评审，重点看商业模式与壁垒";
  process.env.PST_CP_KEY = "sk-test";
  try {
    const cfg = resolveConfig({
      reviewers: [
        { name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_CP_KEY" },
        { name: "Beta", baseUrl: server.url, model: "model-b", apiKeyEnv: "PST_CP_KEY" },
      ],
      chairman: "Alpha",
      options: { rounds: 2, retries: 0, timeoutMs: 3000, cache: false, customPrompt: custom },
    });
    const result = await runCouncil({ docText: "# 方案\n\n- a\n- b\n- c\n正文", docName: "doc.md", config: cfg, outRoot: path.join(cwd, "out"), env: { PST_CP_KEY: "sk-test" }, cwd });
    assert.equal(result.meta.options.customPrompt, custom);
    assert.equal(server.requests.length, 5);
    const reviews = server.requests.filter((r) => r.body.messages[0].content.includes("评审专家"));
    const critiques = server.requests.filter((r) => r.body.messages[0].content.includes("交叉质疑环节"));
    const chairmanReq = server.requests.find((r) => r.body.messages[0].content.includes("主席"));
    assert.equal(reviews.length, 2);
    for (const req of reviews) {
      assert.match(req.body.messages[1].content, /【用户附加要求】/);
      assert.ok(req.body.messages[1].content.includes(custom));
    }
    assert.equal(critiques.length, 2);
    for (const req of critiques) assert.ok(!req.body.messages[1].content.includes(custom));
    assert.match(chairmanReq.body.messages[1].content, /【用户附加要求】/);
    assert.ok(chairmanReq.body.messages[1].content.includes(custom));

    const html = fs.readFileSync(result.htmlPath, "utf8");
    assert.match(html, /自定义提示词/);
    assert.ok(html.includes(custom));
  } finally {
    delete process.env.PST_CP_KEY;
    await server.close();
  }
});

test("long custom prompt: rejected by config validation and again by runCouncil before any API call", async () => {
  assert.throws(
    () => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { customPrompt: "长".repeat(8001) } }),
    /过长/
  );
  const cfg = resolveConfig({ reviewers: [{ name: "Alpha", baseUrl: "http://127.0.0.1:9/v1", model: "m", apiKeyEnv: "K" }] });
  cfg.options.customPrompt = "长".repeat(8001);
  const cwd = tmpDir();
  await assert.rejects(
    runCouncil({ docText: "# T\n\n正文", docName: "doc.md", config: cfg, outRoot: path.join(cwd, "out"), env: {}, cwd }),
    /自定义提示词过长/
  );
});

test("renderReportHtml / dashboard / desktop UI expose the custom prompt", () => {
  const html = renderReportHtml({
    meta: { demo: false, chairman: "X", document: { name: "d.md", title: "T", sha256: "abc" }, stages: { reviews: [] }, options: { customPrompt: "只看逻辑" } },
    finalMarkdown: "# 标题\n\n正文",
  });
  assert.match(html, /自定义提示词/);
  assert.ok(html.includes("只看逻辑"));
  assert.match(renderDashboardHtml({ version: "0.0.0" }), /id="custom-prompt"/);
  const dui = renderDesktopAppHtml({ version: "0.0.0" });
  assert.match(dui, /id="custom-prompt"/);
  assert.match(dui, /body\.prompt = cp/);
});

test("cli: review --prompt / --prompt-file and compare --prompt work; missing prompt file exits 2", () => {
  const dir = tmpDir();
  const dry = runCli(["review", DEMO_DOC, "--demo", "--dry-run", "--prompt", "只检查逻辑漏洞"], dir);
  assert.equal(dry.code, 0, dry.stderr);
  assert.match(dry.stdout, /自定义提示词：只检查逻辑漏洞/);
  assert.match(dry.stdout, /【用户附加要求】/);

  const out = path.join(dir, "out");
  const run = runCli(["review", DEMO_DOC, "--demo", "--rounds", "1", "--prompt", "以投资人视角评审", "--out", out], dir);
  assert.equal(run.code, 0, run.stderr || run.stdout);
  const runDir = path.join(out, fs.readdirSync(out)[0]);
  const meta = JSON.parse(fs.readFileSync(path.join(runDir, "meta.json"), "utf8"));
  assert.equal(meta.options.customPrompt, "以投资人视角评审");

  const promptFile = path.join(dir, "my-prompt.txt");
  fs.writeFileSync(promptFile, "  来自文件的要求：只关注数据口径  \n", "utf8");
  const out2 = path.join(dir, "out2");
  const run2 = runCli(["review", DEMO_DOC, "--demo", "--rounds", "1", "--prompt-file", promptFile, "--prompt", "补充：关注风险", "--out", out2], dir);
  assert.equal(run2.code, 0, run2.stderr || run2.stdout);
  const meta2 = JSON.parse(fs.readFileSync(path.join(out2, fs.readdirSync(out2)[0], "meta.json"), "utf8"));
  assert.equal(meta2.options.customPrompt, "来自文件的要求：只关注数据口径\n补充：关注风险");

  const missing = runCli(["review", DEMO_DOC, "--demo", "--prompt-file", "nope.txt"], dir);
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /读取提示词文件失败/);

  const out3 = path.join(dir, "cmp");
  const cmp = runCli(["compare", DEMO_DOC, DEMO_DOC_B, "--demo", "--rounds", "1", "--prompt", "对比时重点看目标与指标", "--out", out3], dir);
  assert.equal(cmp.code, 0, cmp.stderr || cmp.stdout);
  assert.match(cmp.stdout, /对比报告已生成/);
});

test("mcp: review_document accepts prompt and records it in meta", async () => {
  const dir = tmpDir();
  const handler = createMcpHandler({ cwd: dir, demo: true });
  const res = await handler.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "review_document", arguments: { text: "# 提示词测试\n\n- a\n- b\n- c\n正文", rounds: 1, prompt: "请只检查数据口径" } },
  });
  assert.equal(res.result.isError, false, res.result.content?.[0]?.text);
  const reportsRoot = path.join(process.env.PINGSHENTUAN_HOME, "reports");
  const runs = fs.readdirSync(reportsRoot);
  const meta = JSON.parse(fs.readFileSync(path.join(reportsRoot, runs[runs.length - 1], "meta.json"), "utf8"));
  assert.equal(meta.options.customPrompt, "请只检查数据口径");
});

test("http: /api/review accepts prompt, validates it, and records it", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
  try {
    const post = async (body) => {
      const res = await fetch(srv.url + "/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: res.status, json: await res.json() };
    };
    const ok = await post({ text: "# HTTP 提示词\n\n- a\n- b\n- c\n正文", rounds: 1, prompt: "以合规视角评审" });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.meta.options.customPrompt, "以合规视角评审");
    assert.equal((await post({ text: "# T\n正文", prompt: 123 })).status, 400);
    assert.equal((await post({ text: "# T\n正文", prompt: "x".repeat(8001) })).status, 400);
  } finally {
    await srv.close();
  }
});
