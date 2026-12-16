import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createZip } from "../src/zip.js";

// 隔离默认数据目录，避免测试/子进程写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");
const DEMO_DOC = path.join(ROOT, "examples", "demo-doc.md");

function runCli(args, cwd) {
  const res = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });
  return { code: res.status, stdout: res.stdout || "", stderr: res.stderr || "" };
}

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("cli: --version and help", () => {
  const v = runCli(["--version"], ROOT);
  assert.equal(v.code, 0);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(v.stdout.trim(), pkg.version);

  const h = runCli(["help"], ROOT);
  assert.equal(h.code, 0);
  assert.match(h.stdout, /用法/);
  assert.match(h.stdout, /pingshentuan review/);

  const noArgs = runCli([], ROOT);
  assert.equal(noArgs.code, 0);
  assert.match(noArgs.stdout, /命令/);
});

test("cli: init -> models -> doctor --demo flow in a fresh directory", () => {
  const dir = tmpDir("pst-cli-");
  const init = runCli(["init"], dir);
  assert.equal(init.code, 0, init.stderr);
  assert.match(init.stdout, /已生成/);
  assert.ok(fs.existsSync(path.join(dir, "council.config.json")));
  assert.ok(fs.existsSync(path.join(dir, ".env.example")));

  const again = runCli(["init"], dir);
  assert.equal(again.code, 2);
  assert.match(again.stderr, /已存在/);
  assert.equal(runCli(["init", "--force"], dir).code, 0);

  const models = runCli(["models"], dir);
  assert.equal(models.code, 0, models.stderr);
  assert.match(models.stdout, /评审模型/);
  assert.match(models.stdout, /DeepSeek/);
  assert.match(models.stdout, /主席/);

  const doctor = runCli(["doctor", "--demo"], dir);
  assert.equal(doctor.code, 0, doctor.stderr);
  assert.match(doctor.stdout, /连通性测试/);
  assert.match(doctor.stdout, /全部可用/);
});

test("cli: review --demo runs end-to-end and writes a report", () => {
  const dir = tmpDir("pst-cli-");
  const outRoot = path.join(dir, "my-reports");
  const res = runCli(["review", DEMO_DOC, "--demo", "--out", outRoot], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /报告已生成/);
  assert.match(res.stdout, /演示模式/);
  const runs = fs.readdirSync(outRoot);
  assert.equal(runs.length, 1);
  const finalPath = path.join(outRoot, runs[0], "final-review.md");
  assert.ok(fs.existsSync(finalPath));
  const finalText = fs.readFileSync(finalPath, "utf8");
  assert.match(finalText, /合并评审意见/);
  assert.match(finalText, /演示模式/);
  assert.match(finalText, /校园二手书/);
  const meta = JSON.parse(fs.readFileSync(path.join(outRoot, runs[0], "meta.json"), "utf8"));
  assert.equal(meta.demo, true);
  assert.equal(meta.stages.reviews.length, 3);
  assert.equal(meta.stages.critiques.length, 3);
  assert.equal(meta.stages.final.status, "ok");
});

test("cli: review --demo --dry-run prints the plan without calling models or writing files", () => {
  const dir = tmpDir("pst-cli-");
  const outRoot = path.join(dir, "never-created");
  const res = runCli(["review", DEMO_DOC, "--demo", "--dry-run", "--out", outRoot], dir);
  assert.equal(res.code, 0, res.stderr);
  assert.match(res.stdout, /评审计划/);
  assert.match(res.stdout, /估算调用次数：7/);
  assert.match(res.stdout, /第一条评审提示词预览/);
  assert.ok(!fs.existsSync(outRoot));
});

test("cli: review without config fails with an actionable message", () => {
  const dir = tmpDir("pst-cli-");
  const res = runCli(["review", DEMO_DOC], dir);
  assert.equal(res.code, 2);
  assert.match(res.stderr, /找不到配置文件/);
  assert.match(res.stderr, /init/);
});

