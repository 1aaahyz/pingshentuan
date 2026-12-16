import fs from "node:fs";
import path from "node:path";
import { parseStructured } from "./parse.js";

export function resolveReportDir(target) {
  const abs = path.resolve(target);
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    throw new Error(`找不到上一轮报告：${target}`);
  }
  return stat.isDirectory() ? abs : path.dirname(abs);
}

function checklistFromIssues(issues) {
  return issues
    .filter((it) => it && typeof it === "object")
    .map((it, i) => ({
      id: `C${i + 1}`,
      severity: String(it.severity || "P1").toUpperCase(),
      title: String(it.title || it.problem || "未命名问题"),
      suggestion: String(it.suggestion || ""),
    }));
}

function checklistFromCheckboxes(finalText) {
  const items = [];
  for (const line of String(finalText || "").split(/\r?\n/)) {
    const m = /^\s*[-*]\s*\[[ xX]\]\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    items.push({
      id: `A${items.length + 1}`,
      severity: "P1",
      title: m[1].replace(/^P[0-2][:：\s.-]+/i, ""),
      suggestion: "",
    });
  }
  return items;
}

export function loadPreviousReport(target) {
  const dir = resolveReportDir(target);
  const finalPath = path.join(dir, "final-review.md");
  if (!fs.existsSync(finalPath)) {
    throw new Error(`上一轮报告目录中缺少 final-review.md：${dir}`);
  }
  const finalText = fs.readFileSync(finalPath, "utf8");
  let meta = null;
  try {
    meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
  } catch {
    // meta.json is optional
  }

  let checklist = [];
  const statsIssues = meta?.stats?.chairman?.issues;
  if (Array.isArray(statsIssues) && statsIssues.length) {
    checklist = checklistFromIssues(statsIssues);
  }
  if (!checklist.length) {
    const parsed = parseStructured(finalText, { expectKeys: ["issues"] });
    if (parsed.ok && Array.isArray(parsed.data.issues) && parsed.data.issues.length) {
      checklist = checklistFromIssues(parsed.data.issues);
    }
  }
  if (!checklist.length) {
    checklist = checklistFromCheckboxes(finalText);
  }

  return {
    dir,
    finalText,
    meta,
    checklist,
    previousTitle: meta?.document?.title || "",
    previousName: meta?.document?.name || "",
  };
}

export function formatChecklist(checklist, finalText = "", lang = "zh") {
  if (Array.isArray(checklist) && checklist.length) {
    return checklist
      .map((it) => {
        const suggestion = it.suggestion
          ? lang === "en"
            ? ` — Fix: ${it.suggestion}`
            : ` —— 修改建议：${it.suggestion}`
          : "";
        return `- [${it.severity}] ${it.id} ${it.title}${suggestion}`;
      })
      .join("\n");
  }
  const excerpt = String(finalText || "").trim().slice(0, 4000);
  const head =
    lang === "en"
      ? "(No structured checklist could be extracted from the previous report; an excerpt of the previous final review follows)\n"
      : "（未能从上一轮报告中提取结构化清单，以下为上轮最终意见节选）\n";
  return head + excerpt;
}
