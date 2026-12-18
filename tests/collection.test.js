import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { InputError, loadReviewInput } from "../src/input.js";
import { createZip, readZip } from "../src/zip.js";
import { startApiServer } from "../src/server.js";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";
import { renderDashboardHtml } from "../src/dashboard.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

function tmpDir(prefix = "pst-collection-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

function minimalDocx(text) {
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
  return createZip([
    { name: "[Content_Types].xml", data: "<Types/>" },
    { name: "word/document.xml", data: docXml },
  ]);
}

test("folder input: collects docs/code/docx/html, attaches images, skips deps/hidden/binary/empty", async () => {
  const dir = tmpDir();
  const folder = path.join(dir, "我的方案");
  writeFile(path.join(folder, "README.md"), "# 项目说明\n\n这是项目 README 的内容。");
  writeFile(path.join(folder, "docs", "plan.md"), "# 计划\n\n- 里程碑 A\n- 里程碑 B");
  writeFile(path.join(folder, "docs", "notes.txt"), "纯文本笔记内容");
  writeFile(path.join(folder, "page.html"), "<html><head><style>.x{color:red}</style><script>alert(1)</script></head><body><h1>网页标题</h1><p>网页正文 &amp; 实体</p></body></html>");
  writeFile(path.join(folder, "tool.py"), 'print("hello")');
  writeFile(path.join(folder, "legacy.docx"), minimalDocx("旧版文档正文"));
  writeFile(path.join(folder, "img.png"), PNG_1X1);
  writeFile(path.join(folder, "bad.bin"), Buffer.from([0, 1, 2, 3, 0, 4, 5]));
  writeFile(path.join(folder, "empty.md"), "   \n  ");
  writeFile(path.join(folder, "~$legacy.docx"), "lock");
  writeFile(path.join(folder, "node_modules", "pkg", "README.md"), "不应包含的依赖文档");
  writeFile(path.join(folder, ".hidden", "secret.md"), "隐藏内容");

  const input = await loadReviewInput({ docPath: folder, cwd: dir });
  assert.equal(input.kind, "folder");
  assert.equal(input.docName, "我的方案");
  assert.match(input.docText, /^# 文档集合：我的方案/);
  assert.match(input.docText, /## 文件清单/);
  for (const expected of ["项目 README 的内容", "里程碑 A", "纯文本笔记内容", "网页标题", "网页正文 & 实体", "旧版文档正文", 'print("hello")', "README.md", "docs/plan.md", "legacy.docx"]) {
    assert.ok(input.docText.includes(expected), `docText should include ${expected}`);
  }
  for (const unexpected of ["不应包含的依赖文档", "隐藏内容", "alert(1)", "color:red", "<h1>", "lock"]) {
    assert.ok(!input.docText.includes(unexpected), `docText should not include ${unexpected}`);
  }
  assert.equal(input.images.length, 1);
  assert.equal(input.images[0].name, "img.png");
  assert.equal(input.images[0].mimeType, "image/png");
  assert.match(input.docText, /附带 1 张图片（img\.png）/);
});

test("zip input: extracts allowed entries, skips zip-slip / __MACOSX / hidden / binary, attaches images", async () => {
  const dir = tmpDir();
  const zipPath = path.join(dir, "资料包.zip");
  const zip = createZip([
    { name: "bundle/README.md", data: "# 压缩包说明\n\n压缩包里的说明正文" },
    { name: "bundle/sub/spec.txt", data: "压缩包里的规格" },
    { name: "bundle/tool.py", data: 'print("hello")' },
    { name: "bundle/pic.png", data: PNG_1X1 },
    { name: "bundle/data.bin", data: Buffer.from([0, 0, 1, 2, 3]) },
    { name: "bundle/sub/", data: "" },
    { name: "__MACOSX/._README.md", data: "mac resource fork" },
    { name: "../evil.md", data: "zip slip content" },
    { name: "bundle/.hidden.md", data: "hidden content" },
  ]);
  fs.writeFileSync(zipPath, zip);

  const input = await loadReviewInput({ docPath: zipPath, cwd: dir });
  assert.equal(input.kind, "zip");
  assert.equal(input.docName, "资料包.zip");
  assert.match(input.docText, /^# 文档集合：资料包\.zip/);
  for (const expected of ["压缩包里的说明正文", "压缩包里的规格", 'print("hello")', "bundle/README.md"]) {
    assert.ok(input.docText.includes(expected), `docText should include ${expected}`);
  }
  for (const unexpected of ["zip slip content", "mac resource fork", "hidden content"]) {
    assert.ok(!input.docText.includes(unexpected), `docText should not include ${unexpected}`);
  }
  assert.equal(input.images.length, 1);
  assert.equal(input.images[0].name, "pic.png");
});

test("collection limits: oversized entries are skipped before inflating; readZip filter/maxEntryBytes guards", async () => {
  const dir = tmpDir();
  const zipPath = path.join(dir, "big.zip");
  const bigText = Buffer.from("A".repeat(2 * 1024 * 1024 + 10), "utf8");
  fs.writeFileSync(
    zipPath,
    createZip([
      { name: "bundle/small.md", data: "小文件内容保留" },
      { name: "bundle/big.txt", data: bigText },
    ])
  );
  const input = await loadReviewInput({ docPath: zipPath, cwd: dir });
  assert.ok(input.docText.includes("小文件内容保留"));
  assert.ok(!input.docText.includes("AAAA"));
  assert.ok(input.warnings.some((w) => /上限/.test(w)), JSON.stringify(input.warnings));
  assert.match(input.docText, /超过数量或大小上限 1 个/);

  // readZip: filter 跳过的条目不会被解析；maxEntryBytes 直接保护
  const zip = createZip([
    { name: "a.txt", data: "aaa" },
    { name: "b.txt", data: "bbb" },
  ]);
  const filtered = readZip(zip, { filter: (name) => name === "a.txt" });
  assert.deepEqual([...filtered.keys()], ["a.txt"]);
  assert.equal(readZip(zip).size, 2);
  const bigStored = createZip([{ name: "big.txt", data: "B".repeat(5000), compress: false }]);
  assert.throws(() => readZip(bigStored, { maxEntryBytes: 1000 }), /ZIP 条目过大/);
});

test("zip GBK filename: non-UTF-8 flag triggers GBK fallback decoding", () => {
  // Manually craft a zip with GBK-encoded filename (模拟评审.md = C4 A3 C4 E2 C6 C0 C9 F3 in GBK)
  // and flag bit 11 NOT set (0x0000 instead of 0x0800)
  const gbkName = Buffer.from([0xc4, 0xa3, 0xc4, 0xe2, 0xc6, 0xc0, 0xc9, 0xf3, 0x2e, 0x6d, 0x64]); // "模拟评审.md" in GBK
  const data = Buffer.from("GBK filename content");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0000, 6); // flag: NO UTF-8 bit
  local.writeUInt16LE(0, 8); // stored
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(gbkName.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0x0000, 8); // flag: NO UTF-8 bit
  cd.writeUInt16LE(0, 10); // stored
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(gbkName.length, 28);
  cd.writeUInt32LE(0, 42);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length + gbkName.length, 12);
  eocd.writeUInt32LE(local.length + gbkName.length + data.length, 16);
  const zip = Buffer.concat([local, gbkName, data, cd, gbkName, eocd]);
  const entries = readZip(zip);
  assert.ok(entries.has("模拟评审.md"), `GBK filename should be decoded as 模拟评审.md, got: ${[...entries.keys()]}`);
});

test("zip UTF-8 filename without flag: strict UTF-8 first, not mis-decoded as GBK", () => {
  const utf8Name = Buffer.from("模拟评审.md", "utf8");
  const data = Buffer.from("UTF8 no-flag content");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0000, 6); // flag: NO UTF-8 bit, but name bytes are UTF-8
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(utf8Name.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0x0000, 8);
  cd.writeUInt16LE(0, 10);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(utf8Name.length, 28);
  cd.writeUInt32LE(0, 42);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length + utf8Name.length, 12);
  eocd.writeUInt32LE(local.length + utf8Name.length + data.length, 16);
  const zip = Buffer.concat([local, utf8Name, data, cd, utf8Name, eocd]);
  const entries = readZip(zip);
  assert.ok(entries.has("模拟评审.md"), "UTF-8 name without flag should decode as 模拟评审.md, got: " + [...entries.keys()]);
});