test("cli: usage errors exit with code 2", () => {
  const dir = tmpDir("pst-cli-");
  const unknown = runCli(["review", DEMO_DOC, "--bogus"], dir);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /未知参数/);

  const missing = runCli(["review", "nope.md", "--demo"], dir);
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /找不到文档/);

  const noDoc = runCli(["review", "--demo"], dir);
  assert.equal(noDoc.code, 2);
  assert.match(noDoc.stderr, /请提供要评审的文档路径/);

  const badRounds = runCli(["review", DEMO_DOC, "--demo", "--rounds", "5"], dir);
  assert.equal(badRounds.code, 2);
  assert.match(badRounds.stderr, /--rounds 只能是 1 或 2/);

  const unknownCmd = runCli(["frobnicate"], dir);
  assert.equal(unknownCmd.code, 2);
  assert.match(unknownCmd.stderr, /未知命令/);
});

test("cli: review --demo with --template/--focus/--lang writes an English html report and stats", () => {
  const dir = tmpDir("pst-cli-");
  const outRoot = path.join(dir, "out");
  const res = runCli(
    ["review", DEMO_DOC, "--demo", "--lang", "en", "--template", "prd", "--focus", "logic,metrics", "--out", outRoot],
    dir
  );
  assert.equal(res.code, 0, res.stderr || res.stdout);
  const runs = fs.readdirSync(outRoot);
  assert.equal(runs.length, 1);
  const meta = JSON.parse(fs.readFileSync(path.join(outRoot, runs[0], "meta.json"), "utf8"));
  assert.equal(meta.options.lang, "en");
  assert.equal(meta.options.template, "prd");
  assert.deepEqual(meta.options.focus, ["logic", "metrics"]);
  const html = fs.readFileSync(path.join(outRoot, runs[0], "report.html"), "utf8");
  assert.match(html, /<html lang="en">/);
  assert.match(html, /Needs revision/);
  assert.match(res.stdout, /评审团速览/);
  assert.match(res.stdout, /report\.html/);
});

test("cli: --no-html skips the html report; invalid option values exit 2", () => {
  const dir = tmpDir("pst-cli-");
  const outRoot = path.join(dir, "out");
  const res = runCli(["review", DEMO_DOC, "--demo", "--no-html", "--out", outRoot], dir);
  assert.equal(res.code, 0, res.stderr);
  const runs = fs.readdirSync(outRoot);
  assert.ok(!fs.existsSync(path.join(outRoot, runs[0], "report.html")));
  assert.ok(fs.existsSync(path.join(outRoot, runs[0], "final-review.md")));

  for (const extra of [["--template", "nope"], ["--focus", "nope"], ["--lang", "fr"]]) {
    const bad = runCli(["review", DEMO_DOC, "--demo", ...extra], dir);
    assert.equal(bad.code, 2, `expected exit 2 for ${extra.join(" ")}`);
  }
});

test("cli: follow-up and resume work end-to-end in demo mode", () => {
  const dir = tmpDir("pst-cli-");
  const outRoot = path.join(dir, "reports");
  const first = runCli(["review", DEMO_DOC, "--demo", "--rounds", "1", "--out", outRoot], dir);
  assert.equal(first.code, 0, first.stderr || first.stdout);
  const runName = fs.readdirSync(outRoot)[0];
  const runDir = path.join(outRoot, runName);

  const outRoot2 = path.join(dir, "reports2");
  const fu = runCli(["review", DEMO_DOC, "--demo", "--rounds", "1", "--follow-up", runDir, "--out", outRoot2], dir);
  assert.equal(fu.code, 0, fu.stderr || fu.stdout);
  assert.match(fu.stdout, /复审/);
  assert.match(fu.stdout, /复审核销/);
  const fuDir = path.join(outRoot2, fs.readdirSync(outRoot2)[0]);
  const meta2 = JSON.parse(fs.readFileSync(path.join(fuDir, "meta.json"), "utf8"));
  assert.ok(meta2.followUp);
  assert.ok(meta2.stats.followUp.total >= 1);

  const resumed = runCli(["review", DEMO_DOC, "--demo", "--resume", runDir], dir);
  assert.equal(resumed.code, 0, resumed.stderr || resumed.stdout);
  assert.match(resumed.stdout, /已复用/);
  const metaResumed = JSON.parse(fs.readFileSync(path.join(runDir, "meta.json"), "utf8"));
  assert.equal(metaResumed.resumedAt.length, 1);
  assert.equal(metaResumed.stages.reviews[0].reused, true);
});

