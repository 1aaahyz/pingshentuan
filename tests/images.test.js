import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCouncil } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { buildMessages } from "../src/prompts.js";
import { InputError, bufferToImage, loadImageArg, loadReviewInput, sniffImageMime } from "../src/input.js";
import { createMcpHandler } from "../src/mcp.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString("base64")}`;
const ENV = { PST_IMG_KEY: "sk-test" };
const DOC = "# 图文测试\n\n- a\n- b\n- c\n\n正文内容。";

function tmpDir(prefix = "pst-img-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function structuredHandler(record, res) {
  const sys = record.body?.messages?.[0]?.content || "";
  let content;
  if (sys.includes("主席")) {
    content = '# 合并评审意见\n\n- 主席汇总\n\n```json\n{"verdict":"revise","issues":[{"severity":"P1","title":"X","raisedBy":["Alpha","Beta"]}],"disputes":[],"actions":["a"]}\n```';
  } else if (sys.includes("交叉质疑环节")) {
    content = `## 质疑\n\n- ${record.body?.model} 的交叉质疑`;
  } else {
    content = '## 评审\n\n- ok\n\n```json\n{"findings":[{"severity":"P1","location":"x","problem":"p","suggestion":"s"}]}\n```';
  }
  jsonReply(res, content);
}

test("prompts: buildMessages turns images into content parts and appends notes", () => {
  const img = bufferToImage("shot.png", "image/png", PNG_1X1);
  const messages = buildMessages({ stage: "review", title: "T", document: "D", images: [img], notes: "【附图说明】note" });
  assert.equal(messages.length, 2);
  assert.ok(Array.isArray(messages[1].content));
  assert.equal(messages[1].content[0].type, "text");
  assert.match(messages[1].content[0].text, /【附图说明】note/);
  assert.equal(messages[1].content[1].type, "image_url");
  assert.ok(messages[1].content[1].image_url.url.startsWith("data:image/png;base64,"));
  const plain = buildMessages({ stage: "review", title: "T", document: "D" });
  assert.equal(typeof plain[1].content, "string");
});

test("input: sniff + loadImageArg (file / data URL / URL) and validation errors", async () => {
  const cwd = tmpDir();
  assert.equal(sniffImageMime(PNG_1X1), "image/png");
  assert.equal(sniffImageMime(Buffer.from("hello world, not an image")), null);

  fs.writeFileSync(path.join(cwd, "shot.png"), PNG_1X1);
  const fromFile = await loadImageArg("shot.png", { cwd });
  assert.equal(fromFile.mimeType, "image/png");
  assert.equal(fromFile.bytes, PNG_1X1.length);
  assert.equal(fromFile.name, "shot.png");
  assert.match(fromFile.sha256, /^[0-9a-f]{64}$/);

  const fromData = await loadImageArg(PNG_DATA_URL, { cwd });
  assert.equal(fromData.sha256, fromFile.sha256);

  const server = await startMockServer((record, res) => {
    if (record.url.endsWith("/pic.png")) {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(PNG_1X1);
    } else {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("not an image");
    }
  });
  try {
    const fromUrl = await loadImageArg(`${server.url}/pic.png`, { cwd });
    assert.equal(fromUrl.mimeType, "image/png");
    assert.equal(fromUrl.name, "pic.png");
    await assert.rejects(loadImageArg(`${server.url}/text`, { cwd }), /不是受支持的图片格式/);
  } finally {
    await server.close();
  }

  fs.writeFileSync(path.join(cwd, "fake.png"), "plain text pretending to be png");
  await assert.rejects(loadImageArg("fake.png", { cwd }), /不是受支持的图片格式/);
  await assert.rejects(loadImageArg("missing.png", { cwd }), /找不到图片/);
  await assert.rejects(loadImageArg("shot.png", { cwd, maxBytes: 10 }), /图片过大/);
  await assert.rejects(loadImageArg("data:text/plain;base64,aGk=", { cwd }), /无法解析的图片 data URL/);
  await assert.rejects(loadImageArg(dataUrlOfText(), { cwd }), /不是受支持的图片格式/);
});

function dataUrlOfText() {
  return `data:image/png;base64,${Buffer.from("not really a png").toString("base64")}`;
}

