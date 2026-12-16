import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TOOLS, createMcpHandler, serveStdio } from "../src/mcp.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");

function makeHandler(failModels = new Set()) {
  return (record, res) => {
    const model = record.body?.model || "?";
    const sys = record.body?.messages?.[0]?.content || "";
    if (failModels.has(model)) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "boom" } }));
      return;
    }
    let content;
    if (sys.includes("主席")) content = `# 合并评审意见\n\n- 来自 ${model} 的主席汇总`;
    else if (sys.includes("交叉质疑环节")) content = `## 质疑\n\n- ${model} 的交叉质疑`;
    else content = `## 评审\n\n- ${model} 的独立评审`;
    jsonReply(res, content);
  };
}

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeConfig(dir, url) {
  const file = path.join(dir, "council.config.json");
  fs.writeFileSync(
    file,
    JSON.stringify({
      reviewers: [
        { name: "Alpha", baseUrl: url, model: "model-a", apiKeyEnv: "PST_MCP_KEY" },
        { name: "Beta", baseUrl: url, model: "model-b", apiKeyEnv: "PST_MCP_KEY" },
      ],
      chairman: "Alpha",
      options: { retries: 0, timeoutMs: 3000 },
    }),
    "utf8"
  );
  return file;
}

const req = (id, method, params) => ({ jsonrpc: "2.0", id, method, params });

test("mcp: initialize handshake, notification, ping and tools/list", async () => {
  const dir = tmpDir("pst-mcp-");
  const handler = createMcpHandler({ cwd: dir, configPath: "council.config.json" });

  const init = await handler.handle(
    req(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } })
  );
  assert.equal(init.id, 1);
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.equal(init.result.serverInfo.name, "pingshentuan");
  assert.ok(init.result.capabilities.tools);

  assert.equal(await handler.handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal(await handler.handle({ jsonrpc: "2.0", id: 2, method: "ping" }).then((r) => r.result && Object.keys(r.result).length), 0);

  const list = await handler.handle(req(3, "tools/list"));
  assert.equal(list.result.tools.length, TOOLS.length);
  const review = list.result.tools.find((t) => t.name === "review_document");
  assert.ok(review.inputSchema.properties.path);
  assert.ok(review.inputSchema.properties.text);
  assert.ok(list.result.tools.find((t) => t.name === "list_models"));

  const unknownMethod = await handler.handle(req(4, "does/not/exist"));
  assert.equal(unknownMethod.error.code, -32601);

  const invalid = await handler.handle({ jsonrpc: "2.0", id: 5, method: 42 });
  assert.equal(invalid.error.code, -32600);
});

test("mcp: tools/call list_models and review_document against mock OpenAI server", async () => {
  const dir = tmpDir("pst-mcp-");
  const server = await startMockServer(makeHandler());
  process.env.PST_MCP_KEY = "sk-test";
  try {
    const cfg = writeConfig(dir, server.url);
    const handler = createMcpHandler({ cwd: dir, configPath: cfg });

    const models = await handler.handle(req(1, "tools/call", { name: "list_models", arguments: {} }));
    assert.equal(models.result.isError, false);
    const modelsText = models.result.content[0].text;
    assert.match(modelsText, /Alpha \[model-a\]/);
    assert.match(modelsText, /Beta \[model-b\]/);
    assert.match(modelsText, /已设置/);
    assert.match(modelsText, /主席：Alpha/);

    const review = await handler.handle(
      req(2, "tools/call", {
        name: "review_document",
        arguments: { text: "# 测试文档\n\n- 一\n- 二\n- 三\n\n正文。", rounds: 1, outDir: "out" },
      })
    );
    assert.equal(review.result.isError, false);
    const text = review.result.content[0].text;
    assert.match(text, /评审完成：/);
    assert.match(text, /标题：《测试文档》/);
    assert.match(text, /Alpha\(ok\)、Beta\(ok\)/);
    assert.match(text, /主席：Alpha/);
    assert.match(text, /来自 model-a 的主席汇总/);
    assert.ok(fs.existsSync(path.join(dir, "out")));
    const runs = fs.readdirSync(path.join(dir, "out"));
    assert.equal(runs.length, 1);
    assert.ok(fs.existsSync(path.join(dir, "out", runs[0], "final-review.md")));

    // path input
    fs.writeFileSync(path.join(dir, "doc.md"), "# 文件标题\n\n- a\n- b\n- c\n\n内容", "utf8");
    const review2 = await handler.handle(
      req(3, "tools/call", { name: "review_document", arguments: { path: "doc.md", rounds: 1, outDir: "out2" } })
    );
    assert.equal(review2.result.isError, false);
    assert.match(review2.result.content[0].text, /标题：《文件标题》/);
  } finally {
    delete process.env.PST_MCP_KEY;
    await server.close();
  }
});

