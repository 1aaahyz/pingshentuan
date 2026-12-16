import test from "node:test";
import assert from "node:assert/strict";
import { renderInline, renderMarkdown } from "../src/markdown.js";

test("renderInline escapes HTML and renders emphasis, code, links, strikethrough", () => {
  assert.equal(renderInline("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");
  assert.equal(renderInline("**bold** and *em* and ~~del~~"), "<strong>bold</strong> and <em>em</em> and <del>del</del>");
  assert.equal(renderInline("use `a<b` here"), "use <code>a&lt;b</code> here");
  assert.equal(
    renderInline("see [docs](https://example.com/a?b=1&c=2)"),
    'see <a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">docs</a>'
  );
  assert.equal(renderInline("[x](javascript:alert(1))"), "[x](javascript:alert(1))");
  assert.equal(renderInline("line1\nline2"), "line1<br>line2");
});

test("renderMarkdown renders headings, paragraphs, hr and blockquotes", () => {
  const html = renderMarkdown("# 标题\n\n段落一\n第二行\n\n---\n\n> 引用 **重点**\n> 第二行");
  assert.match(html, /<h1>标题<\/h1>/);
  assert.match(html, /<p>段落一<br>第二行<\/p>/);
  assert.match(html, /<hr>/);
  assert.match(html, /<blockquote>[\s\S]*<strong>重点<\/strong>[\s\S]*<\/blockquote>/);
});

test("renderMarkdown escapes fenced code verbatim", () => {
  const html = renderMarkdown('```json\n{"a": "<b>"}\n```');
  assert.ok(html.includes('<pre><code class="language-json">{&quot;a&quot;: &quot;&lt;b&gt;&quot;}</code></pre>'));
});

test("renderMarkdown renders tables with alignment", () => {
  const md = "| 议题 | 各方观点 | 主席裁定 |\n| --- | :---: | ---: |\n| A | B **x** | C |\n| D | E | F |";
  const html = renderMarkdown(md);
  assert.match(html, /<table>/);
  assert.ok(html.includes('<th style="text-align:center">各方观点</th>'));
  assert.ok(html.includes('<th style="text-align:right">主席裁定</th>'));
  assert.ok(html.includes('<td style="text-align:center">B <strong>x</strong></td>'));
  assert.equal((html.match(/<tr>/g) || []).length, 3);
});

test("renderMarkdown renders lists, nesting and task lists", () => {
  const md = "- 一\n  - 一.一\n  - 一.二\n- 二\n\n1. 第一\n2. 第二\n\n- [ ] 待办\n- [x] 已完成";
  const html = renderMarkdown(md);
  assert.ok(html.includes("<ul><li>一<ul><li>一.一</li><li>一.二</li></ul></li><li>二</li></ul>"));
  assert.ok(html.includes("<ol><li>第一</li><li>第二</li></ol>"));
  assert.ok(html.includes('<li class="task"><input type="checkbox" disabled> 待办</li>'));
  assert.ok(html.includes('<li class="task"><input type="checkbox" disabled checked> 已完成</li>'));
});

test("renderMarkdown neutralizes raw HTML in markdown", () => {
  const html = renderMarkdown("<img src=x onerror=alert(1)>\n\n**ok**");
  assert.ok(!html.includes("<img"));
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /<strong>ok<\/strong>/);
});
