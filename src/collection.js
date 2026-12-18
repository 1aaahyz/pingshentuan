import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { readZip } from "./zip.js";
import { readDocx } from "./docx.js";

export const COLLECTION_LIMITS = {
  maxFiles: 300,
  maxFileBytes: 2 * 1024 * 1024,
  maxTotalBytes: 8 * 1024 * 1024,
  maxDepth: 8,
  maxZipBytes: 64 * 1024 * 1024,
};

export const COLLECTION_TEXT_EXTS = new Set([
  ".md", ".markdown", ".mdx", ".txt", ".text", ".rst", ".adoc", ".tex",
  ".csv", ".tsv", ".json", ".yaml", ".yml", ".xml", ".log", ".toml", ".ini",
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".java", ".go", ".rs",
  ".c", ".h", ".cpp", ".hpp", ".cs", ".rb", ".php", ".swift", ".kt", ".sh",
  ".bash", ".ps1", ".sql", ".css", ".scss", ".vue", ".svelte",
]);

const HTML_EXTS = new Set([".html", ".htm"]);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const ARCHIVE_EXTS = new Set([".rar", ".7z", ".tar", ".gz", ".tgz", ".bz2", ".xz"]);

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".svn", ".hg", "__pycache__", ".venv", "venv",
  ".idea", ".vscode", ".next", ".nuxt", ".svelte-kit", ".cache", ".turbo",
  "coverage", "dist", "build", "target", ".pytest_cache", ".mypy_cache",
]);
const SKIP_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

export function isArchiveExt(ext) {
  return ARCHIVE_EXTS.has(String(ext || "").toLowerCase());
}

function sniffImage(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

function normalizeEntryName(raw) {
  let name = String(raw || "").replace(/\\/g, "/");
  while (name.startsWith("./")) name = name.slice(2);
  return name;
}

function isUnsafeEntryName(name) {
  if (!name || name.startsWith("/") || /^[A-Za-z]:/.test(name)) return true;
  return name.split("/").some((seg) => seg === "..");
}

function shouldSkipPath(rel) {
  const parts = rel.split("/").filter(Boolean);
  if (!parts.length) return true;
  const fileName = parts[parts.length - 1];
  if (SKIP_FILES.has(fileName)) return true;
  if (parts.some((seg) => seg.startsWith("."))) return true;
  if (fileName.startsWith("~$")) return true;
  return parts.slice(0, -1).some((dir) => SKIP_DIRS.has(dir));
}

export function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|header|footer|blockquote|pre)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function resolveLimits(options = {}) {
  const num = (v, def) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : def);
  return {
    maxFiles: num(options.maxFiles, COLLECTION_LIMITS.maxFiles),
    maxFileBytes: num(options.maxFileBytes, COLLECTION_LIMITS.maxFileBytes),
    maxTotalBytes: num(options.maxTotalBytes, COLLECTION_LIMITS.maxTotalBytes),
    maxDepth: num(options.maxDepth, COLLECTION_LIMITS.maxDepth),
    maxImages: num(options.maxImages, 6),
    maxImageBytes: num(options.maxImageBytes, 4 * 1024 * 1024),
    maxZipBytes: num(options.maxZipBytes, COLLECTION_LIMITS.maxZipBytes),
    docxImages: Boolean(options.docxImages),
  };
}

