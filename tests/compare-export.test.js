import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runCompare } from "../src/compare.js";
import { demoConfig } from "../src/config.js";
import { loadReviewInput } from "../src/input.js";
import { createMcpHandler } from "../src/mcp.js";
import { startApiServer } from "../src/server.js";

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");
const DEMO_A = path.join(ROOT, "examples", "demo-doc.md");
const DEMO_B = path.join(ROOT, "examples", "demo-doc-v2.md");

function tmpDir(prefix = "pst-cmp-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runCli(args, cwd) {
  const res = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });
  return { code: res.status, stdout: res.stdout || "", stderr: res.stderr || "" };
}

test("runCompare: reviews both drafts, synthesizes a verdict and writes compare.md/json (demo zh + en)", async () => {
  const cwd = tmpDir();
  const inputA = await loadReviewInput({ docPath: DEMO_A, cwd });
  const inputB = await loadReviewInput({ docPath: DEMO_B, cwd });
  const result = await runCompare({
    inputA,
    inputB,
    config: demoConfig({ rounds: 1 }),
    outRoot: path.join(cwd, "reports"),
    cwd,
  });
  assert.ok(fs.existsSync(result.comparePath));
  assert.ok(fs.existsSync(result.jsonPath));
  const json = JSON.parse(fs.readFileSync(result.jsonPath, "utf8"));
  assert.equal(json.tool, "pingshentuan");
  assert.equal(json.demo, true);
  assert.equal(json.synthesis.status, "ok");
  assert.equal(json.synthesis.winner, "b");
  assert.ok(json.a.runDir && fs.existsSync(path.join(json.a.runDir, "final-review.md")));
  assert.ok(json.b.htmlPath && fs.existsSync(json.b.htmlPath));
  assert.ok(json.b.docxPath && fs.existsSync(json.b.docxPath));
  const md = fs.readFileSync(result.comparePath, "utf8");
  assert.match(md, /# 双稿对比评审/);
  assert.match(md, /## 评审指标对比/);
  assert.match(md, /\| 指标 \| A ·/);
  assert.match(md, /## 综合对比结论（模拟主席）/);
  assert.match(md, /综合判断：\*\*B 版更好\*\*/);
  assert.ok(!md.includes("```json"), "structured block stripped from compare.md");
  assert.ok(result.winnerLine.includes("B 版更好"));

  const en = await runCompare({
    inputA,
    inputB,
    config: demoConfig({ rounds: 1, lang: "en" }),
    outRoot: path.join(cwd, "reports-en"),
    cwd,
  });
  const enMd = fs.readFileSync(en.comparePath, "utf8");
  assert.match(enMd, /# Two-Draft Comparison/);
  assert.match(enMd, /Verdict: \*\*Version B is stronger\*\*/);
  assert.equal(JSON.parse(fs.readFileSync(en.jsonPath, "utf8")).synthesis.winner, "b");
});

test("cli: compare works end-to-end in demo mode and validates inputs", () => {
  const dir = tmpDir();
  const outRoot = path.join(dir, "out");
  const res = runCli(["compare", DEMO_A, DEMO_B, "--demo", "--rounds", "1", "--out", outRoot], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /双稿对比速览/);
  assert.match(res.stdout, /对比报告已生成/);
  assert.match(res.stdout, /B 版更好/);
  const cmpDirs = fs.readdirSync(outRoot).filter((n) => n.startsWith("compare-"));
  assert.equal(cmpDirs.length, 1);
  const cmpDir = path.join(outRoot, cmpDirs[0]);
  assert.ok(fs.existsSync(path.join(cmpDir, "compare.md")));
  assert.ok(fs.existsSync(path.join(cmpDir, "compare.json")));
  assert.ok(fs.existsSync(path.join(cmpDir, "a")));
  assert.ok(fs.existsSync(path.join(cmpDir, "b")));

  const missing = runCli(["compare", DEMO_A, "nope.md", "--demo"], dir);
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /找不到文档/);
  const one = runCli(["compare", DEMO_A, "--demo"], dir);
  assert.equal(one.code, 2);
  assert.match(one.stderr, /两份文档/);
});

test("mcp: compare_documents runs a comparison and returns compare.md", async () => {
  const dir = tmpDir();
  const handler = createMcpHandler({ cwd: dir, demo: true });
  const res = await handler.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "compare_documents",
      arguments: { textA: "# 方案 A\n\n- 一\n- 二\n- 三\n正文", textB: "# 方案 B\n\n- 一\n- 二\n- 三\n正文改", rounds: 1 },
    },
  });
  assert.equal(res.result.isError, false);
  const text = res.result.content[0].text;
  assert.match(text, /对比完成：/);
  assert.match(text, /综合判断：B/);
  assert.match(text, /----- compare\.md -----/);
  assert.match(text, /双稿对比评审/);
  const runDirs = fs.readdirSync(path.join(process.env.PINGSHENTUAN_HOME, "reports")).filter((n) => n.startsWith("compare-"));
  assert.equal(runDirs.length, 1);
});

