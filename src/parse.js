const FENCE_RE = /```json\s*\r?\n([\s\S]*?)```/gi;

export function extractJsonBlocks(text) {
  const blocks = [];
  const s = String(text || "");
  const re = new RegExp(FENCE_RE.source, "gi");
  let m;
  while ((m = re.exec(s))) blocks.push(m[1].trim());
  return blocks;
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function matchesKeys(data, expectKeys) {
  return isObject(data) && expectKeys.every((key) => key in data);
}

export function parseAllStructured(text, { expectKeys = [] } = {}) {
  const out = [];
  for (const raw of extractJsonBlocks(text)) {
    try {
      const data = JSON.parse(raw);
      if (matchesKeys(data, expectKeys)) out.push({ ok: true, data, raw });
    } catch {
      // ignore malformed blocks
    }
  }
  return out;
}

export function parseStructured(text, { expectKeys = [] } = {}) {
  const blocks = extractJsonBlocks(text);
  for (let i = blocks.length - 1; i >= 0; i--) {
    try {
      const data = JSON.parse(blocks[i]);
      if (matchesKeys(data, expectKeys)) return { ok: true, data, raw: blocks[i] };
    } catch {
      // try the previous block
    }
  }
  return {
    ok: false,
    data: null,
    raw: null,
    error: blocks.length ? "json 代码块无法解析或缺少必要字段" : "未找到 ```json 结构化结果块",
  };
}

export function stripStructuredBlock(text, rawBlock) {
  const s = String(text || "");
  if (!rawBlock) return s.trim();
  const target = String(rawBlock).trim();
  let removed = false;
  const stripped = s.replace(FENCE_RE, (whole, body) => {
    if (!removed && body.trim() === target) {
      removed = true;
      return "";
    }
    return whole;
  });
  if (!removed) return s.trim();
  const headingRe = /^#{1,4}\s*[^\n]*(结构化结果|Structured result)[^\n]*$/gim;
  let last = null;
  let m;
  while ((m = headingRe.exec(stripped))) last = m;
  let out = last ? stripped.slice(0, last.index) : stripped;
  out = out.replace(/\n{3,}/g, "\n\n").trim();
  return out;
}

export function stripGeneratedHeader(text) {
  return String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/^<!--[\s\S]*?-->\s*/i, "")
    .trim();
}
