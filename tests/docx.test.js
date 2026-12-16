import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crc32, createZip, readZip } from "../src/zip.js";
import { exportDocx, extractWordText, readDocx } from "../src/docx.js";
import { loadReviewInput } from "../src/input.js";
import { runCouncil } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

function tmpDir(prefix = "pst-docx-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("zip: crc32, createZip/readZip round-trip (deflate + store + unicode names)", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  const bigText = "评审团 docx 测试 ".repeat(200);
  const zip = createZip([
    { name: "word/document.xml", data: bigText },
    { name: "stored.bin", data: Buffer.from([1, 2, 3, 4]), compress: false },
    { name: "中文目录/说明.txt", data: "你好" },
  ]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const entries = readZip(zip);
  assert.equal(entries.size, 3);
  assert.equal(entries.get("word/document.xml").data.toString("utf8"), bigText);
  assert.deepEqual([...entries.get("stored.bin").data], [1, 2, 3, 4]);
  assert.equal(entries.get("中文目录/说明.txt").data.toString("utf8"), "你好");
  assert.throws(() => readZip(Buffer.from("not a zip file at all")), /ZIP/);
});

test("docx: extractWordText handles paragraphs, tabs, entities and tables", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>项目背景</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">你好 &amp; 世界</w:t></w:r><w:r><w:tab/><w:t>第二列</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>列A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>列B</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:t>结尾</w:t></w:r></w:p>
</w:body></w:document>`;
  const text = extractWordText(xml);
  assert.match(text, /项目背景/);
  assert.match(text, /你好 & 世界\t第二列/);
  assert.match(text, /列A \| 列B/);
  assert.match(text, /1 \| 2/);
  assert.match(text, /结尾/);
});

test("docx: readDocx reads handmade docx text and embedded images", () => {
  const docXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>需求文档</w:t></w:r></w:p><w:p><w:r><w:t>第二段</w:t></w:r></w:p></w:body></w:document>';
  const buffer = createZip([
    { name: "[Content_Types].xml", data: "<Types/>" },
    { name: "word/document.xml", data: docXml },
    { name: "word/media/image1.png", data: PNG_1X1 },
    { name: "word/media/ignore.bin", data: Buffer.from([0, 1, 2]) },
  ]);
  const parsed = readDocx(buffer);
  assert.match(parsed.text, /需求文档\n第二段/);
  assert.equal(parsed.images.length, 1);
  assert.equal(parsed.images[0].name, "image1.png");
  assert.equal(parsed.images[0].mimeType, "image/png");
  assert.throws(() => readDocx(createZip([{ name: "other.xml", data: "<x/>" }])), /缺少 word\/document\.xml/);
});

test("docx export: produces a valid docx with headings, lists, tables, code, quotes and escaped text", () => {
  const markdown = [
    "# 合并评审意见",
    "",
    "## 共识问题",
    "",
    "### [P0] 目标不可量化",
    "",
    "- 位置：第 4 节 **重点**",
    "- 建议：补充 `指标` 与 ~~空话~~",
    "",
    "1. 第一步",
    "2. 第二步",
    "",
    "- [ ] 待办事项",
    "- [x] 已完成事项",
    "",
    "> 引用一句话",
    "",
    "| 议题 | 裁定 |",
    "| --- | :---: |",
    "| 预算 | **驳回** |",
    "",
    "```json",
    '{"a": 1}',
    "```",
    "",
    "---",
    "",
    "最后一段 <script>alert(1)</script>",
  ].join("\n");
  const buffer = exportDocx({
    title: "测试文档",
    markdown,
    meta: {
      chairman: "Alpha",
      demo: false,
      finishedAt: "2026-12-16T09:00:00.000Z",
      document: { title: "测试文档" },
      stages: { reviews: [{ name: "Alpha" }, { name: "Beta" }] },
    },
  });
  assert.equal(buffer.subarray(0, 2).toString("latin1"), "PK");
  const entries = readZip(buffer);
  for (const name of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels", "docProps/core.xml"]) {
    assert.ok(entries.has(name), `missing ${name}`);
  }
  const docXml = entries.get("word/document.xml").data.toString("utf8");
  assert.ok(docXml.includes('<w:pStyle w:val="Title"/>'));
  assert.ok(docXml.includes("测试文档"));
  assert.ok(docXml.includes("Alpha") && docXml.includes("Beta"));
  assert.ok(docXml.includes('<w:pStyle w:val="Heading1"/>'));
  assert.ok(docXml.includes('<w:pStyle w:val="Heading2"/>'));
  assert.ok(docXml.includes('<w:pStyle w:val="Heading3"/>'));
  assert.ok(docXml.includes("☐ ") && docXml.includes("待办事项"));
  assert.ok(docXml.includes("☑ ") && docXml.includes("已完成事项"));
  assert.ok(docXml.includes(">1. <") && docXml.includes("第一步"));
  assert.ok(docXml.includes(">2. <") && docXml.includes("第二步"));
  assert.ok(docXml.includes("<w:tbl>"));
  assert.ok(docXml.includes('w:fill="F5F5F7"'));
  assert.ok(docXml.includes("<w:b/>"));
  assert.ok(docXml.includes("驳回"));
  assert.ok(docXml.includes('<w:pStyle w:val="CodeBlock"/>'));
  assert.ok(docXml.includes('<w:pStyle w:val="Quote"/>'));
  assert.ok(!docXml.includes("<script>"), "raw html must be escaped in docx xml");
  assert.ok(docXml.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  const core = entries.get("docProps/core.xml").data.toString("utf8");
  assert.ok(core.includes("<dc:title>测试文档</dc:title>"));

  // round-trip: our own reader can extract the text back
  const back = readDocx(buffer);
  assert.match(back.text, /合并评审意见/);
  assert.match(back.text, /待办事项/);
  assert.match(back.text, /预算 \| 驳回/);
});

