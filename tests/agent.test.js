import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  AGENT_TARGET_IDS,
  agentContext,
  buildAgentPrompt,
  buildMcpServerEntry,
  installAgents,
  listAgentTargets,
  resolveTargetIds,
  uninstallAgents,
} from "../src/agent.js";
import { startApiServer } from "../src/server.js";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");

// 隔离默认数据目录，避免测试写入真实 D:\Pingshentuan
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

function tmpDir(prefix = "pst-agent-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function fakeEnv() {
  const home = tmpDir("pst-home-");
  const project = tmpDir("pst-proj-");
  const appdata = tmpDir("pst-appdata-");
  const ctx = agentContext({ home, project, env: { APPDATA: appdata, XDG_CONFIG_HOME: path.join(home, ".config") }, platform: "win32" });
  return { home, project, appdata, ctx };
}

function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, "utf8");
}

function seedClients({ home, appdata }) {
  writeFile(path.join(home, ".qoder", "settings.json"), JSON.stringify({ permissions: { allow: ["mcp__other__*"] } }, null, 2));
  writeFile(path.join(home, ".claude.json"), JSON.stringify({ theme: "dark", mcpServers: { other: { command: "o" } } }, null, 2));
  writeFile(path.join(home, ".codex", "config.toml"), 'model = "x"\n\n[mcp_servers.other]\ncommand = "foo"\nargs = ["bar"]\n');
  fs.mkdirSync(path.join(home, ".config", "opencode"), { recursive: true });
  writeFile(path.join(appdata, "Claude", "claude_desktop_config.json"), JSON.stringify({ mcpServers: {} }, null, 2));
  // 仅存在 .gemini 配置目录但无 settings.json → 不应判定为 Gemini CLI
  fs.mkdirSync(path.join(home, ".gemini", "config"), { recursive: true });
}

test("buildMcpServerEntry: node runner and Electron runner", () => {
  const nodeEntry = buildMcpServerEntry({ configPath: "cfg/council.config.json", envPath: ".env", electron: false, execPath: "C:\\node\\node.exe" });
  assert.equal(nodeEntry.command, "C:\\node\\node.exe");
  assert.equal(nodeEntry.env, undefined);
  assert.ok(nodeEntry.args[0].endsWith(path.join("bin", "pingshentuan.js")));
  assert.deepEqual(nodeEntry.args.slice(1, 3), ["mcp", "-c"]);
  assert.equal(nodeEntry.args[3], path.resolve("cfg/council.config.json"));
  assert.equal(nodeEntry.args[4], "--env");
  assert.equal(nodeEntry.args[5], path.resolve(".env"));

  const el = buildMcpServerEntry({ configPath: "a.json", envPath: "b.env", electron: true, execPath: "D:\\Pingshentuan\\Pingshentuan.exe" });
  assert.equal(el.command, "D:\\Pingshentuan\\Pingshentuan.exe");
  assert.deepEqual(el.env, { ELECTRON_RUN_AS_NODE: "1" });
  assert.ok(el.args[0].endsWith(path.join("bin", "pingshentuan.js")));
  assert.ok(el.args.includes("mcp"));
});

test("listAgentTargets detects installed clients without touching the real home", () => {
  const fake = fakeEnv();
  seedClients(fake);
  const targets = listAgentTargets(fake.ctx);
  assert.equal(targets.length, AGENT_TARGET_IDS.length);
  const byId = Object.fromEntries(targets.map((t) => [t.id, t]));
  for (const id of ["qoder", "claude-code", "codex", "opencode", "claude-desktop"]) {
    assert.equal(byId[id].detected, true, `${id} should be detected`);
    assert.equal(byId[id].installed, false);
  }
  for (const id of ["cursor", "windsurf", "gemini", "vscode"]) {
    assert.equal(byId[id].detected, false, `${id} should not be detected`);
  }
  assert.equal(byId.project.path, path.join(fake.project, ".mcp.json"));
  assert.equal(byId.codex.path, path.join(fake.home, ".codex", "config.toml"));
  assert.equal(byId.vscode.path, path.join(fake.project, ".vscode", "mcp.json"));
  assert.equal(byId["claude-desktop"].path, path.join(fake.appdata, "Claude", "claude_desktop_config.json"));
  assert.deepEqual(resolveTargetIds("auto", fake.ctx).sort(), ["claude-code", "claude-desktop", "codex", "opencode", "qoder"]);
  assert.deepEqual(resolveTargetIds("all", fake.ctx).sort(), ["claude-code", "claude-desktop", "codex", "opencode", "project", "qoder"]);
});