test("cli: mcp --print-config prints a pasteable snippet", () => {
  const dir = tmpDir("pst-cli-");
  const res = runCli(["mcp", "--print-config", "-c", "my-config.json"], dir);
  assert.equal(res.code, 0, res.stderr);
  const parsed = JSON.parse(res.stdout);
  const entry = parsed.mcpServers.pingshentuan;
  assert.equal(entry.command, process.execPath);
  assert.ok(entry.args.includes("mcp"));
  assert.ok(entry.args.some((a) => a.endsWith("pingshentuan.js")));
  assert.ok(entry.args.includes(path.join(dir, "my-config.json")));
});

test("cli: image attachments, image-only input, docx input, --no-docx and error paths (demo)", () => {
  const dir = tmpDir("pst-cli-");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
  const imgPath = path.join(dir, "shot.png");
  fs.writeFileSync(imgPath, png);

  const out1 = path.join(dir, "out1");
  let res = runCli(["review", DEMO_DOC, "--demo", "--rounds", "1", "--image", imgPath, "--out", out1], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /1 张图片/);
  assert.match(res.stdout, /final-review\.docx/);
  const run1 = path.join(out1, fs.readdirSync(out1)[0]);
  assert.ok(fs.existsSync(path.join(run1, "final-review.docx")));
  assert.ok(fs.existsSync(path.join(run1, "inputs")));
  const meta1 = JSON.parse(fs.readFileSync(path.join(run1, "meta.json"), "utf8"));
  assert.equal(meta1.document.images.length, 1);
  assert.match(fs.readFileSync(path.join(run1, "report.html"), "utf8"), /输入图片/);

  const out2 = path.join(dir, "out2");
  res = runCli(["review", imgPath, "--demo", "--rounds", "1", "--out", out2], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /图片输入/);

  const out3 = path.join(dir, "out3");
  res = runCli(["review", DEMO_DOC, "--demo", "--rounds", "1", "--no-docx", "--out", out3], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  const run3 = path.join(out3, fs.readdirSync(out3)[0]);
  assert.ok(!fs.existsSync(path.join(run3, "final-review.docx")));
  assert.ok(fs.existsSync(path.join(run3, "final-review.md")));

  const docxPath = path.join(dir, "input.docx");
  fs.writeFileSync(
    docxPath,
    createZip([
      {
        name: "word/document.xml",
        data: '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Word 输入标题</w:t></w:r></w:p></w:body></w:document>',
      },
      { name: "word/media/image1.png", data: png },
    ])
  );
  const out4 = path.join(dir, "out4");
  res = runCli(["review", docxPath, "--demo", "--rounds", "1", "--docx-images", "--out", out4], dir);
  assert.equal(res.code, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /Word 输入标题/);
  const run4 = path.join(out4, fs.readdirSync(out4)[0]);
  const meta4 = JSON.parse(fs.readFileSync(path.join(run4, "meta.json"), "utf8"));
  assert.equal(meta4.document.title, "Word 输入标题");
  assert.equal(meta4.document.images.length, 1);

  res = runCli(["review", DEMO_DOC, "--demo", "--image", "missing.png"], dir);
  assert.equal(res.code, 2);
  assert.match(res.stderr, /找不到图片/);

  const badServe = runCli(["serve", "--port", "abc"], dir);
  assert.equal(badServe.code, 2);
  assert.match(badServe.stderr, /--port/);
});
