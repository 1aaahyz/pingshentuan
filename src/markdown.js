function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderInline(text) {
  const codes = [];
  let s = escapeHtml(text);
  s = s.replace(/`([^`\n]+)`/g, (match, code) => {
    codes.push(`<code>${code}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, (match, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
  s = s.replace(/\u0000(\d+)\u0000/g, (match, index) => codes[Number(index)]);
  s = s.replace(/\n/g, "<br>");
  return s;
}

function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isTableSeparator(line) {
  if (!line || !line.includes("-")) return false;
  const cells = splitTableRow(line);
  return cells.length >= 1 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

function isTableStart(lines, index) {
  return Boolean(lines[index] && lines[index].includes("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1]));
}

function isHr(line) {
  return /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line);
}

function isFence(line) {
  return /^\s{0,3}```/.test(line);
}

function isHeading(line) {
  return /^\s{0,3}#{1,6}\s+/.test(line);
}

function isBlockquote(line) {
  return /^\s{0,3}>\s?/.test(line);
}

function isListItem(line) {
  return /^\s*([-*+]|\d{1,9}[.)])\s+/.test(line);
}

function isBlockStart(lines, index) {
  const line = lines[index];
  if (/^\s*$/.test(line)) return true;
  if (isFence(line) || isHeading(line) || isBlockquote(line) || isHr(line) || isListItem(line)) return true;
  return isTableStart(lines, index);
}

function renderTable(lines, start) {
  const header = splitTableRow(lines[start]);
  const sep = splitTableRow(lines[start + 1]);
  const aligns = sep.map((cell) => {
    const t = cell.trim();
    const left = t.startsWith(":");
    const right = t.endsWith(":");
    return left && right ? "center" : right ? "right" : left ? "left" : "";
  });
  let i = start + 2;
  const rows = [];
  while (i < lines.length && lines[i].trim() && lines[i].includes("|") && !isHeading(lines[i]) && !isFence(lines[i])) {
    const cells = splitTableRow(lines[i]);
    rows.push(header.map((_, idx) => cells[idx] ?? ""));
    i++;
  }
  const alignAttr = (idx) => (aligns[idx] ? ` style="text-align:${aligns[idx]}"` : "");
  const headHtml = header.map((cell, idx) => `<th${alignAttr(idx)}>${renderInline(cell)}</th>`).join("");
  const bodyHtml = rows
    .map((row) => `<tr>${row.map((cell, idx) => `<td${alignAttr(idx)}>${renderInline(cell)}</td>`).join("")}</tr>`)
    .join("");
  return {
    html: `<div class="table-wrap"><table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>\n`,
    next: i,
  };
}

function renderList(rawLines) {
  const items = [];
  for (const raw of rawLines) {
    const m = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/.exec(raw);
    if (m) {
      let text = m[3];
      let task = null;
      const tm = /^\[([ xX])\]\s*(.*)$/.exec(text);
      if (tm) {
        task = tm[1].toLowerCase() === "x";
        text = tm[2];
      }
      items.push({ indent: m[1].replace(/\t/g, "  ").length, ordered: /\d/.test(m[2]), task, text: text.trim() });
    } else if (items.length && raw.trim()) {
      items[items.length - 1].text += "\n" + raw.trim();
    }
  }
  if (!items.length) return "";

  const root = { children: [] };
  const stack = [{ indent: -1, node: root }];
  for (const item of items) {
    while (stack.length > 1 && stack[stack.length - 1].indent >= item.indent) stack.pop();
    const parent = stack[stack.length - 1].node;
    const node = { ...item, children: [] };
    parent.children.push(node);
    stack.push({ indent: item.indent, node });
  }

  const renderNodes = (nodes) => {
    let html = "";
    let i = 0;
    while (i < nodes.length) {
      const ordered = nodes[i].ordered;
      let group = "";
      while (i < nodes.length && nodes[i].ordered === ordered) {
        const node = nodes[i];
        const checkbox = node.task === null ? "" : `<input type="checkbox" disabled${node.task ? " checked" : ""}> `;
        const children = node.children.length ? renderNodes(node.children) : "";
        group += `<li${node.task !== null ? ' class="task"' : ""}>${checkbox}${renderInline(node.text)}${children}</li>`;
        i++;
      }
      html += ordered ? `<ol>${group}</ol>` : `<ul>${group}</ul>`;
    }
    return html;
  };
  return renderNodes(root.children);
}

function renderBlocks(lines) {
  let html = "";
  let i = 0;
  let para = [];
  const flush = () => {
    if (!para.length) return;
    html += `<p>${renderInline(para.join("\n"))}</p>\n`;
    para = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*$/.test(line)) {
      flush();
      i++;
      continue;
    }

    const fence = /^\s{0,3}```\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      flush();
      const lang = fence[1];
      const buf = [];
      i++;
      while (i < lines.length && !/^\s{0,3}```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      html += `<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ""}>${escapeHtml(buf.join("\n"))}</code></pre>\n`;
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1].length;
      html += `<h${level}>${renderInline(heading[2])}</h${level}>\n`;
      i++;
      continue;
    }

    if (isHr(line)) {
      flush();
      html += "<hr>\n";
      i++;
      continue;
    }

    if (isBlockquote(line)) {
      flush();
      const quote = [];
      while (i < lines.length && isBlockquote(lines[i])) {
        quote.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
        i++;
      }
      html += `<blockquote>\n${renderBlocks(quote)}</blockquote>\n`;
      continue;
    }

    if (isTableStart(lines, i)) {
      const header = splitTableRow(line);
      const sep = splitTableRow(lines[i + 1]);
      if (header.length === sep.length) {
        flush();
        const table = renderTable(lines, i);
        html += table.html;
        i = table.next;
        continue;
      }
    }

    if (isListItem(line)) {
      flush();
      const listLines = [];
      while (i < lines.length && lines[i].trim()) {
        if (isHeading(lines[i]) || isFence(lines[i]) || isBlockquote(lines[i]) || isHr(lines[i])) break;
        if (isTableStart(lines, i)) break;
        listLines.push(lines[i]);
        i++;
      }
      html += renderList(listLines) + "\n";
      continue;
    }

    para.push(line);
    i++;
  }
  flush();
  return html;
}

export function renderMarkdown(markdown) {
  const normalized = String(markdown ?? "").replace(/\r\n?/g, "\n");
  return renderBlocks(normalized.split("\n"));
}

export { escapeHtml };