test("installAgents auto: merges into existing configs, backs up once, preserves other entries, idempotent", () => {
  const fake = fakeEnv();
  seedClients(fake);
  const cfg = path.join(fake.project, "council.config.json");
  const env = path.join(fake.project, ".env");
  const first = installAgents({ targets: "auto", configPath: cfg, envPath: env, ctx: fake.ctx });
  assert.deepEqual(first.targets.sort(), ["claude-code", "claude-desktop", "codex", "opencode", "qoder"]);
  assert.ok(first.results.every((r) => r.ok), JSON.stringify(first.results));
  const entry = first.entry;
  assert.equal(entry.command, process.execPath);

  // qoder settings.json: 保留 permissions，新增 mcpServers
  const qoder = JSON.parse(fs.readFileSync(path.join(fake.home, ".qoder", "settings.json"), "utf8"));
  assert.deepEqual(qoder.permissions, { allow: ["mcp__other__*"] });
  assert.equal(qoder.mcpServers.pingshentuan.command, process.execPath);
  assert.ok(qoder.mcpServers.pingshentuan.args.includes(cfg));

  // claude-code ~/.claude.json: 保留 theme 与已有 mcpServers 条目
  const claudePath = path.join(fake.home, ".claude.json");
  const claude = JSON.parse(fs.readFileSync(claudePath, "utf8"));
  assert.equal(claude.theme, "dark");
  assert.deepEqual(claude.mcpServers.other, { command: "o" });
  assert.deepEqual(claude.mcpServers.pingshentuan.args, entry.args);
  assert.equal(fs.readFileSync(claudePath + ".pingshentuan.bak", "utf8").includes("pingshentuan"), false);

  // codex config.toml: 插入到已有内容后面并保留原表
  const codexPath = path.join(fake.home, ".codex", "config.toml");
  const toml = fs.readFileSync(codexPath, "utf8");
  assert.match(toml, /^model = "x"/);
  assert.match(toml, /\[mcp_servers\.other\]/);
  assert.match(toml, /# >>> pingshentuan/);
  assert.match(toml, /\[mcp_servers\.pingshentuan\]/);
  assert.ok(toml.includes(`command = ${JSON.stringify(process.execPath)}`));
  assert.ok(toml.includes(JSON.stringify(entry.args[0])));
  const codexBackup = fs.readFileSync(codexPath + ".pingshentuan.bak", "utf8");
  assert.ok(codexBackup.includes('[mcp_servers.other]'));
  assert.ok(!codexBackup.includes("pingshentuan"));

  // opencode: 新建 opencode.json，本地 MCP 格式
  const oc = JSON.parse(fs.readFileSync(path.join(fake.home, ".config", "opencode", "opencode.json"), "utf8"));
  assert.equal(oc.mcp.pingshentuan.type, "local");
  assert.equal(oc.mcp.pingshentuan.enabled, true);
  assert.equal(oc.mcp.pingshentuan.command[0], process.execPath);
  assert.deepEqual(oc.mcp.pingshentuan.command.slice(1), entry.args);

  // 已接入状态可被列出
  const installed = Object.fromEntries(listAgentTargets(fake.ctx).map((t) => [t.id, t.installed]));
  assert.equal(installed.codex, true);
  assert.equal(installed.opencode, true);
  assert.equal(installed.qoder, true);
  assert.equal(installed.cursor, false);

  // 第二次执行幂等：全部 unchanged，备份不被覆盖
  const second = installAgents({ targets: "auto", configPath: cfg, envPath: env, ctx: fake.ctx });
  assert.ok(second.results.every((r) => r.ok && r.action === "unchanged"), JSON.stringify(second.results));
  assert.equal(fs.readFileSync(codexPath + ".pingshentuan.bak", "utf8"), codexBackup);
  assert.equal(fs.readFileSync(claudePath + ".pingshentuan.bak", "utf8").includes("pingshentuan"), false);
});

test("explicit targets, Electron entry (vscode servers / codex env) and uninstall round-trip", () => {
  const fake = fakeEnv();
  writeFile(path.join(fake.home, ".codex", "config.toml"), '[mcp_servers.other]\ncommand = "foo"\n');
  const electronEntry = {
    command: "D:\\Pingshentuan\\Pingshentuan.exe",
    args: ["D:\\Pingshentuan\\resources\\app.asar\\app\\bin\\pingshentuan.js", "mcp", "-c", "C:\\Pingshentuan\\council.config.json", "--env", "C:\\Pingshentuan\\.env"],
    env: { ELECTRON_RUN_AS_NODE: "1" },
  };
  const res = installAgents({ targets: "project,vscode,codex", entry: electronEntry, ctx: fake.ctx });
  assert.deepEqual(res.targets, ["project", "vscode", "codex"]);
  assert.ok(res.results.every((r) => r.ok), JSON.stringify(res.results));

  const projectMcp = JSON.parse(fs.readFileSync(path.join(fake.project, ".mcp.json"), "utf8"));
  assert.deepEqual(projectMcp.mcpServers.pingshentuan, electronEntry);

  const vscode = JSON.parse(fs.readFileSync(path.join(fake.project, ".vscode", "mcp.json"), "utf8"));
  assert.equal(vscode.servers.pingshentuan.type, "stdio");
  assert.equal(vscode.servers.pingshentuan.command, "D:\\Pingshentuan\\Pingshentuan.exe");
  assert.deepEqual(vscode.servers.pingshentuan.env, { ELECTRON_RUN_AS_NODE: "1" });

  const toml = fs.readFileSync(path.join(fake.home, ".codex", "config.toml"), "utf8");
  assert.match(toml, /\[mcp_servers\.pingshentuan\]/);
  assert.match(toml, /\[mcp_servers\.pingshentuan\.env\]/);
  assert.ok(toml.includes('ELECTRON_RUN_AS_NODE = "1"'));
  assert.ok(toml.includes('[mcp_servers.other]'));

  const un = uninstallAgents({ targets: "project,vscode,codex", ctx: fake.ctx });
  assert.ok(un.results.every((r) => r.ok && r.action === "removed"), JSON.stringify(un.results));
  const projectAfter = JSON.parse(fs.readFileSync(path.join(fake.project, ".mcp.json"), "utf8"));
  assert.equal(projectAfter.mcpServers.pingshentuan, undefined);
  const vscodeAfter = JSON.parse(fs.readFileSync(path.join(fake.project, ".vscode", "mcp.json"), "utf8"));
  assert.equal(vscodeAfter.servers.pingshentuan, undefined);
  const tomlAfter = fs.readFileSync(path.join(fake.home, ".codex", "config.toml"), "utf8");
  assert.ok(!tomlAfter.includes("pingshentuan"));
  assert.ok(tomlAfter.includes('[mcp_servers.other]'));
  assert.match(tomlAfter, /command = "foo"/);

  // 再次卸载 → absent
  const again = uninstallAgents({ targets: "project,vscode,codex", ctx: fake.ctx });
  assert.ok(again.results.every((r) => r.ok && r.action === "absent"), JSON.stringify(again.results));

  // 未知目标
  assert.throws(() => installAgents({ targets: "nope", ctx: fake.ctx }), /未知的接入目标/);
  assert.throws(() => resolveTargetIds("qoder,bad", fake.ctx), /未知的接入目标/);
});

test("domestic clients: Qoder CN / WorkBuddy / CodeBuddy targets detect, merge and uninstall", () => {
  const fake = fakeEnv();
  writeFile(path.join(fake.home, ".workbuddy", "mcp.json"), JSON.stringify({ mcpServers: { existing: { command: "x", args: [] } } }, null, 2));
  fs.mkdirSync(path.join(fake.home, ".codebuddy"), { recursive: true });
  writeFile(path.join(fake.home, ".qoder-cn", "settings.json"), "{}");
  const targets = Object.fromEntries(listAgentTargets(fake.ctx).map((t) => [t.id, t]));
  for (const id of ["qoder-cn", "workbuddy", "codebuddy"]) assert.equal(targets[id].detected, true, id);
  assert.equal(targets["qoder-cn"].path, path.join(fake.home, ".qoder-cn", "mcp.json"));
  assert.equal(targets.workbuddy.path, path.join(fake.home, ".workbuddy", "mcp.json"));
  assert.equal(targets.codebuddy.path, path.join(fake.home, ".codebuddy", "mcp.json"));
  assert.deepEqual(resolveTargetIds("auto", fake.ctx).sort(), ["codebuddy", "qoder-cn", "workbuddy"]);

  const res = installAgents({ targets: "auto", configPath: "c.json", envPath: ".env", ctx: fake.ctx });
  assert.ok(res.results.every((r) => r.ok), JSON.stringify(res.results));
  const wb = JSON.parse(fs.readFileSync(targets.workbuddy.path, "utf8"));
  assert.deepEqual(wb.mcpServers.existing, { command: "x", args: [] });
  assert.equal(wb.mcpServers.pingshentuan.command, process.execPath);
  assert.ok(fs.existsSync(targets.workbuddy.path + ".pingshentuan.bak"));
  const cn = JSON.parse(fs.readFileSync(targets["qoder-cn"].path, "utf8"));
  assert.ok(cn.mcpServers.pingshentuan.args.includes("mcp"));
  const cb = JSON.parse(fs.readFileSync(targets.codebuddy.path, "utf8"));
  assert.ok(cb.mcpServers.pingshentuan.args.includes("mcp"));
  // Qoder CN 的 settings.json（插件 / 模型供应商）不应被改动
  assert.equal(fs.readFileSync(path.join(fake.home, ".qoder-cn", "settings.json"), "utf8"), "{}");

  const again = installAgents({ targets: "auto", configPath: "c.json", envPath: ".env", ctx: fake.ctx });
  assert.ok(again.results.every((r) => r.ok && r.action === "unchanged"), JSON.stringify(again.results));

  const un = uninstallAgents({ targets: "qoder-cn,workbuddy,codebuddy", ctx: fake.ctx });
  assert.ok(un.results.every((r) => r.ok && r.action === "removed"), JSON.stringify(un.results));
  const wbAfter = JSON.parse(fs.readFileSync(targets.workbuddy.path, "utf8"));
  assert.deepEqual(wbAfter.mcpServers, { existing: { command: "x", args: [] } });
});

test("invalid existing JSON is reported and never overwritten", () => {
  const fake = fakeEnv();
  const cursorFile = path.join(fake.home, ".cursor", "mcp.json");
  writeFile(cursorFile, "{ not valid json");
  const res = installAgents({ targets: "cursor", configPath: "c.json", envPath: ".env", ctx: fake.ctx });
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].ok, false);
  assert.match(res.results[0].error, /无法解析现有配置/);
  assert.equal(fs.readFileSync(cursorFile, "utf8"), "{ not valid json");
});

