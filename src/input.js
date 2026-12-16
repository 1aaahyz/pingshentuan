import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { readDocx } from "./docx.js";
import { collectFolder, collectZip, isArchiveExt } from "./collection.js";

export class InputError extends Error {
  constructor(message) {
    super(message);
    this.name = "InputError";
  }
}

export const IMAGE_MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export const IMAGE_EXT_BY_MIME = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export function isImagePath(filePath) {
  return Boolean(IMAGE_MIME_BY_EXT[path.extname(String(filePath || "")).toLowerCase()]);
}

export function sniffImageMime(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export function bufferToImage(name, mimeType, buffer) {
  return {
    name,
    mimeType,
    bytes: buffer.length,
    sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
    dataBase64: buffer.toString("base64"),
  };
}

function mbLabel(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

export async function loadImageArg(arg, { cwd = process.cwd(), maxBytes = 4 * 1024 * 1024, timeoutMs = 15000, fetchImpl = fetch } = {}) {
  const raw = String(arg ?? "").trim();
  if (!raw) throw new InputError("图片参数为空");

  if (raw.startsWith("data:")) {
    const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(raw);
    if (!m || !m[1].startsWith("image/")) throw new InputError("无法解析的图片 data URL（需要 data:image/...;base64,...）");
    const buffer = Buffer.from(m[2], "base64");
    if (!buffer.length) throw new InputError("图片 data URL 内容为空");
    if (buffer.length > maxBytes) throw new InputError(`图片过大：data URL（${mbLabel(buffer.length)}，上限 ${mbLabel(maxBytes)}）`);
    const mimeType = sniffImageMime(buffer);
    if (!mimeType) throw new InputError("不是受支持的图片格式（只支持 png / jpg / webp / gif）：data URL");
    return bufferToImage(`image${IMAGE_EXT_BY_MIME[mimeType] || ".png"}`, mimeType, buffer);
  }

  if (/^https?:\/\//i.test(raw)) {
    let res;
    try {
      res = await fetchImpl(raw, { signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      throw new InputError(`下载图片失败（${raw}）：${err?.message || err}`);
    }
    if (!res.ok) throw new InputError(`下载图片失败（HTTP ${res.status}）：${raw}`);
    let buffer;
    try {
      buffer = Buffer.from(await res.arrayBuffer());
    } catch (err) {
      throw new InputError(`读取图片响应失败（${raw}）：${err?.message || err}`);
    }
    if (buffer.length > maxBytes) throw new InputError(`图片过大：${raw}（上限 ${mbLabel(maxBytes)}）`);
    const headerMime = String(res.headers?.get?.("content-type") || "").split(";")[0].trim().toLowerCase();
    const mimeType = sniffImageMime(buffer);
    if (!mimeType) throw new InputError(`不是受支持的图片格式（只支持 png / jpg / webp / gif）：${raw}（content-type: ${headerMime || "未知"}）`);
    let name = `image${IMAGE_EXT_BY_MIME[mimeType] || ".png"}`;
    try {
      name = path.basename(new URL(raw).pathname) || name;
    } catch {
      // keep default name
    }
    return bufferToImage(name, mimeType, buffer);
  }

  const abs = path.resolve(cwd, raw);
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    throw new InputError(`找不到图片：${raw}`);
  }
  if (stat.isDirectory()) throw new InputError(`"${raw}" 是目录，不是图片`);
  if (stat.size > maxBytes) throw new InputError(`图片过大：${raw}（${mbLabel(stat.size)}，上限 ${mbLabel(maxBytes)}）`);
  const buffer = fs.readFileSync(abs);
  const mimeType = sniffImageMime(buffer);
  if (!mimeType) throw new InputError(`不是受支持的图片格式（只支持 png / jpg / webp / gif）：${raw}`);
  return bufferToImage(path.basename(abs), mimeType, buffer);
}

export async function loadReviewInput({
  docPath,
  text,
  name,
  images = [],
  docxImages = false,
  cwd = process.cwd(),
  maxImages = 6,
  maxImageBytes = 4 * 1024 * 1024,
  fetchImpl = fetch,
} = {}) {
  const limitImages = Number(maxImages) > 0 ? Number(maxImages) : 6;
  const limitBytes = Number(maxImageBytes) > 0 ? Number(maxImageBytes) : 4 * 1024 * 1024;
  const warnings = [];
  let docText = "";
  let docName = "";
  let kind = "text";
  const imageArgs = [];
  const inlineImages = [];

  if (typeof text === "string" && text.trim()) {
    docText = text.replace(/^\uFEFF/, "");
    docName = typeof name === "string" && name.trim() ? name.trim() : "api-document.md";
    kind = "text";
  } else if (typeof docPath === "string" && docPath.trim()) {
    const abs = path.resolve(cwd, docPath);
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      throw new InputError(`找不到文档：${docPath}`);
    }
    if (stat.isDirectory()) {
      let collected;
      try {
        collected = collectFolder(abs, { maxImages: limitImages, maxImageBytes: limitBytes, docxImages });
      } catch (err) {
        throw new InputError(err?.message || String(err));
      }
      docText = collected.docText;
      docName = collected.docName;
      kind = collected.kind;
      inlineImages.push(...collected.images);
      warnings.push(...collected.warnings);
    } else {
      const ext = path.extname(abs).toLowerCase();
      const base = path.basename(abs);
      if (ext === ".pdf" || ext === ".doc") {
        throw new InputError(`暂不支持 ${ext} 文件：请导出为 .docx、Markdown 或纯文本（PDF 可先复制文本另存为 .txt / .md）`);
      }
      if (ext === ".zip") {
        let collected;
        try {
          collected = collectZip(abs, { maxImages: limitImages, maxImageBytes: limitBytes, docxImages });
        } catch (err) {
          throw new InputError(err?.message || String(err));
        }
        docText = collected.docText;
        docName = collected.docName;
        kind = collected.kind;
        inlineImages.push(...collected.images);
        warnings.push(...collected.warnings);
      } else if (isArchiveExt(ext)) {
        throw new InputError(`暂不支持 ${ext} 压缩包：请解压后选择文件夹，或重新打包为 .zip`);
      } else if (IMAGE_MIME_BY_EXT[ext]) {
        kind = "image";
        docName = base;
        imageArgs.push(abs);
      } else if (ext === ".docx") {
        let parsed;
        try {
          parsed = readDocx(fs.readFileSync(abs));
        } catch (err) {
          throw new InputError(`解析 .docx 失败：${err.message}`);
        }
        if (!parsed.text.trim() && !parsed.images.length) throw new InputError(`.docx 中没有可提取的内容：${docPath}`);
        docText = parsed.text;
        docName = base;
        kind = "docx";
        if (docxImages && parsed.images.length) inlineImages.push(...parsed.images);
      } else {
        const buf = fs.readFileSync(abs);
        if (buf.subarray(0, Math.min(buf.length, 8192)).includes(0)) {
          throw new InputError(`"${docPath}" 看起来是二进制文件，暂不支持该格式（支持 Markdown/纯文本、.docx、图片、文件夹与 .zip 压缩包）`);
        }
        docText = buf.toString("utf8").replace(/^\uFEFF/, "");
        docName = base;
        kind = "text";
      }
    }
  } else if (Array.isArray(images) && images.length) {
    kind = "image";
    docName = typeof name === "string" && name.trim() ? name.trim() : "images.md";
  } else {
    throw new InputError("请提供要评审的文档路径、文本或至少一张图片");
  }

  const imagesOut = [];
  const seen = new Set();
  const pushImage = (img) => {
    if (seen.has(img.sha256)) return;
    if (img.bytes > limitBytes) {
      throw new InputError(`图片过大：${img.name}（${mbLabel(img.bytes)}，上限 ${mbLabel(limitBytes)}）`);
    }
    if (imagesOut.length >= limitImages) {
      warnings.push(`图片数量超过上限 ${limitImages}，已忽略：${img.name}`);
      return;
    }
    seen.add(img.sha256);
    imagesOut.push(img);
  };

  for (const img of inlineImages) pushImage(bufferToImage(img.name, img.mimeType, img.buffer));
  for (const arg of [...imageArgs, ...(Array.isArray(images) ? images : [])]) {
    pushImage(await loadImageArg(arg, { cwd, maxBytes: limitBytes, fetchImpl }));
  }
  if (kind === "image" && imagesOut.length === 0) throw new InputError("没有可用的图片输入");

  return { docText, docName, kind, images: imagesOut, warnings };
}
