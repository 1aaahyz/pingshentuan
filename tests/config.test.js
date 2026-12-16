import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ConfigError,
  DEFAULT_OPTIONS,
  PRESETS,
  demoConfig,
  loadConfig,
  loadPromptOverrides,
  resolveConfig,
} from "../src/config.js";
import { resolveApiKey } from "../src/providers.js";
import { loadDotEnv } from "../src/env.js";

test("preset expands to baseUrl/model/apiKeyEnv; default chairman is the first reviewer", () => {
  const cfg = resolveConfig({
    reviewers: [{ preset: "deepseek" }, { preset: "qwen", name: "千问", model: "qwen-max" }],
  });
  assert.equal(cfg.reviewers[0].name, "DeepSeek");
  assert.equal(cfg.reviewers[0].baseUrl, PRESETS.deepseek.baseUrl);
  assert.equal(cfg.reviewers[0].apiKeyEnv, "DEEPSEEK_API_KEY");
  assert.equal(cfg.reviewers[1].name, "千问");
  assert.equal(cfg.reviewers[1].model, "qwen-max");
  assert.equal(cfg.reviewers[1].baseUrl, PRESETS.qwen.baseUrl);
  assert.equal(cfg.chairman, cfg.reviewers[0]);
  assert.equal(cfg.options.rounds, DEFAULT_OPTIONS.rounds);
});

test("chairman can reference a reviewer by name or be a standalone object", () => {
  const cfg = resolveConfig({ reviewers: [{ preset: "deepseek" }, { preset: "kimi" }], chairman: "kimi" });
  assert.equal(cfg.chairman, cfg.reviewers[1]);

  const cfg2 = resolveConfig({
    reviewers: [{ preset: "deepseek" }],
    chairman: { preset: "qwen", name: "裁判" },
  });
  assert.equal(cfg2.chairman.name, "裁判");
  assert.equal(cfg2.chairman.model, PRESETS.qwen.model);
  assert.equal(cfg2.chairman.baseUrl, PRESETS.qwen.baseUrl);
  assert.ok(!cfg2.reviewers.includes(cfg2.chairman));
});

test("config validation errors are descriptive", () => {
  assert.throws(() => resolveConfig({ reviewers: [] }), /至少需要一个 reviewers/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "nope" }] }), /未知预设/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }, { preset: "deepseek" }] }), /名称重复/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], chairman: "Nobody" }), /可选：DeepSeek/);
  assert.throws(() => resolveConfig({ reviewers: [{ name: "x", baseUrl: "", model: "m" }] }), /缺少 baseUrl/);
  assert.throws(() => resolveConfig({ reviewers: [{ preset: "deepseek" }], options: { rounds: 3 } }), /rounds/);
});

test("loadConfig reports missing files and invalid JSON with hints", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pst-cfg-"));
  assert.throws(() => loadConfig(path.join(dir, "nope.json")), /pingshentuan init/);
  fs.writeFileSync(path.join(dir, "bad.json"), "{ not json", "utf8");
  assert.throws(() => loadConfig(path.join(dir, "bad.json")), ConfigError);
});

test("loadConfig reads a file and resolves prompt overrides relative to the config dir", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pst-cfg-"));
  fs.writeFileSync(
    path.join(dir, "council.config.json"),
    JSON.stringify({
      reviewers: [{ preset: "deepseek" }],
      prompts: { review: "prompts/review.md", nonsense: "x" },
    }),
    "utf8"
  );
  fs.mkdirSync(path.join(dir, "prompts"));
  fs.writeFileSync(path.join(dir, "prompts", "review.md"), "自定义模板 {{document}}", "utf8");
  const cfg = loadConfig(path.join(dir, "council.config.json"));
  assert.equal(cfg.reviewers[0].name, "DeepSeek");
  const overrides = loadPromptOverrides(cfg);
  assert.equal(overrides.review, "自定义模板 {{document}}");
  assert.equal(overrides.nonsense, undefined);
  assert.throws(() => loadPromptOverrides({ ...cfg, promptOverrides: { review: "missing.md" } }), /无法读取/);
});

test("resolveApiKey prefers a literal apiKey, then the env var", () => {
  const env = { MY_TEST_KEY: "sk-from-env" };
  assert.equal(resolveApiKey({ apiKeyEnv: "MY_TEST_KEY" }, env), "sk-from-env");
  assert.equal(resolveApiKey({ apiKeyEnv: "MY_TEST_KEY", apiKey: "sk-literal" }, env), "sk-literal");
  assert.equal(resolveApiKey({ apiKeyEnv: "MISSING_KEY" }, env), "");
  assert.equal(resolveApiKey({ apiKeyEnv: "MY_TEST_KEY" }, {}), "");
});

test("loadDotEnv parses quotes and comments and never overrides existing env", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pst-env-"));
  const file = path.join(dir, ".env");
  fs.writeFileSync(
    file,
    [
      "# comment",
      "PST_TEST_A=plain",
      'PST_TEST_B="quoted value"',
      "export PST_TEST_C='single # kept'",
      "PST_TEST_D=value # trailing comment",
      "PST_TEST_A_ALREADY=from-file",
    ].join("\n"),
    "utf8"
  );
  process.env.PST_TEST_A_ALREADY = "from-process";
  try {
    const loaded = loadDotEnv(file);
    assert.equal(loaded.PST_TEST_A, "plain");
    assert.equal(loaded.PST_TEST_B, "quoted value");
    assert.equal(loaded.PST_TEST_C, "single # kept");
    assert.equal(loaded.PST_TEST_D, "value");
    assert.equal(process.env.PST_TEST_A, "plain");
    assert.equal(process.env.PST_TEST_B, "quoted value");
    assert.equal(process.env.PST_TEST_C, "single # kept");
    assert.equal(process.env.PST_TEST_D, "value");
    assert.equal(process.env.PST_TEST_A_ALREADY, "from-process");
  } finally {
    for (const key of ["PST_TEST_A", "PST_TEST_B", "PST_TEST_C", "PST_TEST_D", "PST_TEST_A_ALREADY"]) {
      delete process.env[key];
    }
  }
});

test("demoConfig provides three mock reviewers and a mock chairman", () => {
  const cfg = demoConfig();
  assert.equal(cfg.demo, true);
  assert.equal(cfg.reviewers.length, 3);
  assert.ok(cfg.reviewers.every((r) => r.mock === true));
  assert.equal(cfg.chairman.mock, true);
  assert.ok(!cfg.reviewers.includes(cfg.chairman));
});