test("buildAgentPrompt: zh/en prompt includes tools, CLI invocation and HTTP shim; electron runner shown", () => {
  const fake = fakeEnv();
  const cfg = path.join(fake.project, "council.config.json");
  const env = path.join(fake.project, ".env");
  const zh = buildAgentPrompt({ configPath: cfg, envPath: env });
  assert.match(zh, /review_document/);
  assert.match(zh, /compare_documents/);
  assert.match(zh, /list_reports/);
  assert.match(zh, /get_report/);
  assert.match(zh, /pingshentuan\/DeepSeek/);
  assert.match(zh, /方式三：远程 MCP/);
  assert.match(zh, /http:\/\/127\.0\.0\.1:8787\/mcp/);
  assert.match(zh, /Streamable HTTP/);
  assert.ok(zh.includes(cfg));
  assert.ok(zh.includes(path.join(process.env.PINGSHENTUAN_HOME, "reports")));
  assert.ok(zh.includes("review"));

  const en = buildAgentPrompt({ configPath: cfg, envPath: env, lang: "en" });
  assert.match(en, /Option 1: MCP tools/);
  assert.match(en, /review_document/);

  const elPrompt = buildAgentPrompt({
    entry: { command: "D:\\Pingshentuan\\Pingshentuan.exe", args: ["D:\\app\\bin\\pingshentuan.js", "mcp", "-c", "c.json", "--env", ".env"], env: { ELECTRON_RUN_AS_NODE: "1" } },
    configPath: cfg,
    envPath: env,
    platform: "win32",
  });
  assert.ok(elPrompt.includes('set "ELECTRON_RUN_AS_NODE=1" && '));
  assert.ok(elPrompt.includes("Pingshentuan.exe"));
});

