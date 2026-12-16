import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMockServer } from "./helpers/mock-server.js";
import { chatCompletion } from "../src/providers.js";
import { runCouncil } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { TaskManager } from "../src/tasks.js";
import { startApiServer } from "../src/server.js";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";

process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

function tmpDir(prefix = "pst-tasks-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("providers: reasoning_content / reasoning are captured; content fallback avoids duplication", async () => {
  const reply = (message) => async (rec, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", ...message } }], usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 } }));
  };
  const agent = (url) => ({ name: "T", baseUrl: url, model: "m", apiKey: "k" });

  const m1 = await startMockServer(reply({ content: "正式回复", reasoning_content: "这是思考过程" }));
  try {
    const out = await chatCompletion({ agent: agent(m1.url), messages: [{ role: "user", content: "hi" }], options: { retries: 0 } });
    assert.equal(out.content, "正式回复");
    assert.equal(out.reasoning, "这是思考过程");
  } finally {
    await m1.close();
  }

  const m2 = await startMockServer(reply({ content: "答案", reasoning: "openrouter 风格思考" }));
  try {
    const out = await chatCompletion({ agent: agent(m2.url), messages: [{ role: "user", content: "hi" }], options: { retries: 0 } });
    assert.equal(out.content, "答案");
    assert.equal(out.reasoning, "openrouter 风格思考");
  } finally {
    await m2.close();
  }

  const m3 = await startMockServer(reply({ content: "", reasoning_content: "只有思考内容" }));
  try {
    const out = await chatCompletion({ agent: agent(m3.url), messages: [{ role: "user", content: "hi" }], options: { retries: 0 } });
    assert.equal(out.content, "只有思考内容");
    assert.equal(out.reasoning, null);
  } finally {
    await m3.close();
  }
});

test("council: per-stage reasoning + content flow into meta, events and the cache", async () => {
  // demo 模式：模拟思考过程 + 事件里带 content/reasoning
  const events = [];
  const demo = await runCouncil({
    docText: "# 思考过程测试\n\n- 目标：验证事件与 meta",
    docName: "think.md",
    config: demoConfig({ rounds: 2 }),
    outRoot: tmpDir(),
    cwd: tmpDir(),
    onEvent: (e) => events.push(e),
  });
  assert.match(demo.meta.stages.reviews[0].reasoning, /演示思考过程/);
  assert.match(demo.meta.stages.final.reasoning, /演示思考过程/);
  const resultEvents = events.filter((e) => e.type === "result");
  assert.ok(resultEvents.length >= 5);
  assert.ok(resultEvents.every((e) => e.ok === false || (typeof e.content === "string" && e.content.length > 0)));
  const reviewEv = resultEvents.find((e) => e.stage === "review");
  assert.match(reviewEv.reasoning, /演示思考过程/);
  assert.ok(reviewEv.content.length > 20);

  // 真实通道（mock LLM）：reasoning 写入 meta；二次运行命中缓存仍带 reasoning
  const mock = await startMockServer(async (rec, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        choices: [{ index: 0, message: { role: "assistant", content: "# 汇总\n\n结论正文", reasoning_content: "先看目标再看风险" } }],
        usage: { prompt_tokens: 5, completion_tokens: 6, total_tokens: 11 },
      })
    );
  });
  try {
    const cwd = tmpDir();
    const config = resolveConfig({
      reviewers: [{ name: "Alpha", baseUrl: mock.url, model: "m-alpha", apiKeyEnv: "PST_T_KEY" }],
      chairman: "Alpha",
      options: { rounds: 1, retries: 0, cacheDir: "task-cache", html: false, docx: false },
    });
    const common = { docText: "# 缓存测试\n\n正文内容", docName: "cache.md", config, outRoot: path.join(cwd, "reports"), cwd, env: { ...process.env, PST_T_KEY: "k" }, fetchImpl: fetch };
    const r1 = await runCouncil(common);
    assert.equal(r1.meta.stages.reviews[0].reasoning, "先看目标再看风险");
    assert.equal(r1.meta.stages.final.reasoning, "先看目标再看风险");
    const events2 = [];
    const r2 = await runCouncil({ ...common, onEvent: (e) => events2.push(e) });
    assert.equal(r2.meta.stages.reviews[0].cached, true);
    assert.equal(r2.meta.stages.reviews[0].reasoning, "先看目标再看风险");
    const cachedEv = events2.find((e) => e.type === "result" && e.stage === "review");
    assert.equal(cachedEv.reasoning, "先看目标再看风险");
    assert.equal(cachedEv.content, "# 汇总\n\n结论正文");
  } finally {
    await mock.close();
  }
});