test("docx input works end-to-end via loadReviewInput and runCouncil", async () => {
  const cwd = tmpDir();
  const docXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>校园二手书方案</w:t></w:r></w:p><w:p><w:r><w:t>第一段正文</w:t></w:r></w:p></w:body></w:document>';
  const docxBuffer = createZip([
    { name: "[Content_Types].xml", data: "<Types/>" },
    { name: "word/document.xml", data: docXml },
    { name: "word/media/image1.png", data: PNG_1X1 },
  ]);
  fs.writeFileSync(path.join(cwd, "方案.docx"), docxBuffer);

  const extracted = await loadReviewInput({ docPath: "方案.docx", cwd });
  assert.equal(extracted.kind, "docx");
  assert.match(extracted.docText, /校园二手书方案/);
  assert.match(extracted.docText, /第一段正文/);
  assert.equal(extracted.images.length, 0);
  assert.equal(extracted.docName, "方案.docx");

  const withImages = await loadReviewInput({ docPath: "方案.docx", docxImages: true, cwd });
  assert.equal(withImages.images.length, 1);
  assert.equal(withImages.images[0].mimeType, "image/png");

  // runCouncil receives extracted text and generates final-review.docx by default
  const server = await startMockServer((record, res) => {
    const sys = record.body?.messages?.[0]?.content || "";
    jsonReply(res, sys.includes("主席") ? "# 合并评审意见\n\n- 主席汇总" : "## 评审\n\n- 独立评审");
  });
  process.env.PST_DOCX_KEY = "sk-test";
  try {
    const cfg = resolveConfig({
      reviewers: [{ name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_DOCX_KEY" }],
      chairman: "Alpha",
      options: { rounds: 1, retries: 0, timeoutMs: 3000, cache: false },
    });
    const result = await runCouncil({
      docText: extracted.docText,
      docName: extracted.docName,
      config: cfg,
      outRoot: path.join(cwd, "out"),
      env: { PST_DOCX_KEY: "sk-test" },
      cwd,
    });
    const reviewReq = server.requests.find((r) => r.body.messages[0].content.includes("评审专家"));
    assert.match(reviewReq.body.messages[1].content, /第一段正文/);
    assert.ok(result.docxPath && fs.existsSync(result.docxPath));
    assert.equal(result.meta.options.docx, true);
    assert.ok(readDocx(fs.readFileSync(result.docxPath)).text.includes("主席汇总"));

    const noDocx = await runCouncil({
      docText: extracted.docText,
      docName: extracted.docName,
      config: cfg,
      outRoot: path.join(cwd, "out"),
      env: { PST_DOCX_KEY: "sk-test" },
      cwd,
      overrides: { options: { docx: false } },
    });
    assert.equal(noDocx.docxPath, null);
    assert.ok(!fs.existsSync(path.join(noDocx.runDir, "final-review.docx")));

    // demo mode also writes docx
    const demo = await runCouncil({ docText: "# 演示\n\n- a\n- b\n- c\n\n正文", docName: "d.md", config: demoConfig({ rounds: 1 }), outRoot: path.join(cwd, "demo"), cwd });
    assert.ok(demo.docxPath && fs.existsSync(demo.docxPath));
  } finally {
    delete process.env.PST_DOCX_KEY;
    await server.close();
  }
});
