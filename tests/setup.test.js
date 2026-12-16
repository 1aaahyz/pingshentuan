import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  SETUP_PROFILES,
  SETUP_PROVIDERS,
  buildSetupConfig,
  generateAgentTemplates,
  mergeEnvText,
  resolveEnvUpdates,
  writeSetupFiles,
} from "../src/setup.js";
import { resolveConfig } from "../src/config.js";
import { startApiServer } from "../src/server.js";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "pingshentuan.js");

// 隔离默认数据目录
process.env.PINGSHENTUAN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-"));

function tmpDir(prefix = "pst-setup-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("buildSetupConfig: providers / models / chairman validation and merging with existing config", () => {
  const a = buildSetupConfig({ providers: ["deepseek", "qwen", "kimi"], chairman: "Qwen" });
  assert.deepEqual(a.config.reviewers, [{ preset: "deepseek" }, { preset: "qwen" }, { preset: "kimi" }]);
  assert.equal(a.config.chairman, "Qwen");
  assert.equal(a.chairman, "Qwen");
  assert.equal(a.reviewersInfo.length, 3);
  assert.equal(a.reviewersInfo[0].apiKeyEnv, "DEEPSEEK_API_KEY");
  assert.equal(a.reviewersInfo[0].apiKeyOptional, false);

  const b = buildSetupConfig({
    providers: ["deepseek", "ollama"],
    models: { deepseek: "deepseek-reasoner", ollama: "qwen3:14b" },
    existingConfig: { options: { rounds: 1, lang: "en" }, prompts: { review: "p/my.md" } },
  });
  assert.equal(b.config.reviewers[0].model, "deepseek-reasoner");
  assert.equal(b.config.reviewers[1].model, "qwen3:14b");
  assert.deepEqual(b.config.options, { rounds: 1, lang: "en" });
  assert.deepEqual(b.config.prompts, { review: "p/my.md" });
  assert.equal(b.config.chairman, "DeepSeek");

  // default model is omitted when unchanged
  const c = buildSetupConfig({ providers: ["openai"], models: { openai: "gpt-4.1-mini" } });
  assert.deepEqual(c.config.reviewers, [{ preset: "openai" }]);

  assert.throws(() => buildSetupConfig({ providers: ["nope"] }), /未知的模型预设/);
  assert.throws(() => buildSetupConfig({ providers: ["deepseek"], chairman: "Qwen" }), /不在已选评审中/);
  assert.throws(() => buildSetupConfig({ providers: [] }), /至少选择一个模型提供商/);
  assert.ok(SETUP_PROFILES.starter.providers.includes("deepseek"));
  assert.ok(SETUP_PROVIDERS.includes("qwen"));
  assert.ok(SETUP_PROFILES.local.providers.includes("ollama"));
});