function createBuilder(opts) {
  const state = {
    files: [],
    images: [],
    seenImages: new Set(),
    skippedOther: 0,
    skippedLimit: 0,
    skippedEmpty: 0,
    skippedInvalid: 0,
    totalTextBytes: 0,
    warnings: [],
  };

  function acceptImage(rel, buffer) {
    const mime = sniffImage(buffer);
    if (!mime) {
      state.skippedInvalid++;
      return;
    }
    if (buffer.length > opts.maxImageBytes) {
      state.skippedLimit++;
      return;
    }
    const sha = crypto.createHash("sha256").update(buffer).digest("hex");
    if (state.seenImages.has(sha)) return;
    if (state.images.length >= opts.maxImages) {
      state.skippedLimit++;
      state.warnings.push(`图片数量超过上限 ${opts.maxImages}，已忽略：${rel}`);
      return;
    }
    state.seenImages.add(sha);
    state.images.push({ name: path.posix.basename(rel), mimeType: mime, buffer });
  }

  function addText(rel, rawText) {
    const text = String(rawText || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
    if (!text) {
      state.skippedEmpty++;
      return;
    }
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes > opts.maxFileBytes || state.files.length >= opts.maxFiles || state.totalTextBytes + bytes > opts.maxTotalBytes) {
      state.skippedLimit++;
      return;
    }
    state.totalTextBytes += bytes;
    state.files.push({ rel, text });
  }

  function addBuffer(rel, buffer) {
    const ext = path.posix.extname(rel).toLowerCase();
    if (IMAGE_EXTS.has(ext)) {
      acceptImage(rel, buffer);
      return;
    }
    if (ext === ".docx") {
      let parsed;
      try {
        parsed = readDocx(buffer);
      } catch {
        state.skippedInvalid++;
        return;
      }
      if (opts.docxImages && parsed.images && parsed.images.length) {
        for (const img of parsed.images) acceptImage(`${rel}/${img.name}`, img.buffer);
      }
      addText(rel, parsed.text);
      return;
    }
    if (HTML_EXTS.has(ext)) {
      addText(rel, htmlToText(buffer.toString("utf8")));
      return;
    }
    if (COLLECTION_TEXT_EXTS.has(ext)) {
      if (buffer.subarray(0, Math.min(buffer.length, 8192)).includes(0)) {
        state.skippedOther++;
        return;
      }
      addText(rel, buffer.toString("utf8"));
      return;
    }
    state.skippedOther++;
  }

  return { state, addBuffer };
}

function buildResult(builder, opts, { kind, label, sourceLabel }) {
  const s = builder.state;
  s.files.sort((a, b) => a.rel.localeCompare(b.rel));
  if (s.skippedLimit) s.warnings.push(`「${label}」有 ${s.skippedLimit} 个文件因数量或大小上限未收录`);
  if (!s.files.length && !s.images.length) {
    throw new Error(`「${label}」中没有可评审的内容（支持 Markdown / 纯文本 / .docx / HTML / 代码文件 / 图片）`);
  }
  const parts = [];
  parts.push(`# 文档集合：${label}`);
  parts.push("");
  parts.push(`> 来源：${sourceLabel}（${kind === "folder" ? "文件夹" : "ZIP 压缩包"}）`);
  const totalChars = s.files.reduce((n, f) => n + f.text.length, 0);
  let collectedLine = `> 已收录 ${s.files.length} 个文件${s.files.length ? `（共 ${totalChars} 字符）` : ""}`;
  if (s.images.length) collectedLine += `，附带 ${s.images.length} 张图片（${s.images.map((im) => im.name).join("、")}）`;
  parts.push(collectedLine);
  const ignored = [];
  if (s.skippedOther) ignored.push(`非文本/不支持 ${s.skippedOther} 个`);
  if (s.skippedEmpty) ignored.push(`空文件 ${s.skippedEmpty} 个`);
  if (s.skippedInvalid) ignored.push(`无法解析 ${s.skippedInvalid} 个`);
  if (s.skippedLimit) ignored.push(`超过数量或大小上限 ${s.skippedLimit} 个`);
  if (ignored.length) parts.push(`> 已忽略：${ignored.join("，")}`);
  parts.push("");
  if (s.files.length) {
    parts.push("## 文件清单");
    parts.push("");
    s.files.forEach((f, i) => {
      parts.push(`${i + 1}. \`${f.rel}\`（${f.text.split("\n").length} 行 / ${f.text.length} 字符）`);
    });
    parts.push("");
    s.files.forEach((f, i) => {
      parts.push("---");
      parts.push("");
      parts.push(`## 文件 ${i + 1} / ${s.files.length}：\`${f.rel}\``);
      parts.push("");
      parts.push(f.text);
      parts.push("");
    });
  }
  return {
    kind,
    docName: label,
    docText: parts.join("\n").trimEnd() + "\n",
    images: s.images,
    warnings: s.warnings,
    stats: {
      files: s.files.length,
      images: s.images.length,
      skippedOther: s.skippedOther,
      skippedLimit: s.skippedLimit,
      skippedEmpty: s.skippedEmpty,
      skippedInvalid: s.skippedInvalid,
    },
  };
}

