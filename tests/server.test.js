import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { startApiServer } from "../src/server.js";
import { createZip, readZip } from "../src/zip.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const DOC = "# API 测试\n\n- a\n- b\n- c\n\n正文。";
const PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "pst-api-"));
}

async function api(base, pathname, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(base + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON response (e.g. html)
  }
  return { status: res.status, headers: res.headers, text, json };
}

test("http api: health, models, review, reports and html (demo mode)", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
  try {
    const health = await api(srv.url, "/health");
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.service, "pingshentuan");
    assert.equal(health.json.demo, true);

    const models = await api(srv.url, "/api/models");
    assert.equal(models.status, 200);
    assert.equal(models.json.reviewers.length, 3);
    assert.equal(models.json.reviewers[0].keyStatus, "mock");

    const review = await api(srv.url, "/api/review", {
      method: "POST",
      body: { text: DOC, rounds: 1, template: "prd", focus: ["logic"] },
    });
    assert.equal(review.status, 200, review.text);
    assert.equal(review.json.ok, true);
    assert.match(review.json.finalReview, /合并评审意见/);
    assert.ok(!review.json.finalReview.includes("```json"));
    assert.equal(review.json.stats.chairman.parsed, true);
    assert.ok(review.json.htmlPath && fs.existsSync(review.json.htmlPath));
    assert.equal(review.json.meta.options.template, "prd");
    assert.deepEqual(review.json.meta.options.focus, ["logic"]);
    const run = review.json.run;

    const list = await api(srv.url, "/api/reports");
    assert.equal(list.status, 200);
    assert.equal(list.json.reports.length, 1);
    assert.equal(list.json.reports[0].run, run);
    assert.equal(list.json.reports[0].verdict, "revise");
    assert.equal(list.json.reports[0].hasHtml, true);

    const detail = await api(srv.url, `/api/reports/${encodeURIComponent(run)}`);
    assert.equal(detail.status, 200);
    assert.match(detail.json.finalReview, /合并评审意见/);
    assert.equal(detail.json.stats.chairman.parsed, true);
    assert.equal(detail.json.run, run);

    const html = await api(srv.url, `/api/reports/${encodeURIComponent(run)}/html`);
    assert.equal(html.status, 200);
    assert.match(html.headers.get("content-type") || "", /text\/html/);
    assert.ok(html.text.startsWith("<!doctype html>"));
  } finally {
    await srv.close();
  }
});

test("http api: validation errors, 404 and traversal protection", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
  try {
    assert.equal((await api(srv.url, "/nope")).status, 404);
    assert.equal((await api(srv.url, "/api/review", { method: "POST", body: { text: DOC, rounds: 5 } })).status, 400);
    assert.equal((await api(srv.url, "/api/review", { method: "POST", body: {} })).status, 400);
    assert.equal((await api(srv.url, "/api/review", { method: "POST", body: { path: "missing.md" } })).status, 400);
    assert.equal((await api(srv.url, "/api/review", { method: "POST", body: { text: DOC, only: ["Nobody"] } })).status, 400);
    assert.equal((await api(srv.url, "/api/review", { method: "POST", body: { text: DOC, template: "nope" } })).status, 400);
    assert.equal((await api(srv.url, "/api/review", { method: "POST", body: "{not json" })).status, 400);

    const trav = await api(srv.url, "/api/reports/" + encodeURIComponent("../../etc"));
    assert.ok([400, 404].includes(trav.status));
    assert.equal((await api(srv.url, "/api/reports/does-not-exist")).status, 404);
    assert.equal((await api(srv.url, "/api/reports/does-not-exist/html")).status, 404);
  } finally {
    await srv.close();
  }
});

test("http api: bearer token auth when configured", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true, token: "s3cret-token" });
  try {
    assert.equal((await api(srv.url, "/health")).status, 401);
    assert.equal((await api(srv.url, "/health", { token: "wrong" })).status, 401);
    const okRes = await api(srv.url, "/health", { token: "s3cret-token" });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.json.ok, true);
  } finally {
    await srv.close();
  }
});

