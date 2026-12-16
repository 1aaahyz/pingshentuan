import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { dataPaths } from "./paths.js";
import { timestamp } from "./utils.js";

const ACTIVE = new Set(["queued", "running"]);
const MAX_REASONING = 20000;
const MAX_CONTENT = 60000;

function clip(text, limit) {
  const s = typeof text === "string" ? text : "";
  if (!s) return "";
  return s.length > limit ? `${s.slice(0, limit)}\n…（内容过长，已截断）` : s;
}

// 评审任务管理器：侧栏「任务」+ 实时过程的事件源
// - 任务状态持久化在 <数据目录>/tasks/<id>.json（已完成任务重启后仍可见）
// - 内存中按并发上限排队执行；每个任务通过 onEvent 实时累积「过程事件」（含各 AI 的评审正文与思考过程）
export class TaskManager {
  constructor({ dir = null, keep = 60, concurrency = 3, now = () => new Date() } = {}) {
    this.dir = dir || dataPaths().tasks;
    this.keep = Math.max(1, Number(keep) || 60);
    this.concurrency = Math.max(1, Number(concurrency) || 3);
    this.now = now;
    this.tasks = new Map();
    this.running = 0;
    this.load();
  }

  load() {
    let files = [];
    try {
      files = fs.readdirSync(this.dir).filter((name) => name.endsWith(".json"));
    } catch {
      return;
    }
    for (const name of files) {
      try {
        const task = JSON.parse(fs.readFileSync(path.join(this.dir, name), "utf8"));
        if (!task || typeof task !== "object" || !task.id) continue;
        if (ACTIVE.has(task.status)) {
          task.status = "error";
          task.error = "应用重启，任务已中断（可重新发起评审）";
          task.finishedAt = this.now().toISOString();
          task.updatedAt = task.finishedAt;
          this.persist(task);
        }
        this.tasks.set(task.id, task);
      } catch {
        // 跳过损坏的记录
      }
    }
    this.prune();
  }

  nextId() {
    return `task-${timestamp(this.now())}-${crypto.randomBytes(2).toString("hex")}`;
  }