test("TaskManager: queue, live events, persistence, restart interruption and clearFinished", async () => {
  const dir = path.join(tmpDir(), "tasks");
  const gate = {};
  const manager = new TaskManager({ dir, concurrency: 1 });
  const agents = { reviewers: [{ name: "A", model: "m" }], chairman: { name: "A", model: "m" } };
  const run = (title, waitFor) => async (onEvent) => {
    onEvent({ type: "stage", stage: "review", message: "① 独立评审" });
    onEvent({ type: "result", stage: "review", name: "A", model: "m", ok: true, durationMs: 12, content: "评审正文 " + title, reasoning: "思考 " + title });
    if (waitFor) await new Promise((resolve) => { gate[title] = resolve; });
    onEvent({ type: "stage", stage: "final", message: "③ 主席汇总" });
    onEvent({ type: "result", stage: "final", name: "A", model: "m", ok: true, durationMs: 7, content: "汇总 " + title, reasoning: "主席思考" });
    return { run: "run-" + title, title: "标题 " + title, stats: { chairman: { parsed: true, verdict: "pass" } }, meta: { demo: true }, htmlPath: null };
  };
  const t1 = manager.create({ title: "任务一", docName: "a.md", agents, options: { rounds: 2 }, run: run("一", true) });
  const t2 = manager.create({ title: "任务二", docName: "b.md", agents, options: { rounds: 1 }, run: run("二", false) });
  await sleep(30);
  assert.equal(manager.get(t1.id).status, "running");
  assert.equal(manager.get(t2.id).status, "queued");
  const mid = manager.get(t1.id);
  const midResults = mid.events.filter((e) => e.type === "result");
  assert.equal(midResults.length, 1);
  assert.equal(midResults[0].content, "评审正文 一");
  assert.equal(midResults[0].reasoning, "思考 一");

  gate["一"]();
  for (let i = 0; i < 60; i++) {
    await sleep(20);
    if (manager.get(t1.id).status === "done" && manager.get(t2.id).status === "done") break;
  }
  const done1 = manager.get(t1.id);
  assert.equal(done1.status, "done");
  assert.equal(done1.title, "标题 一");
  assert.equal(done1.result.run, "run-一");
  assert.equal(done1.result.title, "标题 一");
  const list = manager.list();
  assert.equal(list.length, 2);
  const sum1 = list.find((t) => t.id === t1.id);
  assert.equal(sum1.status, "done");
  assert.equal(sum1.events, undefined, "finished summaries omit events");
  assert.equal(sum1.result, undefined, "summaries omit result payload");
  assert.equal(list.find((t) => t.id === t2.id).status, "done");

  // 重启后：已完成任务仍在；运行中的任务标记为中断
  const files = fs.readdirSync(dir);
  assert.equal(files.length, 2);
  const fakeRunning = JSON.parse(fs.readFileSync(path.join(dir, files[0]), "utf8"));
  fakeRunning.id = "task-interrupted-0001";
  fakeRunning.status = "running";
  fakeRunning.finishedAt = null;
  fakeRunning.events = [];
  fs.writeFileSync(path.join(dir, "task-interrupted-0001.json"), JSON.stringify(fakeRunning));
  const manager2 = new TaskManager({ dir });
  const loaded = manager2.list();
  assert.equal(loaded.filter((t) => t.status === "done").length, 2);
  const broken = manager2.get("task-interrupted-0001");
  assert.equal(broken.status, "error");
  assert.match(broken.error, /中断/);

  const removed = manager2.clearFinished();
  assert.equal(removed, 3);
  assert.equal(manager2.list().length, 0);
  assert.equal(fs.readdirSync(dir).length, 0);
});