test("cli agent: list / install / uninstall / prompt with isolated home", () => {
  const fake = fakeEnv();
  seedClients(fake);
  const dir = tmpDir("pst-agent-cli-");
  writeFile(path.join(dir, "council.config.json"), JSON.stringify({ reviewers: [{ preset: "deepseek" }], chairman: "DeepSeek" }));
  const project = tmpDir("pst-agent-proj-");
  const run = (args) =>
    spawnSync(process.execPath, [BIN, ...args], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, PINGSHENTUAN_AGENT_HOME: fake.home },
    });

  const list = run(["agent", "list", "--json"]);
  assert.equal(list.status, 0, list.stderr);
  const listJson = JSON.parse(list.stdout);
  assert.equal(listJson.home, fake.home);
  const byId = Object.fromEntries(listJson.targets.map((t) => [t.id, t]));
  assert.equal(byId.codex.detected, true);
  assert.equal(byId.codex.installed, false);

  const human = run(["agent", "list"]);
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /Agent 客户端/);
  assert.match(human.stdout, /已检测/);

  const inst = run(["agent", "install", "--target", "project", "--project", project]);
  assert.equal(inst.status, 0, inst.stderr || inst.stdout);
  assert.match(inst.stdout, /已创建/);
  const mcp = JSON.parse(fs.readFileSync(path.join(project, ".mcp.json"), "utf8"));
  assert.equal(mcp.mcpServers.pingshentuan.command, process.execPath);
  assert.ok(mcp.mcpServers.pingshentuan.args.includes(path.join(dir, "council.config.json")));
  assert.ok(mcp.mcpServers.pingshentuan.args.includes(path.join(dir, ".env")));

  const inst2 = run(["agent", "install", "--target", "project", "--project", project]);
  assert.equal(inst2.status, 0, inst2.stderr);
  assert.match(inst2.stdout, /已是最新/);

  const bad = run(["agent", "install", "--target", "nope"]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /未知的接入目标/);

  const un = run(["agent", "uninstall", "--target", "project", "--project", project]);
  assert.equal(un.status, 0, un.stderr);
  assert.match(un.stdout, /已移除/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(project, ".mcp.json"), "utf8")).mcpServers.pingshentuan, undefined);

  const prompt = run(["agent", "prompt", "--lang", "en"]);
  assert.equal(prompt.status, 0, prompt.stderr);
  assert.match(prompt.stdout, /Option 1: MCP tools/);

  const badSub = run(["agent", "bogus"]);
  assert.equal(badSub.status, 2);
  assert.match(badSub.stderr, /未知的 agent 子命令/);

  // setup --install-agent：未检测到客户端时回退写入 outDir/.mcp.json
  const emptyHome = tmpDir("pst-home-");
  const out = tmpDir("pst-agent-out-");
  const setupRes = spawnSync(process.execPath, [BIN, "setup", "--profile", "lean", "--key", "deepseek=sk-x", "--out", out, "--install-agent"], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, PINGSHENTUAN_AGENT_HOME: emptyHome },
  });
  assert.equal(setupRes.status, 0, setupRes.stderr || setupRes.stdout);
  assert.match(setupRes.stdout, /已写入项目级 \.mcp\.json/);
  const fallbackMcp = JSON.parse(fs.readFileSync(path.join(out, ".mcp.json"), "utf8"));
  assert.ok(fallbackMcp.mcpServers.pingshentuan.args.includes(path.join(out, "council.config.json")));
  assert.ok(fs.existsSync(path.join(out, "pingshentuan-integrations", "agent-prompt.md")));
});

