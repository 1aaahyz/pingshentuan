import path from "node:path";
import { createZip, readZip } from "./zip.js";

const IMAGE_MIME = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

function unescapeXml(value) {
  return String(value).replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (match, code) => {
    if (code === "lt") return "<";
    if (code === "gt") return ">";
    if (code === "amp") return "&";
    if (code === "quot") return '"';
    if (code === "apos") return "'";
    if (code.startsWith("#x")) return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code.startsWith("#")) return String.fromCodePoint(parseInt(code.slice(1), 10));
    return match;
  });
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function extractWordText(xml) {
  const tokens = String(xml).match(/<[^>]+>|[^<]+/g) || [];
  let out = "";
  let inText = false;
  let tableDepth = 0;
  for (const token of tokens) {
    if (token.startsWith("<")) {
      if (/^<w:t(\s[^>]*)?>$/.test(token)) {
        inText = true;
        continue;
      }
      if (/^<\/w:t>$/.test(token)) {
        inText = false;
        continue;
      }
      if (/^<w:tab(\s[^>]*)?\/>$/.test(token)) {
        out += "\t";
        continue;
      }
      if (/^<w:(br|cr)(\s[^>]*)?\/>$/.test(token)) {
        out += "\n";
        continue;
      }
      if (/^<w:tbl(\s[^>]*)?>$/.test(token)) {
        tableDepth++;
        continue;
      }
      if (/^<\/w:tbl>$/.test(token)) {
        tableDepth = Math.max(0, tableDepth - 1);
        out = out.replace(/[ \t]+$/, "");
        if (!out.endsWith("\n")) out += "\n";
        continue;
      }
      if (tableDepth > 0) {
        if (/^<\/w:tc>$/.test(token)) {
          out = out.replace(/[ \t]+$/, "");
          out += " | ";
          continue;
        }
        if (/^<\/w:tr>$/.test(token)) {
          out = out.replace(/\s*\|\s*$/, "");
          out += "\n";
          continue;
        }
        if (/^<\/w:p>$/.test(token)) {
          out += " ";
          continue;
        }
        continue;
      }
      if (/^<\/w:p>$/.test(token)) {
        out += "\n";
        continue;
      }
      continue;
    }
    if (inText) out += unescapeXml(token);
  }
  return out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/ +\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function readDocx(buffer) {
  const entries = readZip(buffer);
  const docEntry = entries.get("word/document.xml");
  if (!docEntry) throw new Error("不是有效的 .docx 文件（缺少 word/document.xml）");
  const text = extractWordText(docEntry.data.toString("utf8"));
  const images = [];
  for (const [name, entry] of entries) {
    if (!name.startsWith("word/media/")) continue;
    const ext = path.extname(name).slice(1).toLowerCase();
    const mimeType = IMAGE_MIME[ext];
    if (!mimeType) continue;
    images.push({ name: path.basename(name), mimeType, buffer: entry.data });
  }
  return { text, images };
}

// ---------------------------------------------------------------------------
// Markdown -> DOCX

const PAGE_CONTENT_WIDTH = 9026;

function parseInlineRuns(text) {
  const runs = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|~~[^~\n]+~~)/g;
  let last = 0;
  let m;
  const pushPlain = (s) => {
    if (s) runs.push({ text: s });
  };
  while ((m = pattern.exec(text))) {
    pushPlain(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("`")) runs.push({ text: tok.slice(1, -1), code: true });
    else if (tok.startsWith("**")) runs.push({ text: tok.slice(2, -2), bold: true });
    else if (tok.startsWith("__")) runs.push({ text: tok.slice(2, -2), bold: true });
    else if (tok.startsWith("~~")) runs.push({ text: tok.slice(2, -2), strike: true });
    else runs.push({ text: tok.slice(1, -1), italic: true });
    last = m.index + tok.length;
  }
  pushPlain(text.slice(last));
  return runs.length ? runs : [{ text: "" }];
}

function runsXml(runs, { forceBold = false } = {}) {
  return runs
    .map((run) => {
      const props = [];
      if (run.code) props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>');
      if (run.bold || forceBold) props.push("<w:b/>");
      if (run.italic) props.push("<w:i/>");
      if (run.strike) props.push("<w:strike/>");
      if (run.code) props.push('<w:shd w:val="clear" w:color="auto" w:fill="F0F0F2"/>');
      const rPr = props.length ? `<w:rPr>${props.join("")}</w:rPr>` : "";
      return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
    })
    .join("");
}