test("loadReviewInput: image-only, mixed attachments, dedupe, limits and clear errors", async () => {
  const cwd = tmpDir();
  const png2 = Buffer.concat([PNG_1X1, Buffer.from("extra")]);
  fs.writeFileSync(path.join(cwd, "shot.png"), PNG_1X1);
  fs.writeFileSync(path.join(cwd, "shot2.png"), png2);
  fs.writeFileSync(path.join(cwd, "note.md"), "# 标题\n\n正文");
  fs.writeFileSync(path.join(cwd, "blob.bin"), Buffer.from([1, 0, 2, 3]));
  fs.writeFileSync(path.join(cwd, "doc.pdf"), "%PDF-1.4");

  const imgOnly = await loadReviewInput({ docPath: "shot.png", cwd });
  assert.equal(imgOnly.kind, "image");
  assert.equal(imgOnly.docText, "");
  assert.equal(imgOnly.docName, "shot.png");
  assert.equal(imgOnly.images.length, 1);

  const mixed = await loadReviewInput({ docPath: "note.md", images: ["shot.png", "shot.png"], cwd });
  assert.equal(mixed.kind, "text");
  assert.equal(mixed.images.length, 1);
  assert.match(mixed.docText, /正文/);

  const capped = await loadReviewInput({ docPath: "note.md", images: ["shot.png", "shot2.png"], maxImages: 1, cwd });
  assert.equal(capped.images.length, 1);
  assert.match(capped.warnings[0], /超过上限 1/);

  const urlOnly = await loadReviewInput({ images: [PNG_DATA_URL], cwd });
  assert.equal(urlOnly.kind, "image");
  assert.equal(urlOnly.images.length, 1);
  assert.equal(urlOnly.docName, "images.md");

  await assert.rejects(loadReviewInput({ docPath: "blob.bin", cwd }), /二进制文件/);
  await assert.rejects(loadReviewInput({ docPath: "doc.pdf", cwd }), /暂不支持 \.pdf/);
  await assert.rejects(loadReviewInput({ docPath: "missing.md", cwd }), /找不到文档/);
  await assert.rejects(loadReviewInput({ cwd }), /请提供要评审的文档路径/);
  await assert.rejects(loadReviewInput({ docPath: "shot.png", maxImageBytes: 10, cwd }), /图片过大/);
  await assert.rejects(loadReviewInput({ images: ["missing.png"], cwd }), InputError);
});

test("runCouncil: images are sent as multimodal content parts, vision:false gets a note, outputs saved", async () => {
  const server = await startMockServer(structuredHandler);
  const cwd = tmpDir();
  try {
    const cfg = resolveConfig({
      reviewers: [
        { name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_IMG_KEY" },
        { name: "Beta", baseUrl: server.url, model: "model-b", apiKeyEnv: "PST_IMG_KEY", vision: false },
      ],
      chairman: "Alpha",
      options: { rounds: 1, retries: 0, timeoutMs: 3000, cache: false },
    });
    const image = bufferToImage("shot.png", "image/png", PNG_1X1);
    const result = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      images: [image],
      config: cfg,
      outRoot: path.join(cwd, "out"),
      env: ENV,
      cwd,
    });
    assert.equal(result.meta.document.images.length, 1);
    assert.equal(result.meta.document.images[0].mimeType, "image/png");
    assert.equal(result.meta.document.images[0].bytes, PNG_1X1.length);
    assert.ok(fs.existsSync(path.join(result.runDir, result.meta.document.images[0].file)));
    assert.equal(fs.readdirSync(path.join(result.runDir, "inputs")).length, 1);

    assert.equal(server.requests.length, 3);
    const alphaReq = server.requests.find((r) => r.body.model === "model-a" && r.body.messages[0].content.includes("评审专家"));
    assert.ok(Array.isArray(alphaReq.body.messages[1].content));
    assert.equal(alphaReq.body.messages[1].content[0].type, "text");
    assert.equal(alphaReq.body.messages[1].content[1].type, "image_url");
    assert.ok(alphaReq.body.messages[1].content[1].image_url.url.startsWith("data:image/png;base64,"));

    const betaReq = server.requests.find((r) => r.body.model === "model-b");
    assert.equal(typeof betaReq.body.messages[1].content, "string");
    assert.match(betaReq.body.messages[1].content, /附图说明/);

    const chairReq = server.requests.find((r) => r.body.messages[0].content.includes("主席"));
    assert.ok(Array.isArray(chairReq.body.messages[1].content));

    const html = fs.readFileSync(result.htmlPath, "utf8");
    assert.match(html, /输入图片/);
    assert.match(html, /data:image\/png;base64,/);
    assert.match(html, /shot\.png/);
  } finally {
    await server.close();
  }
});