test("server: GET /api/agent/clients + POST install/uninstall with isolated agent home", async () => {
  const savedHome = process.env.PINGSHENTUAN_AGENT_HOME;
  const fake = fakeEnv();
  seedClients(fake);
  process.env.PINGSHENTUAN_AGENT_HOME = fake.home;
  const cwd = tmpDir("pst-agent-srv-");
  writeFile(path.join(cwd, "council.config.json"), JSON.stringify({ reviewers: [{ preset: "deepseek" }], chairman: "DeepSeek" }));
  const project = tmpDir("pst-agent-srv-proj-");
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, configPath: "council.config.json", envPath: ".env", demo: false });
  try {
    const clients = await fetch(srv.url + "/api/agent/clients").then((r) => r.json());
    assert.equal(clients.ok, true);
    const byId = Object.fromEntries(clients.targets.map((t) => [t.id, t]));
    assert.equal(byId.codex.detected, true);
    assert.equal(byId.project.installed, false);
    assert.equal(clients.entry.command, process.execPath);
    assert.match(clients.prompt, /review_document/);
    assert.match(clients.prompt, /pingshentuan\/DeepSeek/);

    // 不传 project：写入服务器 cwd 的项目级 .mcp.json，随后 /clients 能看到已接入
    const inst = await fetch(srv.url + "/api/agent/install", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets: ["project"] }),
    });
    const instJson = await inst.json();
    assert.equal(inst.status, 200, JSON.stringify(instJson));
    assert.deepEqual(instJson.targets, ["project"]);
    assert.equal(instJson.results[0].ok, true);
    assert.equal(instJson.results[0].action, "created");
    const file = path.join(cwd, ".mcp.json");
    const mcp = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(mcp.mcpServers.pingshentuan.command, process.execPath);
    assert.ok(mcp.mcpServers.pingshentuan.args.includes(path.join(cwd, "council.config.json")));

    const clients2 = await fetch(srv.url + "/api/agent/clients").then((r) => r.json());
    assert.equal(Object.fromEntries(clients2.targets.map((t) => [t.id, t])).project.installed, true);

    const un = await fetch(srv.url + "/api/agent/uninstall", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets: ["project"] }),
    });
    const unJson = await un.json();
    assert.equal(un.status, 200, JSON.stringify(unJson));
    assert.equal(unJson.results[0].action, "removed");
    assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).mcpServers.pingshentuan, undefined);
    const clients3 = await fetch(srv.url + "/api/agent/clients").then((r) => r.json());
    assert.equal(Object.fromEntries(clients3.targets.map((t) => [t.id, t])).project.installed, false);

    // 指定 project：写入该目录并清理
    const inst2 = await fetch(srv.url + "/api/agent/install", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets: ["project"], project }),
    });
    assert.equal(inst2.status, 200);
    assert.ok(fs.existsSync(path.join(project, ".mcp.json")));
    const un2 = await fetch(srv.url + "/api/agent/uninstall", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets: ["project"], project }),
    });
    assert.equal((await un2.json()).results[0].action, "removed");
    assert.equal(JSON.parse(fs.readFileSync(path.join(project, ".mcp.json"), "utf8")).mcpServers.pingshentuan, undefined);

    const bad = await fetch(srv.url + "/api/agent/install", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets: ["nope"] }),
    });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /未知的接入目标/);
  } finally {
    if (savedHome === undefined) delete process.env.PINGSHENTUAN_AGENT_HOME;
    else process.env.PINGSHENTUAN_AGENT_HOME = savedHome;
    await srv.close();
  }
});