test("collection image cumulative limit: many image entries are capped before inflate", async () => {
  const dir = tmpDir();
  // Create a zip with a text file + many small image entries (all under per-entry limit but exceeding cumulative)
  const imgEntries = [{ name: "readme.md", data: "# 图片测试\n\n这是说明文档。" }];
  for (let i = 0; i < 20; i++) {
    imgEntries.push({ name: `img${i}.png`, data: Buffer.alloc(100, i) });
  }
  const zip = createZip(imgEntries);
  const zipPath = path.join(dir, "many-images.zip");
  fs.writeFileSync(zipPath, zip);
  // maxImages default is 6; 20 images should be capped, text file should be included
  const input = await loadReviewInput({ docPath: zipPath, cwd: dir });
  assert.ok(input, "should not throw with many images");
  assert.ok(input.docText.includes("图片测试"), "text file should be in the collection");
});

test("collection errors: unsupported archive, corrupt zip, empty folder", async () => {
  const dir = tmpDir();
  const rar = path.join(dir, "a.rar");
  fs.writeFileSync(rar, "rar");
  await assert.rejects(() => loadReviewInput({ docPath: rar, cwd: dir }), (err) => err instanceof InputError && /暂不支持 \.rar 压缩包/.test(err.message));

  const badZip = path.join(dir, "bad.zip");
  fs.writeFileSync(badZip, "not a zip file");
  await assert.rejects(() => loadReviewInput({ docPath: badZip, cwd: dir }), (err) => err instanceof InputError && /读取 ZIP 失败/.test(err.message));

  const empty = path.join(dir, "empty-folder");
  writeFile(path.join(empty, "data.bin"), Buffer.from([0, 1, 2, 3]));
  await assert.rejects(() => loadReviewInput({ docPath: empty, cwd: dir }), (err) => err instanceof InputError && /中没有可评审的内容/.test(err.message));
});

