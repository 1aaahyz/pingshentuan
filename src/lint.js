const PLACEHOLDER_RE = /\b(TODO|TBD|FIXME|WIP)\b|待补充|待定|待确认|待完善|待填写|XXX|？？？|\?\?\?/i;

function headingOf(line) {
  const m = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  return m ? { level: m[1].length, text: m[2].trim() } : null;
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim());
}

function isTableSep(line) {
  if (!line || !line.includes("-")) return false;
  const cells = splitRow(line);
  return cells.length >= 1 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function runLint(docText, { maxFindings = 30 } = {}) {
  const text = String(docText ?? "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const findings = [];
  const add = (level, rule, message, line) => {
    if (findings.length >= maxFindings) return;
    findings.push({ level, rule, message, ...(line ? { line } : {}) });
  };

  const stats = { chars: text.length, lines: lines.length, headings: 0, paragraphs: 0, listItems: 0, tables: 0, codeBlocks: 0 };

  // fenced code blocks
  const inCode = new Array(lines.length).fill(false);
  let fenceOpen = false;
  let fenceStart = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s{0,3}```/.test(lines[i])) {
      if (!fenceOpen) {
        fenceOpen = true;
        fenceStart = i;
        inCode[i] = true;
      } else {
        inCode[i] = true;
        fenceOpen = false;
        stats.codeBlocks++;
      }
    } else if (fenceOpen) {
      inCode[i] = true;
    }
  }
  if (fenceOpen) add("warn", "unclosed-code-fence", `第 ${fenceStart + 1} 行的代码块（\`\`\`）没有闭合`, fenceStart + 1);

  // headings & duplicates & empty sections & level skips
  let prevHeading = null;
  let h1Count = 0;
  const headingSeen = new Map();
  const headingIdx = [];
  for (let i = 0; i < lines.length; i++) {
    if (inCode[i]) continue;
    const h = headingOf(lines[i]);
    if (!h) continue;
    stats.headings++;
    headingIdx.push({ i, ...h });
    if (h.level === 1) h1Count++;
    if (prevHeading && h.level > prevHeading.level + 1) {
      add("info", "heading-skip", `第 ${i + 1} 行：标题层级从 H${prevHeading.level} 跳到 H${h.level}（建议逐级递进）`, i + 1);
    }
    const key = h.text.toLowerCase();
    if (headingSeen.has(key)) {
      add("info", "duplicate-heading", `第 ${i + 1} 行：标题「${h.text}」与第 ${headingSeen.get(key) + 1} 行重复`, i + 1);
    } else {
      headingSeen.set(key, i);
    }
    prevHeading = h;
  }
  if (h1Count > 1) add("info", "multiple-h1", `文档包含 ${h1Count} 个一级标题（通常建议只保留一个主标题）`);
  for (let k = 0; k < headingIdx.length; k++) {
    const cur = headingIdx[k];
    const next = headingIdx[k + 1];
    const endLine = next ? next.i : lines.length;
    let hasContent = false;
    for (let j = cur.i + 1; j < endLine; j++) {
      if (lines[j].trim() && !headingOf(lines[j])) {
        hasContent = true;
        break;
      }
    }
    if (!hasContent) add("info", "empty-section", `标题「${cur.text}」下没有内容`, cur.i + 1);
  }

  // placeholders
  for (let i = 0; i < lines.length; i++) {
    if (inCode[i]) continue;
    if (PLACEHOLDER_RE.test(lines[i])) {
      add("info", "placeholder", `第 ${i + 1} 行：包含疑似占位/待定内容「${lines[i].trim().slice(0, 40)}」`, i + 1);
    }
  }

  // lists: mixed markers, ordered numbering gaps & start
  const unorderedMarkers = new Set();
  let orderedPrev = null;
  let orderedStart = null;
  let prevIndent = null;
  for (let i = 0; i < lines.length; i++) {
    if (inCode[i]) continue;
    const m = /^(\s*)([-*+]|\d{1,9}[.)])\s+/.exec(lines[i]);
    if (m) {
      stats.listItems++;
      const indent = m[1].replace(/\t/g, "  ").length;
      if (/^[-*+]$/.test(m[2])) {
        unorderedMarkers.add(m[2]);
        orderedPrev = null;
      } else {
        const num = parseInt(m[2], 10);
        if (orderedPrev === null || prevIndent !== indent) {
          orderedStart = num;
          if (num !== 1) {
            add("info", "ordered-list-start", `第 ${i + 1} 行：有序列表从 ${num} 开始（通常从 1 开始）`, i + 1);
          }
        } else if (num !== orderedPrev + 1) {
          add("info", "ordered-list-sequence", `第 ${i + 1} 行：有序列表编号不连续（${orderedPrev} → ${num}）`, i + 1);
        }
        orderedPrev = num;
      }
      prevIndent = indent;
    } else if (lines[i].trim()) {
      orderedPrev = null;
    }
  }
  if (unorderedMarkers.size > 1) {
    add("info", "mixed-list-markers", `无序列表混用了多种符号：${[...unorderedMarkers].join(" ")}`);
  }

  // long paragraphs & paragraph count
  let paraStart = -1;
  let paraLen = 0;
  const flushPara = () => {
    if (paraStart === -1) return;
    stats.paragraphs++;
    if (paraLen > 600) {
      add("info", "long-paragraph", `第 ${paraStart + 1} 行起：段落长达 ${paraLen} 字，建议拆分`, paraStart + 1);
    }
    paraStart = -1;
    paraLen = 0;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isBlock = inCode[i] || !line.trim() || headingOf(line) || /^\s*([-*+]|\d{1,9}[.)])\s+/.test(line) || /^\s{0,3}>\s?/.test(line) || line.trim().startsWith("|");
    if (isBlock) {
      flushPara();
      continue;
    }
    if (paraStart === -1) paraStart = i;
    paraLen += line.trim().length;
  }
  flushPara();

  // tables: column mismatch
  for (let i = 0; i < lines.length; i++) {
    if (inCode[i]) continue;
    if (lines[i].includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      stats.tables++;
      const cols = splitRow(lines[i]).length;
      let j = i + 2;
      while (j < lines.length && lines[j].trim() && lines[j].includes("|") && !headingOf(lines[j])) {
        const rowCols = splitRow(lines[j]).length;
        if (rowCols !== cols) {
          add("warn", "table-column-mismatch", `第 ${j + 1} 行：表格列数（${rowCols}）与表头（${cols}）不一致`, j + 1);
        }
        j++;
      }
      i = j - 1;
    }
  }

  return { stats, findings };
}