test("http api: OpenAI-compatible /v1/chat/completions and /v1/models", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
  try {
    const models = await api(srv.url, "/v1/models");
    assert.equal(models.status, 200);
    assert.equal(models.json.object, "list");
    assert.ok(models.json.data.some((m) => String(m.id).startsWith("pingshentuan/")));

    const chat = await api(srv.url, "/v1/chat/completions", {
      method: "POST",
      body: {
        model: "pingshentuan/模拟评审 A",
        messages: [
          { role: "system", content: "..." },
          { role: "user", content: DOC },
        ],
      },
    });
    assert.equal(chat.status, 200, chat.text);
    assert.equal(chat.json.object, "chat.completion");
    assert.equal(chat.json.model, "pingshentuan/模拟评审 A");
    assert.equal(chat.json.choices[0].message.role, "assistant");
    assert.match(chat.json.choices[0].message.content, /合并评审意见/);
    assert.equal(chat.json.choices[0].finish_reason, "stop");
    assert.equal(typeof chat.json.usage.total_tokens, "number");

    const chat2 = await api(srv.url, "/v1/chat/completions", {
      method: "POST",
      body: { messages: [{ role: "user", content: [{ type: "text", text: DOC }] }] },
    });
    assert.equal(chat2.status, 200);
    assert.match(chat2.json.choices[0].message.content, /合并评审意见/);

    const stream = await api(srv.url, "/v1/chat/completions", {
      method: "POST",
      body: { messages: [{ role: "user", content: "hi" }], stream: true },
    });
    assert.equal(stream.status, 400);
    assert.equal((await api(srv.url, "/v1/chat/completions", { method: "POST", body: { messages: [] } })).status, 400);
  } finally {
    await srv.close();
  }
});

test("http api: real config file works; missing config reports 500 with hint", async () => {
  const cwdEmpty = tmpDir();
  const srvNoCfg = await startApiServer({ port: 0, host: "127.0.0.1", cwd: cwdEmpty });
  try {
    const res = await api(srvNoCfg.url, "/api/models");
    assert.equal(res.status, 500);
    assert.match(res.json.error, /找不到配置文件/);
  } finally {
    await srvNoCfg.close();
  }

  const server = await startMockServer((record, res) => {
    jsonReply(res, "## 评审\n\n- ok");
  });
  const cwd2 = tmpDir();
  process.env.PST_SRV_KEY = "sk-test";
  try {
    fs.writeFileSync(
      path.join(cwd2, "council.config.json"),
      JSON.stringify({
        reviewers: [{ name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_SRV_KEY" }],
        chairman: "Alpha",
        options: { rounds: 1, retries: 0, timeoutMs: 3000, cache: false },
      }),
      "utf8"
    );
    fs.writeFileSync(path.join(cwd2, "doc.md"), DOC, "utf8");
    const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd: cwd2 });
    try {
      const models = await api(srv.url, "/api/models");
      assert.equal(models.status, 200);
      assert.equal(models.json.reviewers[0].keyStatus, "set");

      const review = await api(srv.url, "/api/review", { method: "POST", body: { path: "doc.md" } });
      assert.equal(review.status, 200, review.text);
      assert.match(review.json.finalReview, /ok/);
      assert.equal(review.json.stats.chairman.parsed, false);
      assert.equal(review.json.meta.options.rounds, 1);
    } finally {
      await srv.close();
    }
  } finally {
    delete process.env.PST_SRV_KEY;
    await server.close();
  }
});

test("http api: export endpoint serves md / html / docx downloads and regenerates docx on demand", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
  try {
    const review = await api(srv.url, "/api/review", { method: "POST", body: { text: DOC, rounds: 1 } });
    assert.equal(review.status, 200, review.text);
    const run = review.json.run;
    assert.ok(review.json.docxPath && fs.existsSync(review.json.docxPath));

    let res = await fetch(`${srv.url}/api/reports/${encodeURIComponent(run)}/export?format=md`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /text\/markdown/);
    assert.match(res.headers.get("content-disposition") || "", /attachment/);
    assert.match(res.headers.get("content-disposition") || "", /filename\*=UTF-8''/);
    assert.match(await res.text(), /合并评审意见/);

    res = await fetch(`${srv.url}/api/reports/${encodeURIComponent(run)}/export?format=html`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /text\/html/);
    assert.ok((await res.text()).startsWith("<!doctype html>"));

    res = await fetch(`${srv.url}/api/reports/${encodeURIComponent(run)}/export?format=docx`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /wordprocessingml/);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.subarray(0, 2).toString("latin1"), "PK");
    assert.ok(readZip(buf).has("word/document.xml"));

    // docx regenerated on the fly when the file is missing
    const runDir = path.dirname(review.json.finalPath);
    fs.rmSync(path.join(runDir, "final-review.docx"));
    res = await fetch(`${srv.url}/api/reports/${encodeURIComponent(run)}/export?format=docx`);
    assert.equal(res.status, 200);
    const buf2 = Buffer.from(await res.arrayBuffer());
    assert.ok(readZip(buf2).has("word/document.xml"));
    assert.ok(fs.existsSync(path.join(runDir, "final-review.docx")));

    // default format = md; invalid format = 400; missing run = 404
    res = await fetch(`${srv.url}/api/reports/${encodeURIComponent(run)}/export`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /合并评审意见/);
    assert.equal((await api(srv.url, `/api/reports/${encodeURIComponent(run)}/export?format=pdf`)).status, 400);
    assert.equal((await api(srv.url, "/api/reports/nope/export?format=md")).status, 404);
  } finally {
    await srv.close();
  }
});

