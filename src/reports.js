import fs from "node:fs";
import path from "node:path";

export function listReportRuns(outRoot) {
  let entries;
  try {
    entries = fs.readdirSync(outRoot, { withFileTypes: true });
  } catch {
    return { exists: false, runs: [] };
  }
  const runs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(outRoot, entry.name);
    if (!fs.existsSync(path.join(dir, "final-review.md"))) continue;
    let meta = null;
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
    } catch {
      // meta.json is optional
    }
    runs.push({
      run: entry.name,
      dir,
      title: meta?.document?.title || "",
      startedAt: meta?.startedAt || "",
      verdict: meta?.stats?.chairman?.verdict || null,
      followUp: Boolean(meta?.followUp),
      demo: Boolean(meta?.demo),
      hasHtml: fs.existsSync(path.join(dir, "report.html")),
      chairman: typeof meta?.chairman === "string" ? meta.chairman : "",
      reviewers: Array.isArray(meta?.stages?.reviews) ? meta.stages.reviews.map((r) => r.name).filter(Boolean) : [],
      meta,
    });
  }
  runs.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  return { exists: true, runs };
}

export function resolveReportRun(outRoot, run) {
  const name = typeof run === "string" ? run.trim() : "";
  if (!name) throw new Error("缺少报告目录名");
  const root = path.resolve(outRoot);
  const dir = path.resolve(root, name);
  if (dir === root || !dir.startsWith(root + path.sep)) throw new Error("非法的报告目录名");
  if (!fs.existsSync(path.join(dir, "final-review.md"))) throw new Error(`找不到报告：${name}`);
  return dir;
}