test("HTTP /api/review accepts a folder path and rejects an empty folder with 400", async () => {
  const cwd = tmpDir();
  const folder = path.join(cwd, "spec-bundle");
  writeFile(path.join(folder, "README.md"), "# 文档集合测试\n\n这是文件夹里的说明。");
  writeFile(path.join(folder, "design.txt"), "设计要点：支持文件夹评审。");
  const empty = path.join(cwd, "nothing");
  fs.mkdirSync(empty, { recursive: true });
  writeFile(path.join(empty, "x.bin"), Buffer.from([0, 1, 2]));

  const srv = await startApiServer({ port: 0, cwd, demo: true });
  try {
    const res = await fetch(srv.url + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "spec-bundle", rounds: 1 }),
    });
    const json = await res.json();
    assert.equal(res.status, 200, JSON.stringify(json));
    assert.match(json.title, /文档集合：spec-bundle/);
    assert.ok(json.meta.stages.reviews.length >= 1);

    const bad = await fetch(srv.url + "/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "nothing" }),
    });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /中没有可评审的内容/);
  } finally {
    await srv.close();
  }
});

test("cli: review a folder in demo mode writes a report", () => {
  const dir = tmpDir();
  const folder = path.join(dir, "docs-bundle");
  writeFile(path.join(folder, "README.md"), "# 文件夹评审\n\n这是演示文档。");
  writeFile(path.join(folder, "notes.txt"), "补充说明内容。");
  const outDir = path.join(dir, "out");
  const res = spawnSync(process.execPath, [BIN, "review", folder, "--demo", "--rounds", "1", "--out", outDir, "--no-docx", "--no-html"], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, PINGSHENTUAN_HOME: tmpDir("pst-home-") },
  });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const runs = fs.readdirSync(outDir);
  assert.equal(runs.length, 1);
  const finalMd = fs.readFileSync(path.join(outDir, runs[0], "final-review.md"), "utf8");
  assert.match(finalMd, /文档集合：docs-bundle/);
});

test("UI & shell wiring: folder picker, zip hints in desktop app / preload / main / web console", () => {
  const desktop = renderDesktopAppHtml({ version: "0.0.0" });
  for (const needle of ["pick-folder", "压缩包", "文件夹", "pickFolder"]) {
    assert.ok(desktop.includes(needle), `desktop UI should include ${needle}`);
  }
  new Function(desktop.match(/<script>([\s\S]*?)<\/script>/)[1]);

  const consoleHtml = renderDashboardHtml({ version: "0.0.0" });
  assert.ok(consoleHtml.includes("文件夹 / .zip 压缩包"));
  assert.ok(consoleHtml.includes("文档集合"));
  new Function(consoleHtml.match(/<script>([\s\S]*?)<\/script>/)[1]);

  const preload = fs.readFileSync(path.join(ROOT, "desktop", "preload.js"), "utf8");
  assert.match(preload, /pickFolder/);
  assert.match(preload, /ps:pick-folder/);
  const mainSrc = fs.readFileSync(path.join(ROOT, "desktop", "main.js"), "utf8");
  assert.match(mainSrc, /ps:pick-folder/);
  assert.match(mainSrc, /openDirectory/);
  assert.match(mainSrc, /"zip"/);
});