test("mcp: tool errors are reported as isError results, protocol errors as JSON-RPC errors", async () => {
  const dir = tmpDir("pst-mcp-");
  const handler = createMcpHandler({ cwd: dir, configPath: "missing.json" });

  const noConfig = await handler.handle(req(1, "tools/call", { name: "list_models", arguments: {} }));
  assert.equal(noConfig.result.isError, true);
  assert.match(noConfig.result.content[0].text, /找不到配置文件/);

  const unknownTool = await handler.handle(req(2, "tools/call", { name: "nope", arguments: {} }));
  assert.equal(unknownTool.error.code, -32602);

  const demoHandler = createMcpHandler({ cwd: dir, demo: true });
  const noArgs = await demoHandler.handle(req(3, "tools/call", { name: "review_document", arguments: {} }));
  assert.equal(noArgs.result.isError, true);
  assert.match(noArgs.result.content[0].text, /请提供要评审的文档路径/);

  const badRounds = await demoHandler.handle(
    req(4, "tools/call", { name: "review_document", arguments: { text: "# T\n正文", rounds: 9 } })
  );
  assert.equal(badRounds.result.isError, true);
  assert.match(badRounds.result.content[0].text, /rounds 只能是 1 或 2/);

  const missingFile = await demoHandler.handle(
    req(5, "tools/call", { name: "review_document", arguments: { path: "nope.md" } })
  );
  assert.equal(missingFile.result.isError, true);
  assert.match(missingFile.result.content[0].text, /找不到文档/);
});

test("mcp: serveStdio handles newline-delimited JSON-RPC, parse errors and clean shutdown", async () => {
  const dir = tmpDir("pst-mcp-");
  const input = new PassThrough();
  const output = new PassThrough();
  let buffer = "";
  output.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
  });
  const done = serveStdio({ input, output, cwd: dir, demo: true, log: () => {} });

  input.write(JSON.stringify(req(1, "initialize", { protocolVersion: "2025-03-26" })) + "\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  input.write("this is not json\n");
  input.write(JSON.stringify(req(2, "tools/list")) + "\n");
  input.write(
    JSON.stringify(
      req(3, "tools/call", {
        name: "review_document",
        arguments: { text: "# 标题\n\n- a\n- b\n- c\n\n正文", rounds: 1, outDir: "reports" },
      })
    ) + "\n"
  );
  input.end();
  await done;

  const responses = buffer
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(responses.length, 4);
  const byId = new Map(responses.map((r) => [r.id, r]));
  assert.equal(byId.get(1).result.protocolVersion, "2025-03-26");
  assert.equal(responses.find((r) => r.id === null).error.code, -32700);
  assert.equal(byId.get(2).result.tools.length, TOOLS.length);
  assert.equal(byId.get(3).result.isError, false);
  assert.match(byId.get(3).result.content[0].text, /合并评审意见/);
  assert.match(byId.get(3).result.content[0].text, /演示模式/);
});

test("mcp: `pingshentuan mcp --demo` works as a real stdio subprocess", () => {
  const dir = tmpDir("pst-mcp-");
  const lines = [
    req(1, "initialize", { protocolVersion: "2025-06-18" }),
    { jsonrpc: "2.0", method: "notifications/initialized" },
    req(2, "tools/call", {
      name: "review_document",
      arguments: { text: "# 子进程测试\n\n- a\n- b\n- c\n\n正文", rounds: 1, outDir: "reports" },
    }),
  ]
    .map((m) => JSON.stringify(m))
    .join("\n") + "\n";
  const res = spawnSync(process.execPath, [BIN, "mcp", "--demo"], {
    cwd: dir,
    input: lines,
    encoding: "utf8",
    timeout: 20000,
  });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /已启动（stdio）/);
  const responses = res.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(responses.length, 2);
  const call = responses.find((r) => r.id === 2);
  assert.equal(call.result.isError, false);
  assert.match(call.result.content[0].text, /子进程测试/);
  assert.match(call.result.content[0].text, /final-review\.md/);
  assert.ok(fs.existsSync(path.join(dir, "reports")));
});

test("mcp: list_reports and get_report read generated reports safely", async () => {
  const dir = tmpDir("pst-mcp-");
  const handler = createMcpHandler({ cwd: dir, demo: true });

  const none = await handler.handle(req(1, "tools/call", { name: "list_reports", arguments: {} }));
  assert.equal(none.result.isError, false);
  assert.match(none.result.content[0].text, /暂无报告/);

  const review = await handler.handle(
    req(2, "tools/call", {
      name: "review_document",
      arguments: { text: "# 报告测试\n\n- a\n- b\n- c\n\n正文", rounds: 1, template: "prd", focus: ["logic"] },
    })
  );
  assert.equal(review.result.isError, false);
  assert.match(review.result.content[0].text, /主席结论：revise/);
  assert.match(review.result.content[0].text, /HTML 报告：/);
  const runName = fs.readdirSync(path.join(process.env.PINGSHENTUAN_HOME, "reports"))[0];

  const list = await handler.handle(req(3, "tools/call", { name: "list_reports", arguments: {} }));
  const listText = list.result.content[0].text;
  assert.ok(listText.includes(runName));
  assert.match(listText, /verdict=revise/);
  assert.match(listText, /《报告测试》/);

  const report = await handler.handle(req(4, "tools/call", { name: "get_report", arguments: { run: runName } }));
  assert.equal(report.result.isError, false);
  assert.match(report.result.content[0].text, /合并评审意见/);

  const traversal = await handler.handle(req(5, "tools/call", { name: "get_report", arguments: { run: "../../etc" } }));
  assert.equal(traversal.result.isError, true);
  assert.match(traversal.result.content[0].text, /非法|找不到/);

  const bad = await handler.handle(req(6, "tools/call", { name: "get_report", arguments: {} }));
  assert.equal(bad.result.isError, true);
  assert.match(bad.result.content[0].text, /请提供 run/);
});