test("entry generated by install actually starts an MCP stdio server (initialize + tools/list)", () => {
  const fake = fakeEnv();
  const dir = tmpDir("pst-agent-e2e-");
  const cfg = path.join(dir, "council.config.json");
  writeFile(cfg, JSON.stringify({ reviewers: [{ preset: "deepseek" }], chairman: "DeepSeek" }));
  const res = installAgents({ targets: "project", configPath: cfg, envPath: path.join(dir, ".env"), ctx: { ...fake.ctx, project: dir } });
  assert.equal(res.results[0].ok, true);
  const entry = JSON.parse(fs.readFileSync(path.join(dir, ".mcp.json"), "utf8")).mcpServers.pingshentuan;
  const lines = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "agent-test", version: "1" } } },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
  ]
    .map((m) => JSON.stringify(m))
    .join("\n") + "\n";
  const proc = spawnSync(entry.command, entry.args, {
    cwd: dir,
    input: lines,
    encoding: "utf8",
    timeout: 20000,
    env: { ...process.env, ...(entry.env || {}) },
  });
  assert.equal(proc.status, 0, proc.stderr);
  const replies = proc.stdout
    .split(/\r?\n/)
    .filter((l) => l.trim().startsWith("{"))
    .map((l) => JSON.parse(l));
  const init = replies.find((r) => r.id === 1);
  assert.equal(init.result.serverInfo.name, "pingshentuan");
  const tools = replies.find((r) => r.id === 2);
  const names = tools.result.tools.map((t) => t.name);
  assert.ok(names.includes("review_document"));
  assert.ok(names.includes("compare_documents"));
});