const LINT_LABELS = {
  zh: {
    title: "# 本地规则检查",
    stats: (s) => `字数 ${s.chars} · 标题 ${s.headings} · 段落 ${s.paragraphs} · 列表项 ${s.listItems} · 表格 ${s.tables} · 代码块 ${s.codeBlocks}`,
    tips: (n) => `## 提示（${n} 条）`,
    clean: "未发现结构性提示。",
  },
  en: {
    title: "# Local rule checks",
    stats: (s) => `chars ${s.chars} · headings ${s.headings} · paragraphs ${s.paragraphs} · list items ${s.listItems} · tables ${s.tables} · code blocks ${s.codeBlocks}`,
    tips: (n) => `## Notes (${n})`,
    clean: "No structural hints found.",
  },
};

export function renderLintMarkdown(lint, lang = "zh") {
  const lab = LINT_LABELS[lang === "en" ? "en" : "zh"];
  const lines = [lab.title, "", `- ${lab.stats(lint.stats)}`, ""];
  if (!lint.findings.length) {
    lines.push(lab.clean);
    return lines.join("\n") + "\n";
  }
  lines.push(lab.tips(lint.findings.length), "");
  for (const f of lint.findings) {
    lines.push(`- [${f.level}] ${f.rule}：${f.message}`);
  }
  return lines.join("\n") + "\n";
}