test("resolveEnvUpdates and mergeEnvText update in place, keep comments/other keys and avoid duplicates", () => {
  const updates = resolveEnvUpdates({ deepseek: "sk-d", DASHSCOPE_API_KEY: "sk-q", empty: "  ", unrelated: "" });
  assert.deepEqual(updates, { DEEPSEEK_API_KEY: "sk-d", DASHSCOPE_API_KEY: "sk-q" });
  const text = mergeEnvText("# header\nDEEPSEEK_API_KEY=old\nOTHER=keep\n\n", updates);
  assert.match(text, /^# header\n/);
  assert.match(text, /DEEPSEEK_API_KEY=sk-d/);
  assert.match(text, /DASHSCOPE_API_KEY=sk-q/);
  assert.match(text, /OTHER=keep/);
  assert.ok(!text.includes("old"));
  assert.equal(text.split("DEEPSEEK_API_KEY=").length - 1, 1);
});

test("writeSetupFiles + generateAgentTemplates produce valid config, env and agent templates", () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, ".env"), "DEEPSEEK_API_KEY=old\nKEEP_ME=1\n", "utf8");
  const written = writeSetupFiles({
    outDir: dir,
    providers: ["deepseek", "qwen"],
    keys: { deepseek: "sk-new", qwen: "sk-q" },
    chairman: "Qwen",
    models: { qwen: "qwen-max" },
  });
  const cfgRaw = JSON.parse(fs.readFileSync(written.configPath, "utf8"));
  assert.deepEqual(cfgRaw.reviewers, [{ preset: "deepseek" }, { preset: "qwen", model: "qwen-max" }]);
  assert.equal(cfgRaw.chairman, "Qwen");
  const resolved = resolveConfig(cfgRaw);
  assert.equal(resolved.reviewers.length, 2);
  const envText = fs.readFileSync(written.envPath, "utf8");
  assert.match(envText, /DEEPSEEK_API_KEY=sk-new/);
  assert.match(envText, /DASHSCOPE_API_KEY=sk-q/);
  assert.match(envText, /KEEP_ME=1/);

  const agent = generateAgentTemplates({ outDir: dir, configPath: written.configPath, envPath: written.envPath, providers: ["deepseek", "qwen"] });
  assert.equal(agent.dir, path.join(dir, "pingshentuan-integrations"));
  const mcp = JSON.parse(fs.readFileSync(agent.mcpPath, "utf8"));
  const entry = mcp.mcpServers.pingshentuan;
  assert.equal(entry.command, process.execPath);
  assert.ok(entry.args.includes("mcp"));
  assert.ok(entry.args.includes(path.resolve(written.configPath)));
  assert.ok(entry.args.includes(path.resolve(written.envPath)));
  const yml = fs.readFileSync(agent.actionPath, "utf8");
  assert.match(yml, /1aaahyz\/pingshentuan@main/);
  assert.match(yml, /DEEPSEEK_API_KEY/);
  assert.match(yml, /DASHSCOPE_API_KEY/);
  const promptText = fs.readFileSync(agent.promptPath, "utf8");
  assert.match(promptText, /review_document/);
  assert.match(promptText, /pingshentuan\/DeepSeek/);
  assert.ok(agent.files.includes(agent.promptPath));
  assert.match(fs.readFileSync(agent.readmePath, "utf8"), /接入模板/);
  assert.match(fs.readFileSync(agent.readmePath, "utf8"), /pingshentuan agent install/);

  // second run merges existing options/prompts instead of wiping them
  const cfgRaw2 = JSON.parse(fs.readFileSync(written.configPath, "utf8"));
  cfgRaw2.options = { rounds: 1, lang: "en" };
  fs.writeFileSync(written.configPath, JSON.stringify(cfgRaw2), "utf8");
  const written2 = writeSetupFiles({ outDir: dir, providers: ["kimi"], keys: {} });
  const cfgRaw3 = JSON.parse(fs.readFileSync(written2.configPath, "utf8"));
  assert.deepEqual(cfgRaw3.reviewers, [{ preset: "kimi" }]);
  assert.deepEqual(cfgRaw3.options, { rounds: 1, lang: "en" });
});

test("cli setup: --profile / --providers / --key / --model / --no-agent and validation", () => {
  const dir = tmpDir("pst-setup-cli-");
  const run = (args) => spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8" });

  const res = run(["setup", "--profile", "lean", "--key", "deepseek=sk-abc", "--key", "qwen=sk-q", "--model", "qwen=qwen-max", "--out", dir]);
  assert.equal(res.status, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /配置已自动生成/);
  assert.match(res.stdout, /Agent 接入模板已生成/);
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, "council.config.json"), "utf8"));
  assert.equal(cfg.chairman, "DeepSeek");
  assert.deepEqual(cfg.reviewers, [{ preset: "deepseek" }, { preset: "qwen", model: "qwen-max" }]);
  const env = fs.readFileSync(path.join(dir, ".env"), "utf8");
  assert.match(env, /DEEPSEEK_API_KEY=sk-abc/);
  assert.match(env, /DASHSCOPE_API_KEY=sk-q/);
  assert.ok(fs.existsSync(path.join(dir, "pingshentuan-integrations", "mcp.json")));
  assert.ok(fs.existsSync(path.join(dir, "pingshentuan-integrations", "review-docs.yml")));
  assert.ok(fs.existsSync(path.join(dir, "pingshentuan-integrations", "README.md")));

  // local profile needs no keys; --no-agent skips templates
  const dir2 = tmpDir("pst-setup-cli-");
  const local = run(["setup", "--profile", "local", "--out", dir2, "--no-agent"]);
  assert.equal(local.status, 0, local.stderr || local.stdout);
  assert.match(local.stdout, /无需 Key/);
  assert.ok(!fs.existsSync(path.join(dir2, "pingshentuan-integrations")));
  const cfg2 = JSON.parse(fs.readFileSync(path.join(dir2, "council.config.json"), "utf8"));
  assert.deepEqual(cfg2.reviewers.map((r) => r.preset), ["ollama", "vllm"]);
  assert.equal(cfg2.chairman, "Ollama");

  const dir3 = tmpDir("pst-setup-cli-");
  const custom = run(["setup", "--providers", "openai,openrouter", "--chair", "OpenRouter", "--out", dir3]);
  assert.equal(custom.status, 0, custom.stderr || custom.stdout);
  const cfg3 = JSON.parse(fs.readFileSync(path.join(dir3, "council.config.json"), "utf8"));
  assert.deepEqual(cfg3.reviewers.map((r) => r.preset), ["openai", "openrouter"]);
  assert.equal(cfg3.chairman, "OpenRouter");

  const noFlags = run(["setup"]);
  assert.equal(noFlags.status, 2);
  assert.match(noFlags.stderr, /非交互环境/);

  const badProfile = run(["setup", "--profile", "nope", "--out", dir3]);
  assert.equal(badProfile.status, 2);
  assert.match(badProfile.stderr, /未知的接入模板/);

  const badChair = run(["setup", "--providers", "deepseek", "--chair", "Qwen", "--out", dir3]);
  assert.equal(badChair.status, 2);
  assert.match(badChair.stderr, /不在已选评审中/);
});

