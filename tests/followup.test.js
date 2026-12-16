import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCouncil } from "../src/council.js";
import { demoConfig } from "../src/config.js";
import { formatChecklist, loadPreviousReport } from "../src/followup.js";

const DOC1 = "# 校园二手书方案\n\n## 目标\n\n- 条目一\n- 条目二\n- 条目三\n\n正文。";
const DOC2 = "# 校园二手书方案 v2\n\n## 目标（修订）\n\n- 已量化指标：首月 500 单\n- 条目二\n- 条目三\n\n新正文。";

test("demo: follow-up run verifies the previous checklist and produces resolution stats", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "pst-fu-"));
  const outRoot = path.join(cwd, "reports");
  const first = await runCouncil({ docText: DOC1, docName: "方案.md", config: demoConfig(), outRoot, cwd });
  assert.equal(first.stats.chairman.parsed, true);
  assert.ok(first.stats.chairman.issues.length >= 3);
  assert.ok(fs.existsSync(first.htmlPath));

  const second = await runCouncil({
    docText: DOC2,
    docName: "方案v2.md",
    config: demoConfig(),
    outRoot,
    cwd,
    followUpTarget: first.runDir,
  });
  assert.ok(second.meta.followUp);
  assert.equal(second.meta.followUp.from, first.runDir);
  assert.equal(second.meta.followUp.checklistCount, first.stats.chairman.issues.length);
  const fu = second.stats.followUp;
  assert.ok(fu);
  assert.equal(fu.total, first.stats.chairman.issues.length);
  assert.ok(fu.resolved >= 1 && fu.partial >= 1);
  const finalText = fs.readFileSync(second.finalPath, "utf8");
  assert.match(finalText, /复审/);
  assert.match(finalText, /核销/);
  assert.match(finalText, /<!-- 由 评审团/);
  const html = fs.readFileSync(second.htmlPath, "utf8");
  assert.match(html, /复审/);
  assert.match(html, /复审解决率/);
});

test("loadPreviousReport extracts checklists from meta stats, inline JSON, or markdown checkboxes", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pst-fu-"));
  fs.writeFileSync(path.join(dir, "final-review.md"), "# final", "utf8");
  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({
      document: { title: "T" },
      stats: { chairman: { issues: [{ severity: "P0", title: "问题甲", suggestion: "改甲" }, { severity: "P1", title: "问题乙" }] } },
    }),
    "utf8"
  );
  let prev = loadPreviousReport(dir);
  assert.equal(prev.checklist.length, 2);
  assert.equal(prev.checklist[0].id, "C1");
  assert.equal(prev.checklist[0].title, "问题甲");
  assert.equal(prev.checklist[0].suggestion, "改甲");
  assert.equal(prev.previousTitle, "T");

  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "pst-fu-"));
  fs.writeFileSync(
    path.join(dir2, "final-review.md"),
    '# X\n\n```json\n{"verdict":"revise","issues":[{"severity":"P0","title":"内联问题"}]}\n```\n',
    "utf8"
  );
  prev = loadPreviousReport(dir2);
  assert.equal(prev.checklist.length, 1);
  assert.equal(prev.checklist[0].title, "内联问题");

  const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), "pst-fu-"));
  fs.writeFileSync(
    path.join(dir3, "final-review.md"),
    "# Y\n\n## 行动清单\n- [ ] P0 补充指标\n- [x] P1 裁剪范围\n",
    "utf8"
  );
  prev = loadPreviousReport(path.join(dir3, "final-review.md"));
  assert.equal(prev.checklist.length, 2);
  assert.equal(prev.checklist[0].title, "补充指标");

  assert.throws(() => loadPreviousReport(path.join(dir3, "nope-dir")), /找不到上一轮报告/);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "pst-fu-"));
  assert.throws(() => loadPreviousReport(empty), /缺少 final-review\.md/);
});

test("formatChecklist renders items and falls back to an excerpt", () => {
  const text = formatChecklist([{ id: "C1", severity: "P0", title: "甲", suggestion: "改甲" }]);
  assert.match(text, /- \[P0\] C1 甲 —— 修改建议：改甲/);
  const fallback = formatChecklist([], "上一轮意见正文", "en");
  assert.match(fallback, /No structured checklist/);
  assert.match(fallback, /上一轮意见正文/);
});