test("runCouncil: demo with image-only input records images, placeholder copy, docx and html thumbnails", async () => {
  const cwd = tmpDir();
  const image = bufferToImage("design.png", "image/png", PNG_1X1);
  const result = await runCouncil({
    docText: "",
    docName: "design.png",
    images: [image],
    config: demoConfig({ rounds: 1 }),
    outRoot: path.join(cwd, "out"),
    cwd,
  });
  assert.equal(result.meta.document.images.length, 1);
  assert.equal(result.meta.document.chars, 0);
  const inputCopy = fs.readFileSync(path.join(result.runDir, "00-input.md"), "utf8");
  assert.match(inputCopy, /图片输入，无正文文本/);
  assert.match(inputCopy, /design\.png/);
  assert.ok(result.docxPath && fs.existsSync(result.docxPath));
  const html = fs.readFileSync(result.htmlPath, "utf8");
  assert.match(html, /data:image\/png;base64/);
  assert.match(html, /输入图片/);
});

test("runCouncil: cache keys account for image content", async () => {
  const server = await startMockServer(structuredHandler);
  const cwd = tmpDir();
  try {
    const cfg = resolveConfig({
      reviewers: [{ name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_IMG_KEY" }],
      chairman: "Alpha",
      options: { rounds: 1, retries: 0, timeoutMs: 3000 },
    });
    const image = bufferToImage("a.png", "image/png", PNG_1X1);
    const r1 = await runCouncil({ docText: DOC, docName: "doc.md", images: [image], config: cfg, outRoot: path.join(cwd, "o1"), env: ENV, cwd });
    assert.equal(server.requests.length, 2);
    const r2 = await runCouncil({ docText: DOC, docName: "doc.md", images: [image], config: cfg, outRoot: path.join(cwd, "o2"), env: ENV, cwd });
    assert.equal(server.requests.length, 2, "same image hits cache");
    assert.equal(r2.meta.cache.hits, 2);

    const otherImage = bufferToImage("b.png", "image/png", Buffer.concat([PNG_1X1, Buffer.from("x")]));
    await runCouncil({ docText: DOC, docName: "doc.md", images: [otherImage], config: cfg, outRoot: path.join(cwd, "o3"), env: ENV, cwd });
    assert.equal(server.requests.length, 4, "different image misses cache");
    assert.ok(fs.existsSync(r1.finalPath));
  } finally {
    await server.close();
  }
});

test("resume: image inputs are reloaded from inputs/ when not passed again", async () => {
  const server = await startMockServer(structuredHandler);
  const cwd = tmpDir();
  try {
    const cfg = resolveConfig({
      reviewers: [{ name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_IMG_KEY" }],
      chairman: "Alpha",
      options: { rounds: 1, retries: 0, timeoutMs: 3000, cache: false },
    });
    const image = bufferToImage("a.png", "image/png", PNG_1X1);
    const first = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      images: [image],
      config: cfg,
      outRoot: path.join(cwd, "out"),
      env: ENV,
      cwd,
    });
    assert.equal(first.meta.document.images.length, 1);
    const requestsAfterFirst = server.requests.length;

    const resumed = await runCouncil({
      docText: DOC,
      docName: "doc.md",
      config: cfg,
      outRoot: path.join(cwd, "out"),
      env: ENV,
      cwd,
      resumeDir: first.runDir,
    });
    assert.equal(resumed.meta.document.images.length, 1);
    assert.equal(resumed.meta.document.images[0].sha256, image.sha256);
    assert.equal(server.requests.length, requestsAfterFirst, "all stages reused, no extra API calls");
    const html = fs.readFileSync(resumed.htmlPath, "utf8");
    assert.match(html, /data:image\/png;base64/);
    assert.match(html, /输入图片/);
  } finally {
    await server.close();
  }
});

test("mcp: review_document accepts images", async () => {
  const dir = tmpDir();
  const handler = createMcpHandler({ cwd: dir, demo: true });
  const res = await handler.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "review_document",
      arguments: { text: "# 图文评审\n\n- a\n- b\n- c\n正文", images: [PNG_DATA_URL], rounds: 1 },
    },
  });
  assert.equal(res.result.isError, false);
  const text = res.result.content[0].text;
  assert.match(text, /图片输入：1 张/);
  assert.match(text, /Word 报告：/);
  const reportsRoot = path.join(process.env.PINGSHENTUAN_HOME, "reports");
  const runName = fs.readdirSync(reportsRoot)[0];
  const meta = JSON.parse(fs.readFileSync(path.join(reportsRoot, runName, "meta.json"), "utf8"));
  assert.equal(meta.document.images.length, 1);
  assert.ok(fs.existsSync(path.join(reportsRoot, runName, "final-review.docx")));
});