function paraXml(inner, pPr = "") {
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${inner}</w:p>`;
}

function styledPara(text, styleId, { indent = 0, prefix = "", forceBold = false } = {}) {
  const props = [];
  if (styleId) props.push(`<w:pStyle w:val="${styleId}"/>`);
  if (indent) props.push(`<w:ind w:left="${indent}"/>`);
  if (!styleId && indent === 0 && !prefix) props.push('<w:spacing w:after="120"/>');
  const prefixRun = prefix ? `<w:r><w:t xml:space="preserve">${escapeXml(prefix)}</w:t></w:r>` : "";
  return paraXml(prefixRun + runsXml(parseInlineRuns(text), { forceBold }), props.join(""));
}

function splitRow(line) {
  let s = String(line).trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isSeparatorRow(line) {
  if (!line || !line.includes("-")) return false;
  const cells = splitRow(line);
  return cells.length >= 1 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

function isTableStart(lines, index) {
  return Boolean(lines[index] && lines[index].includes("|") && index + 1 < lines.length && isSeparatorRow(lines[index + 1]));
}

function buildTableXml(header, aligns, rows) {
  const cols = header.length;
  const colWidth = Math.floor(PAGE_CONTENT_WIDTH / cols);
  const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="D2D2D7"/>`;
  const cellXml = (text, isHeader, align) => {
    const jc = align === "center" ? "center" : align === "right" ? "right" : "left";
    return (
      `<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>` +
      (isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="F5F5F7"/>' : "") +
      `</w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40" w:line="260" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>` +
      `${runsXml(parseInlineRuns(text), { forceBold: isHeader })}</w:p></w:tc>`
    );
  };
  const rowsXml = [`<w:tr><w:trPr><w:tblHeader/></w:trPr>${header.map((c, i) => cellXml(c, true, aligns[i])).join("")}</w:tr>`];
  for (const row of rows) {
    rowsXml.push(`<w:tr>${header.map((_, i) => cellXml(row[i] ?? "", false, aligns[i])).join("")}</w:tr>`);
  }
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("");
  const grid = Array.from({ length: cols }, () => `<w:gridCol w:w="${colWidth}"/>`).join("");
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${PAGE_CONTENT_WIDTH}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders>` +
    `<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${grid}</w:tblGrid>${rowsXml.join("")}</w:tbl>`
  );
}

function codeBlockXml(lines) {
  return lines
    .map((line) => paraXml(`<w:r><w:t xml:space="preserve">${escapeXml(line || " ")}</w:t></w:r>`, '<w:pStyle w:val="CodeBlock"/>'))
    .join("");
}

function markdownToDocxBody(markdown) {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  let paraBuf = [];
  const flushPara = () => {
    if (!paraBuf.length) return;
    const text = paraBuf.join(" ").replace(/\s+/g, " ").trim();
    if (text) out.push(styledPara(text, null));
    paraBuf = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*$/.test(line)) {
      flushPara();
      i++;
      continue;
    }

    const fence = /^\s{0,3}```/.exec(line);
    if (fence) {
      flushPara();
      const buf = [];
      i++;
      while (i < lines.length && !/^\s{0,3}```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      out.push(codeBlockXml(buf));
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      flushPara();
      const level = heading[1].length;
      const style = level <= 1 ? "Heading1" : level === 2 ? "Heading2" : "Heading3";
      out.push(styledPara(heading[2], style));
      i++;
      continue;
    }

    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushPara();
      out.push(paraXml("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D2D2D7"/></w:pBdr>'));
      i++;
      continue;
    }

    if (/^\s{0,3}>\s?/.test(line)) {
      flushPara();
      while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
        const quoteText = lines[i].replace(/^\s{0,3}>\s?/, "").trim();
        if (quoteText) out.push(styledPara(quoteText, "Quote"));
        i++;
      }
      continue;
    }

    if (isTableStart(lines, i)) {
      const header = splitRow(line);
      const sep = splitRow(lines[i + 1]);
      if (header.length === sep.length) {
        flushPara();
        const aligns = sep.map((cell) => {
          const t = cell.trim();
          const left = t.startsWith(":");
          const right = t.endsWith(":");
          return left && right ? "center" : right ? "right" : left ? "left" : "";
        });
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes("|") && !/^\s{0,3}#{1,6}\s+/.test(lines[i]) && !/^\s{0,3}```/.test(lines[i])) {
          const cells = splitRow(lines[i]);
          rows.push(header.map((_, idx) => cells[idx] ?? ""));
          i++;
        }
        out.push(buildTableXml(header, aligns, rows));
        out.push("<w:p/>");
        continue;
      }
    }

    if (/^\s*([-*+]|\d{1,9}[.)])\s+/.test(line)) {
      flushPara();
      const listLines = [];
      while (i < lines.length && lines[i].trim()) {
        if (/^\s{0,3}#{1,6}\s+/.test(lines[i]) || /^\s{0,3}```/.test(lines[i]) || /^\s{0,3}>\s?/.test(lines[i])) break;
        if (isTableStart(lines, i)) break;
        listLines.push(lines[i]);
        i++;
      }
      const counters = [0, 0, 0];
      for (const raw of listLines) {
        const m = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/.exec(raw);
        if (!m) {
          // continuation line -> append as indented plain paragraph
          const cont = raw.trim();
          if (cont) out.push(styledPara(cont, null, { indent: 720 }));
          continue;
        }
        const indentSpaces = m[1].replace(/\t/g, "  ").length;
        const level = Math.min(2, Math.floor(indentSpaces / 2));
        let text = m[3].trim();
        let task = null;
        const tm = /^\[([ xX])\]\s*(.*)$/.exec(text);
        if (tm) {
          task = tm[1].toLowerCase() === "x";
          text = tm[2];
        }
        const ordered = /\d/.test(m[2]);
        let prefix;
        if (task !== null) {
          prefix = task ? "☑ " : "☐ ";
          counters[level] = 0;
        } else if (ordered) {
          counters[level] = (counters[level] || 0) + 1;
          prefix = `${counters[level]}. `;
        } else {
          counters[level] = 0;
          prefix = "• ";
        }
        for (let deeper = level + 1; deeper < counters.length; deeper++) counters[deeper] = 0;
        out.push(styledPara(text, null, { indent: 360 + level * 360, prefix }));
      }
      continue;
    }

    paraBuf.push(line.trim());
    i++;
  }
  flushPara();
  return out.join("");
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="等线" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:color w:val="6E6E73"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="140"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="300" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="0071E3"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F2F7FD"/><w:spacing w:after="120"/><w:ind w:left="240"/></w:pPr><w:rPr><w:color w:val="3A3A3C"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/><w:spacing w:after="40" w:line="240" w:lineRule="auto"/><w:ind w:left="120" w:right="120"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style></w:styles>`;

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;