test("http api: /api/review accepts images, image-only input and .docx paths", async () => {
  const cwd = tmpDir();
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
  try {
    const withImg = await api(srv.url, "/api/review", { method: "POST", body: { text: DOC, images: [PNG_DATA_URL], rounds: 1 } });
    assert.equal(withImg.status, 200, withImg.text);
    assert.equal(withImg.json.meta.document.images.length, 1);
    assert.ok(fs.existsSync(withImg.json.docxPath));
    const html = fs.readFileSync(withImg.json.htmlPath, "utf8");
    assert.match(html, /data:image\/png;base64/);
    assert.match(html, /输入图片/);

    const imgOnly = await api(srv.url, "/api/review", { method: "POST", body: { images: [PNG_DATA_URL], rounds: 1 } });
    assert.equal(imgOnly.status, 200, imgOnly.text);
    assert.equal(imgOnly.json.meta.document.images.length, 1);
    assert.equal(imgOnly.json.meta.document.chars, 0);

    const badImg = await api(srv.url, "/api/review", {
      method: "POST",
      body: { text: DOC, images: ["data:image/png;base64,bm90IGEgcG5n"] },
    });
    assert.equal(badImg.status, 400);

    const docxBuffer = createZip([
      {
        name: "word/document.xml",
        data: '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Word 文档标题</w:t></w:r></w:p><w:p><w:r><w:t>正文段落</w:t></w:r></w:p></w:body></w:document>',
      },
    ]);
    fs.writeFileSync(path.join(cwd, "upload.docx"), docxBuffer);
    const fromDocx = await api(srv.url, "/api/review", { method: "POST", body: { path: "upload.docx", docxImages: true, rounds: 1 } });
    assert.equal(fromDocx.status, 200, fromDocx.text);
    assert.equal(fromDocx.json.title, "Word 文档标题");
  } finally {
    await srv.close();
  }
});

test("http api: startApiServer auto-falls back when the requested port is busy; port 0 is OS-assigned", async () => {
  const busy = net.createServer();
  await new Promise((resolve) => busy.listen(0, "127.0.0.1", resolve));
  const busyPort = busy.address().port;
  const cwd = tmpDir();
  try {
    const srv = await startApiServer({ port: busyPort, portAttempts: 3, host: "127.0.0.1", cwd, demo: true });
    try {
      assert.notEqual(srv.port, busyPort);
      assert.equal(srv.fallbackFrom, busyPort);
      assert.equal((await api(srv.url, "/health")).status, 200);
    } finally {
      await srv.close();
    }
    const srv2 = await startApiServer({ port: busyPort, portAttempts: 1, host: "127.0.0.1", cwd, demo: true });
    try {
      assert.equal(srv2.fallbackFrom, busyPort);
      assert.notEqual(srv2.port, busyPort);
      assert.ok(srv2.port > 0);
    } finally {
      await srv2.close();
    }
    const srv3 = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true });
    try {
      assert.equal(srv3.fallbackFrom, null);
      assert.ok(srv3.port > 0);
    } finally {
      await srv3.close();
    }
    await assert.rejects(startApiServer({ port: 70000 }), /端口必须是/);
  } finally {
    await new Promise((resolve) => busy.close(resolve));
  }
});