export function collectFolder(folderPath, options = {}) {
  const opts = resolveLimits(options);
  const absRoot = path.resolve(String(folderPath));
  let rootStat;
  try {
    rootStat = fs.statSync(absRoot);
  } catch {
    throw new Error(`找不到文件夹：${folderPath}`);
  }
  if (!rootStat.isDirectory()) throw new Error(`不是文件夹：${folderPath}`);
  const label = path.basename(absRoot) || "documents";
  const builder = createBuilder(opts);

  const walk = (absDir, relDir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch (err) {
      if (depth === 0) throw new Error(`无法读取文件夹：${err.message}`);
      builder.state.skippedInvalid++;
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (ent.isSymbolicLink()) continue;
      const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        if (ent.name.startsWith(".") || SKIP_DIRS.has(ent.name)) continue;
        if (depth >= opts.maxDepth) {
          builder.state.skippedLimit++;
          continue;
        }
        walk(path.join(absDir, ent.name), rel, depth + 1);
        continue;
      }
      if (!ent.isFile()) continue;
      if (SKIP_FILES.has(ent.name) || ent.name.startsWith(".") || ent.name.startsWith("~$")) continue;
      const ext = path.extname(ent.name).toLowerCase();
      const isImage = IMAGE_EXTS.has(ext);
      const isDocLike = ext === ".docx" || HTML_EXTS.has(ext) || COLLECTION_TEXT_EXTS.has(ext);
      if (!isImage && !isDocLike) {
        builder.state.skippedOther++;
        continue;
      }
      const full = path.join(absDir, ent.name);
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        builder.state.skippedInvalid++;
        continue;
      }
      if (isImage) {
        if (stat.size > opts.maxImageBytes) {
          builder.state.skippedLimit++;
          continue;
        }
      } else {
        if (stat.size > opts.maxFileBytes || builder.state.files.length >= opts.maxFiles || builder.state.totalTextBytes + stat.size > opts.maxTotalBytes) {
          builder.state.skippedLimit++;
          continue;
        }
      }
      let buf;
      try {
        buf = fs.readFileSync(full);
      } catch {
        builder.state.skippedInvalid++;
        continue;
      }
      builder.addBuffer(rel, buf);
    }
  };
  walk(absRoot, "", 0);
  return buildResult(builder, opts, { kind: "folder", label, sourceLabel: absRoot });
}

export function collectZip(zipPath, options = {}) {
  const opts = resolveLimits(options);
  const abs = path.resolve(String(zipPath));
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    throw new Error(`找不到压缩包：${zipPath}`);
  }
  if (!stat.isFile()) throw new Error(`不是压缩包文件：${zipPath}`);
  if (stat.size > opts.maxZipBytes) {
    throw new Error(`压缩包过大：${(stat.size / 1024 / 1024).toFixed(1)}MB（上限 ${Math.round(opts.maxZipBytes / 1024 / 1024)}MB）`);
  }
  const label = path.basename(abs);
  const builder = createBuilder(opts);
  let plannedFiles = 0;
  let plannedTextBytes = 0;
  let plannedImageCount = 0;
  let plannedImageBytes = 0;
  let entries;
  try {
    entries = readZip(fs.readFileSync(abs), {
      maxEntryBytes: Math.max(opts.maxFileBytes, opts.maxImageBytes),
      filter: (rawName, info) => {
        const rel = normalizeEntryName(rawName);
        if (!rel || rel.endsWith("/")) return false;
        if (isUnsafeEntryName(rel) || shouldSkipPath(rel)) return false;
        const ext = path.posix.extname(rel).toLowerCase();
        if (IMAGE_EXTS.has(ext)) {
          if (info.size > opts.maxImageBytes || plannedImageCount >= opts.maxImages || plannedImageBytes + info.size > opts.maxImageBytes * opts.maxImages) {
            builder.state.skippedLimit++;
            return false;
          }
          plannedImageCount++;
          plannedImageBytes += info.size;
          return true;
        }
        if (ext === ".docx" || HTML_EXTS.has(ext) || COLLECTION_TEXT_EXTS.has(ext)) {
          if (info.size > opts.maxFileBytes || plannedFiles >= opts.maxFiles || plannedTextBytes + info.size > opts.maxTotalBytes) {
            builder.state.skippedLimit++;
            return false;
          }
          plannedFiles++;
          plannedTextBytes += info.size;
          return true;
        }
        builder.state.skippedOther++;
        return false;
      },
    });
  } catch (err) {
    throw new Error(`读取 ZIP 失败：${err.message || err}`);
  }
  const list = [...entries.values()]
    .map((entry) => ({ rel: normalizeEntryName(entry.name), data: entry.data }))
    .sort((a, b) => a.rel.localeCompare(b.rel));
  for (const item of list) builder.addBuffer(item.rel, item.data);
  return buildResult(builder, opts, { kind: "zip", label, sourceLabel: abs });
}