const DOCUMENT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

export function exportDocx({ title = "评审报告", markdown = "", meta = {} } = {}) {
  const docTitle = meta?.document?.title || title;
  const headerParts = [];
  if (meta?.chairman) headerParts.push(`主席：${meta.chairman}`);
  const reviewerNames = Array.isArray(meta?.stages?.reviews)
    ? meta.stages.reviews.map((r) => r && r.name).filter(Boolean)
    : [];
  if (reviewerNames.length) headerParts.push(`评审：${reviewerNames.join("、")}`);
  if (meta?.finishedAt) {
    const d = new Date(meta.finishedAt);
    if (!Number.isNaN(d.getTime())) headerParts.push(d.toISOString().slice(0, 16).replace("T", " ") + " UTC");
  }
  headerParts.push("由 评审团 pingshentuan 生成");

  const body = [];
  body.push(paraXml(`<w:r><w:t xml:space="preserve">${escapeXml(docTitle)}</w:t></w:r>`, '<w:pStyle w:val="Title"/>'));
  body.push(paraXml(`<w:r><w:t xml:space="preserve">${escapeXml(headerParts.join("　·　"))}</w:t></w:r>`, '<w:pStyle w:val="Subtitle"/>'));
  if (meta?.demo) {
    body.push(paraXml(`<w:r><w:t xml:space="preserve">${escapeXml("演示模式：内容来自本地模拟模型，未调用真实大模型。")}</w:t></w:r>`, '<w:pStyle w:val="Subtitle"/>'));
  }
  body.push(markdownToDocxBody(markdown));
  body.push("<w:p/>");

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escapeXml(docTitle)}</dc:title><dc:creator>pingshentuan</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified></cp:coreProperties>`;

  return createZip([
    { name: "[Content_Types].xml", data: CONTENT_TYPES_XML },
    { name: "_rels/.rels", data: ROOT_RELS_XML },
    { name: "word/document.xml", data: documentXml },
    { name: "word/styles.xml", data: STYLES_XML },
    { name: "word/_rels/document.xml.rels", data: DOCUMENT_RELS_XML },
    { name: "docProps/core.xml", data: coreXml },
  ]);
}
