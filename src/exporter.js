import fs from "node:fs";
import path from "node:path";
import { exportDocx } from "./docx.js";
import { stripGeneratedHeader } from "./parse.js";

export const EXPORT_FORMATS = ["md", "html", "docx"];

export function exportReport(runDir, { format = "docx" } = {}) {
  const fmt = String(format || "docx").trim().toLowerCase();
  if (!EXPORT_FORMATS.includes(fmt)) throw new Error("format 只能是 md、html 或 docx");
  let dir = path.resolve(runDir);
  try {
    if (fs.statSync(dir).isFile()) dir = path.dirname(dir);
  } catch {
    throw new Error(`找不到报告：${runDir}`);
  }
  const finalPath = path.join(dir, "final-review.md");
  if (!fs.existsSync(finalPath)) throw new Error(`找不到报告（缺少 final-review.md）：${runDir}`);
  let meta = null;
  try {
    meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
  } catch {
    // meta.json is optional
  }

  if (fmt === "md") {
    return { format: fmt, data: fs.readFileSync(finalPath), contentType: "text/markdown; charset=utf-8", ext: "md", defaultFile: "final-review.md" };
  }
  if (fmt === "html") {
    const htmlPath = path.join(dir, "report.html");
    if (!fs.existsSync(htmlPath)) throw new Error("该报告没有 report.html（可能运行时使用了 --no-html）");
    return { format: fmt, data: fs.readFileSync(htmlPath), contentType: "text/html; charset=utf-8", ext: "html", defaultFile: "report.html" };
  }
  const docxPath = path.join(dir, "final-review.docx");
  let data;
  if (fs.existsSync(docxPath)) {
    data = fs.readFileSync(docxPath);
  } else {
    const markdown = stripGeneratedHeader(fs.readFileSync(finalPath, "utf8"));
    data = exportDocx({ title: meta?.document?.title || path.basename(dir), markdown, meta });
    try {
      fs.writeFileSync(docxPath, data);
    } catch {
      // best-effort cache next to the report
    }
  }
  return {
    format: fmt,
    data,
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: "docx",
    defaultFile: "final-review.docx",
  };
}