test("server: /mcp Streamable HTTP MCP endpoint (initialize, tools/list, tools/call, 202, 405, auth)", async () => {
  const cwd = tmpDir("pst-mcp-http-");
  const srv = await startApiServer({ port: 0, cwd, demo: true });
  const rpc = (url, body, headers = {}) =>
    fetch(url + "/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
      body: JSON.stringify(body),
    });
  try {
    const initRes = await rpc(srv.url, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "https-test", version: "1" } } });
    assert.equal(initRes.status, 200);
    assert.match(initRes.headers.get("content-type") || "", /application\/json/);
    const init = await initRes.json();
    assert.equal(init.result.serverInfo.name, "pingshentuan");
    assert.equal(init.result.protocolVersion, "2025-06-18");

    const notif = await rpc(srv.url, { jsonrpc: "2.0", method: "notifications/initialized" });
    assert.equal(notif.status, 202);

    const list = await (await rpc(srv.url, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
    assert.ok(list.result.tools.some((t) => t.name === "review_document"));
    assert.equal(list.result.tools.length, 5);

    const call = await (await rpc(srv.url, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_models", arguments: {} } })).json();
    assert.equal(call.result.isError, false);
    assert.ok(call.result.content[0].text.length > 0);

    const parseErr = await fetch(srv.url + "/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: "{bad" });
    assert.equal(parseErr.status, 400);
    assert.equal((await parseErr.json()).error.code, -32700);

    const getRes = await fetch(srv.url + "/mcp");
    assert.equal(getRes.status, 405);
  } finally {
    await srv.close();
  }

  const srv2 = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true, token: "secret-token" });
  try {
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    const noAuth = await rpc(srv2.url, ping);
    assert.equal(noAuth.status, 401);
    const withAuth = await rpc(srv2.url, ping, { authorization: "Bearer secret-token" });
    assert.equal(withAuth.status, 200);
    assert.deepEqual((await withAuth.json()).result, {});
  } finally {
    await srv2.close();
  }
});

test("desktop UI includes the Agent direct-connect card and valid client script", () => {
  const html = renderDesktopAppHtml({ version: "0.0.0" });
  assert.match(html, /Agent 直接接入/);
  assert.match(html, /\/api\/agent\/clients/);
  assert.match(html, /\/api\/agent\/install/);
  assert.match(html, /agent-install/);
  assert.match(html, /agent-copy/);
  assert.match(html, /agent-copy-url/);
  assert.match(html, /mcpHttpUrl/);
  assert.match(html, /豆包/);
  new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
});