test("HTTP /api/tasks: async review lifecycle, live events, details endpoint, validation and clear", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, cwd, demo: true });
  try {
    const bad = await fetch(srv.url + "/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "# x", only: ["不存在的评审"] }) });
    assert.equal(bad.status, 400);
    const list0 = await (await fetch(srv.url + "/api/tasks")).json();
    assert.equal(list0.tasks.length, 0);

    const createRes = await fetch(srv.url + "/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "# 异步任务测试\n\n- 目标 A\n- 目标 B", rounds: 2 }) });
    const created = await createRes.json();
    assert.equal(createRes.status, 202, JSON.stringify(created));
    const id = created.task.id;
    assert.match(id, /^task-/);
    assert.deepEqual(created.task.agents.reviewers.map((r) => r.name), ["模拟评审 A", "模拟评审 B", "模拟评审 C"]);
    assert.equal(created.task.agents.chairman.name, "模拟主席");

    let task = null;
    for (let i = 0; i < 100; i++) {
      await sleep(40);
      task = (await (await fetch(srv.url + "/api/tasks/" + id)).json()).task;
      if (task.status === "done" || task.status === "error") break;
    }
    assert.equal(task.status, "done", task.error || "");
    assert.ok(task.result && task.result.run, "result payload stored");
    assert.equal(task.result.meta.demo, true);
    const resultEvents = task.events.filter((e) => e.type === "result");
    assert.ok(resultEvents.some((e) => e.stage === "review" && typeof e.content === "string" && e.content.length > 0));
    assert.ok(resultEvents.some((e) => e.stage === "critiques"));
    assert.ok(resultEvents.every((e) => e.stage === "final" || e.ok === false || (e.content && e.reasoning)));
    assert.match(resultEvents.find((e) => e.stage === "final").reasoning, /演示思考过程/);
    assert.ok(Array.isArray(task.events.filter((e) => e.type === "stage")));

    const list = (await (await fetch(srv.url + "/api/tasks")).json()).tasks;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, id);
    assert.equal(list[0].status, "done");
    assert.equal(list[0].events, undefined);
    assert.equal(list[0].title, "异步任务测试");

    // 报告详情端点：逐 AI 内容 + 思考过程
    const run = encodeURIComponent(task.result.run);
    const details = await (await fetch(srv.url + "/api/reports/" + run + "/details")).json();
    assert.equal(details.ok, true);
    assert.equal(details.stages.reviews.length, 3);
    assert.equal(details.stages.critiques.length, 3);
    assert.equal(details.stages.final.length, 1);
    assert.ok(details.stages.reviews[0].content.length > 20);
    assert.match(details.stages.reviews[0].reasoning, /演示思考过程/);
    assert.ok(details.stages.final[0].content.includes("合并评审意见"));
    assert.equal((await fetch(srv.url + "/api/reports/no-such-run/details")).status, 404);

    assert.equal((await fetch(srv.url + "/api/tasks/task-nope")).status, 404);

    const cleared = await (await fetch(srv.url + "/api/tasks/clear", { method: "POST", body: "{}" })).json();
    assert.equal(cleared.removed, 1);
    assert.equal(cleared.tasks.length, 0);

    // 同步 /api/review 仍可用（向后兼容）
    const sync = await fetch(srv.url + "/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "# 同步接口\n\n内容", rounds: 1 }) });
    assert.equal(sync.status, 200);
    assert.ok((await sync.json()).run);
  } finally {
    await srv.close();
  }
});

test("desktop UI exposes sidebar task list, live per-AI process and history process view", () => {
  const html = renderDesktopAppHtml({ version: "0.0.0" });
  for (const needle of ["side-tasks", 'id="task-list"', "tasks-clear", "/api/tasks", "buildProcessHtml", "aiCardHtml", "stage-stepper", "思考过程", "评审与思考过程（逐 AI）", "data-process", "/details", "ai-think", "ai-skeleton", "task-live-card"]) {
    assert.ok(html.includes(needle), `desktop UI should include ${needle}`);
  }
  new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
});
