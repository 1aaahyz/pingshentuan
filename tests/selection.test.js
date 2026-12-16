import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startApiServer } from "../src/server.js";
import { TOOLS, createMcpHandler } from "../src/mcp.js";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";
import { renderDashboardHtml } from "../src/dashboard.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

function tmpDir(prefix = "pst-select-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function postReview(base, body) {
  const res = await fetch(base + "/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
}

test("server: /api/review honors only + chair (subset of reviewers, independent chairman)", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, cwd, demo: true });
  try {
    // 默认：全部 3 位评审 + 配置主席
    const all = await postReview(srv.url, { text: "# 默认评审\n\n这是一份测试文档。", rounds: 2 });
    assert.equal(all.status, 200, JSON.stringify(all.json));
    assert.equal(all.json.meta.stages.reviews.length, 3);
    assert.equal(all.json.meta.stages.final.name, "模拟主席");

    // 只选 1 位评审，并指定另一位评审当主席（主席不必在 only 中）
    const picked = await postReview(srv.url, { text: "# 指定评审\n\n这是一份测试文档。", rounds: 2, only: ["模拟评审 A"], chair: "模拟评审 B" });
    assert.equal(picked.status, 200, JSON.stringify(picked.json));
    assert.equal(picked.json.meta.chairman, "模拟评审 B");
    assert.equal(picked.json.meta.stages.reviews.length, 1);
    assert.equal(picked.json.meta.stages.reviews[0].name, "模拟评审 A");
    assert.equal(picked.json.meta.stages.final.name, "模拟评审 B");
    assert.ok(picked.json.stats && picked.json.stats.chairman, "stats should be present");

    // 只选 2 位，主席用配置主席
    const two = await postReview(srv.url, { text: "# 两位评审\n\n内容。", rounds: 1, only: ["模拟评审 A", "模拟评审 C"], chair: "模拟主席" });
    assert.equal(two.status, 200, JSON.stringify(two.json));
    assert.deepEqual(two.json.meta.stages.reviews.map((r) => r.name).sort(), ["模拟评审 A", "模拟评审 C"]);
    assert.equal(two.json.meta.stages.final.name, "模拟主席");

    // 不存在的评审 / 主席 → 400
    const badOnly = await postReview(srv.url, { text: "# x", only: ["不存在的评审"] });
    assert.equal(badOnly.status, 400);
    assert.match(badOnly.json.error, /不存在/);
    const badChair = await postReview(srv.url, { text: "# x", chair: "不存在的主席" });
    assert.equal(badChair.status, 400);
    assert.match(badChair.json.error, /不存在/);
  } finally {
    await srv.close();
  }
});

test("server: /api/review followUp (HTTP re-review loop) + validation", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, cwd, demo: true });
  try {
    const first = await postReview(srv.url, { text: "# 方案 v1\n\n- 目标：提升留存\n- 问题：缺少指标", rounds: 1 });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    const run1 = first.json.run;

    const second = await postReview(srv.url, { text: "# 方案 v2\n\n- 目标：提升留存\n- 新增：次留指标 40%", rounds: 1, followUp: run1 });
    assert.equal(second.status, 200, JSON.stringify(second.json));
    assert.ok(second.json.meta.followUp, "meta.followUp should be set");
    assert.equal(path.basename(second.json.meta.followUp.from), run1);
    assert.notEqual(second.json.run, run1);

    const missing = await postReview(srv.url, { text: "# v2", followUp: "no-such-run-20260101-000000" });
    assert.equal(missing.status, 400);
    assert.match(missing.json.error, /复审失败/);

    const badType = await postReview(srv.url, { text: "# v2", followUp: 123 });
    assert.equal(badType.status, 400);
    assert.match(badType.json.error, /followUp 必须是字符串/);
  } finally {
    await srv.close();
  }
});

test("mcp: review_document supports followUp and only/chair", async () => {
  const docTool = TOOLS.find((t) => t.name === "review_document");
  assert.ok(docTool.inputSchema.properties.followUp, "review_document should declare followUp");
  assert.ok(docTool.inputSchema.properties.only);
  assert.ok(docTool.inputSchema.properties.chair);

  const cwd = tmpDir();
  const handler = createMcpHandler({ cwd, demo: true });
  const req = (id, name, args) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });

  const first = await handler.handle(req(1, "review_document", { text: "# MCP 方案 v1\n\n- 缺少指标", rounds: 1 }));
  assert.equal(first.result.isError, false, JSON.stringify(first.result));
  const m = /评审完成：(.+?final-review\.md)/.exec(first.result.content[0].text);
  assert.ok(m, "should return final review path");
  const runDir = path.dirname(m[1].trim());
  const runName = path.basename(runDir);

  const second = await handler.handle(req(2, "review_document", { text: "# MCP 方案 v2\n\n- 已补充指标", rounds: 1, followUp: runName, only: ["模拟评审 B"], chair: "模拟评审 A" }));
  assert.equal(second.result.isError, false, JSON.stringify(second.result));
  assert.match(second.result.content[0].text, /评审完成/);
  assert.match(second.result.content[0].text, /模拟评审 B\(ok\)/);
  assert.match(second.result.content[0].text, /主席：模拟评审 A/);

  const bad = await handler.handle(req(3, "review_document", { text: "# v2", followUp: "nope-missing" }));
  assert.equal(bad.result.isError, true);
  assert.match(bad.result.content[0].text, /复审失败/);
});

test("desktop UI & web console expose reviewer/chair pickers and follow-up affordances; preload exposes getPathForFile", () => {
  const desktop = renderDesktopAppHtml({ version: "0.0.0" });
  for (const needle of ["reviewer-chips", "chair-select", "reviewer-hint", "reviewer-counter", "followup-banner", "followup-cancel", "用修改稿复审", "data-followup", "getPathForFile", "dragging", "pst-compose-prefs", "Ctrl/⌘", "body.only = state.reviewers.slice()", "body.chair = state.chair", "body.followUp = state.followUp", "setupReviewers", "reviewerLine"]) {
    assert.ok(desktop.includes(needle), `desktop UI should include ${needle}`);
  }
  new Function(desktop.match(/<script>([\s\S]*?)<\/script>/)[1]);

  const consoleHtml = renderDashboardHtml({ version: "0.0.0" });
  for (const needle of ['id="reviewer-list"', 'id="chair"', "renderReviewerPicker", "body.only = only", "body.chair = $(\"chair\").value", "warn-key"]) {
    assert.ok(consoleHtml.includes(needle), `web console should include ${needle}`);
  }
  new Function(consoleHtml.match(/<script>([\s\S]*?)<\/script>/)[1]);

  const preload = fs.readFileSync(path.join(ROOT, "desktop", "preload.js"), "utf8");
  assert.match(preload, /webUtils/);
  assert.match(preload, /getPathForFile/);
  assert.match(preload, /contextBridge\.exposeInMainWorld\("pingshentuanDesktop"/);
});