test("server: GET/POST /api/setup writes config + env + agent templates and reloads models; demo mode rejects", async () => {
  const saved = { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY, ZHIPU_API_KEY: process.env.ZHIPU_API_KEY };
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.ZHIPU_API_KEY;
  const cwd = tmpDir("pst-setup-srv-");
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, configPath: "council.config.json", envPath: ".env", demo: false });
  try {
    const get1 = await fetch(srv.url + "/api/setup").then((r) => r.json());
    assert.equal(get1.ok, true);
    assert.equal(get1.demo, false);
    assert.ok(get1.providers.some((p) => p.preset === "deepseek" && p.apiKeyEnv === "DEEPSEEK_API_KEY"));
    assert.ok(get1.profiles.starter);

    const res = await fetch(srv.url + "/api/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providers: ["deepseek", "glm"], keys: { deepseek: "sk-srv-1" }, chairman: "GLM", models: { glm: "glm-4-plus" } }),
    });
    const json = await res.json();
    assert.equal(res.status, 200, JSON.stringify(json));
    assert.equal(json.ok, true);
    assert.equal(json.configPath, path.join(cwd, "council.config.json"));
    assert.equal(json.chairman, "GLM");
    assert.ok(fs.existsSync(path.join(cwd, ".env")));
    assert.ok(json.files.some((f) => f.endsWith("mcp.json")));
    assert.equal(json.reviewers[0].keyReady, true);
    assert.equal(json.reviewers[1].keyReady, false);
    assert.equal(process.env.DEEPSEEK_API_KEY, "sk-srv-1");

    const models = await fetch(srv.url + "/api/models").then((r) => r.json());
    assert.equal(models.reviewers.length, 2);
    assert.equal(models.reviewers[0].keyStatus, "set");
    assert.equal(models.reviewers[1].keyStatus, "missing");
    assert.equal(models.chairman, "GLM");

    const bad = await fetch(srv.url + "/api/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providers: [] }) });
    assert.equal(bad.status, 400);
    const badChair = await fetch(srv.url + "/api/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providers: ["deepseek"], chairman: "Qwen" }) });
    assert.equal(badChair.status, 400);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await srv.close();
  }

  const cwd2 = tmpDir("pst-setup-demo-");
  const srvDemo = await startApiServer({ port: 0, host: "127.0.0.1", cwd: cwd2, demo: true });
  try {
    const res = await fetch(srvDemo.url + "/api/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providers: ["deepseek"] }) });
    assert.equal(res.status, 409);
    assert.match((await res.json()).error, /演示模式/);
    assert.ok(!fs.existsSync(path.join(cwd2, "council.config.json")));
  } finally {
    await srvDemo.close();
  }
});

test("desktop UI includes the quick setup wizard and valid client script", () => {
  const html = renderDesktopAppHtml({ version: "0.0.0" });
  assert.match(html, /快速接入向导/);
  assert.match(html, /\/api\/setup/);
  assert.match(html, /setup-providers/);
  assert.match(html, /setup-save/);
  new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
});