  persist(task) {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const { _run, ...clean } = task;
      const file = path.join(this.dir, `${task.id}.json`);
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(clean), "utf8");
      fs.renameSync(tmp, file);
    } catch {
      // 持久化失败不影响任务执行
    }
  }

  prune() {
    const finished = [...this.tasks.values()]
      .filter((t) => !ACTIVE.has(t.status))
      .sort((a, b) => String(b.finishedAt || b.createdAt).localeCompare(String(a.finishedAt || a.createdAt)));
    for (const task of finished.slice(this.keep)) {
      this.tasks.delete(task.id);
      try {
        fs.rmSync(path.join(this.dir, `${task.id}.json`), { force: true });
      } catch {
        // ignore
      }
    }
  }

  create({ title, docName, agents = {}, options = {}, meta = {}, run } = {}) {
    const nowIso = this.now().toISOString();
    const reviewers = Array.isArray(agents.reviewers) ? agents.reviewers : [];
    const task = {
      id: this.nextId(),
      status: "queued",
      title: title || docName || "未命名任务",
      docName: docName || "",
      createdAt: nowIso,
      startedAt: null,
      finishedAt: null,
      updatedAt: nowIso,
      stage: null,
      agents: { reviewers, chairman: agents.chairman || null },
      options: options || {},
      meta: meta || {},
      progress: {
        review: { ok: 0, failed: 0, total: reviewers.length },
        critiques: { ok: 0, failed: 0, total: 0 },
        final: { ok: 0, failed: 0, total: 1 },
      },
      events: [],
      result: null,
      error: null,
      _run: run,
    };
    this.tasks.set(task.id, task);
    this.persist(task);
    this.pump();
    return task;
  }

  pump() {
    while (this.running < this.concurrency) {
      const next = [...this.tasks.values()]
        .filter((t) => t.status === "queued" && typeof t._run === "function")
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
      if (!next) break;
      this.start(next);
    }
  }

  start(task) {
    this.running += 1;
    task.status = "running";
    task.startedAt = this.now().toISOString();
    task.updatedAt = task.startedAt;
    this.persist(task);
    const done = () => {
      this.running = Math.max(0, this.running - 1);
      this.pump();
    };
    Promise.resolve()
      .then(() => task._run((event) => this.recordEvent(task, event)))
      .then((payload) => {
        const nowIso = this.now().toISOString();
        task.status = "done";
        task.result = payload;
        task.title = payload?.title || task.title;
        task.stage = "done";
        task.finishedAt = nowIso;
        task.updatedAt = nowIso;
        this.persist(task);
        this.prune();
      })
      .catch((err) => {
        const nowIso = this.now().toISOString();
        task.status = "error";
        task.error = err?.message || String(err);
        task.finishedAt = nowIso;
        task.updatedAt = nowIso;
        this.persist(task);
      })
      .finally(done);
  }

  recordEvent(task, ev) {
    if (!ev || typeof ev !== "object") return;
    const at = this.now().toISOString();
    const item = { at, type: String(ev.type || "event") };
    if (ev.message) item.message = String(ev.message);
    if (ev.stage) item.stage = String(ev.stage);
    if (ev.name) item.name = String(ev.name);
    if (ev.model) item.model = String(ev.model);
    if (ev.type === "result") {
      if (typeof ev.ok === "boolean") item.ok = ev.ok;
      if (typeof ev.durationMs === "number") item.durationMs = ev.durationMs;
      if (ev.error) item.error = String(ev.error);
      if (ev.cached) item.cached = true;
      if (ev.skipped) item.skipped = true;
      if (typeof ev.content === "string") item.content = clip(ev.content, MAX_CONTENT);
      if (typeof ev.reasoning === "string" && ev.reasoning.trim()) item.reasoning = clip(ev.reasoning, MAX_REASONING);

      const bucket = ev.stage === "critiques" ? task.progress.critiques : ev.stage === "final" || ev.stage === "chairman" || ev.stage === "chairmanFollowup" ? task.progress.final : task.progress.review;
      if (ev.ok) bucket.ok += 1;
      else bucket.failed += 1;
    }
    if (ev.type === "stage" && ev.stage === "critiques") {
      task.progress.critiques.total = task.progress.review.ok;
    }
    if (ev.stage) task.stage = String(ev.stage);
    if (ev.type === "stage" && ev.stage === "final") task.stage = "final";
    task.events.push(item);
    task.updatedAt = at;
    this.persist(task);
  }

  summary(task, { includeEvents = false } = {}) {
    const active = ACTIVE.has(task.status);
    const ch = task.result?.stats?.chairman;
    const out = {
      id: task.id,
      status: task.status,
      title: task.title,
      docName: task.docName,
      createdAt: task.createdAt,
      startedAt: task.startedAt,
      finishedAt: task.finishedAt,
      stage: task.stage,
      error: task.error,
      agents: task.agents,
      options: task.options,
      meta: task.meta,
      progress: task.progress,
      run: task.result?.run || null,
      verdict: ch && ch.parsed ? ch.verdict || null : null,
      demo: Boolean(task.result?.meta?.demo),
      hasHtml: Boolean(task.result?.htmlPath),
    };
    if (active || includeEvents) out.events = task.events;
    return out;
  }

  list() {
    const all = [...this.tasks.values()];
    const active = all.filter((t) => ACTIVE.has(t.status)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const finished = all
      .filter((t) => !ACTIVE.has(t.status))
      .sort((a, b) => String(b.finishedAt || b.createdAt).localeCompare(String(a.finishedAt || a.createdAt)));
    return [...active, ...finished].map((t) => this.summary(t));
  }

  get(id) {
    const task = this.tasks.get(String(id || ""));
    if (!task) return null;
    const out = { ...this.summary(task, { includeEvents: true }), result: task.result };
    return out;
  }

  clearFinished() {
    let removed = 0;
    for (const task of [...this.tasks.values()]) {
      if (ACTIVE.has(task.status)) continue;
      this.tasks.delete(task.id);
      try {
        fs.rmSync(path.join(this.dir, `${task.id}.json`), { force: true });
      } catch {
        // ignore
      }
      removed += 1;
    }
    return removed;
  }
}

export function isActiveTaskStatus(status) {
  return ACTIVE.has(status);
}