test("cli: export converts a run to md / html / docx; history lists and searches reports", () => {
  const dir = tmpDir();
  const outRoot = path.join(dir, "reports");
  const review = runCli(["review", DEMO_A, "--demo", "--rounds", "1", "--out", outRoot], dir);
  assert.equal(review.code, 0, review.stderr || review.stdout);
  const runName = fs.readdirSync(outRoot)[0];
  const runDir = path.join(outRoot, runName);

  // export docx to custom path
  const docxOut = path.join(dir, "exports", "报告.docx");
  let res = runCli(["export", runDir, "--format", "docx", "--out", docxOut], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.ok(fs.existsSync(docxOut));
  assert.equal(fs.readFileSync(docxOut).subarray(0, 2).toString("latin1"), "PK");

  // export md & html (default paths inside the run dir)
  res = runCli(["export", runDir, "--format", "md"], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /已导出：.*final-review\.md/);
  res = runCli(["export", runDir, "--format", "html"], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /已导出：.*report\.html/);

  // docx regenerated on demand when missing
  fs.rmSync(path.join(runDir, "final-review.docx"));
  res = runCli(["export", runDir], dir); // default format = docx
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.ok(fs.existsSync(path.join(runDir, "final-review.docx")));

  // invalid usages
  assert.equal(runCli(["export", runDir, "--format", "pdf"], dir).code, 2);
  assert.equal(runCli(["export", path.join(dir, "nope")], dir).code, 2);
  assert.equal(runCli(["export"], dir).code, 2);

  // history
  res = runCli(["history", "--out", outRoot], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /评审历史/);
  assert.ok(res.stdout.includes(runName));
  res = runCli(["history", "--out", outRoot, "--json"], dir);
  assert.equal(res.code, 0);
  const rows = JSON.parse(res.stdout);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].run, runName);
  assert.ok(rows[0].demo);
  res = runCli(["history", "--out", outRoot, "--search", "不存在的关键词"], dir);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /没有匹配/);
  res = runCli(["history", "--out", path.join(dir, "empty-reports")], dir);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /还没有报告目录/);
});

test("server: dashboard page at /, /ui, /dashboard; shell is public while API needs token", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true, token: "tok-123" });
  try {
    for (const p of ["/", "/ui", "/dashboard"]) {
      const res = await fetch(srv.url + p);
      assert.equal(res.status, 200, p);
      assert.match(res.headers.get("content-type") || "", /text\/html/);
      const html = await res.text();
      assert.match(html, /评审控制台/);
      assert.match(html, /\/api\/review/);
      assert.match(html, /\/api\/reports/);
    }
    assert.equal((await fetch(srv.url + "/api/models")).status, 401);
    assert.equal((await fetch(srv.url + "/api/models", { headers: { authorization: "Bearer tok-123" } })).status, 200);
    assert.equal((await fetch(srv.url + "/health")).status, 401);
  } finally {
    await srv.close();
  }
});
