import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCouncil } from "../src/council.js";
import { demoConfig, resolveConfig } from "../src/config.js";
import { computeCost, estimateCost, formatCost, normalizePricing, priceFor } from "../src/pricing.js";
import { renderLintMarkdown, runLint } from "../src/lint.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

const DOC = "# 测试方案\n\n- 条目一\n- 条目二\n- 条目三\n\n正文内容。";
const ENV = { PST_COST_KEY: "sk-test" };

function tmpDir(prefix = "pst-cost-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("pricing: priceFor matches built-ins and custom overrides; formatCost renders currencies", () => {
  assert.deepEqual(priceFor("deepseek-chat"), { input: 0.3, output: 1.2, match: "deepseek-chat" });
  assert.equal(priceFor("qwen-plus-2026").match, "qwen-plus");
  assert.equal(priceFor("unknown-model-xyz"), null);
  assert.equal(priceFor("my-gpt-4o-mini-proxy").match, "gpt-4o-mini");
  // custom override wins over built-in (custom entries are checked first)
  const custom = normalizePricing([{ match: "deepseek-chat", input: 9, output: 10 }]);
  assert.equal(custom.length, 1);
  assert.equal(priceFor("deepseek-chat", custom).input, 9);
  assert.equal(normalizePricing({ "MyModel": { input: 1, output: 2 } })[0].match, "mymodel");

  assert.equal(formatCost(0), "$0");
  assert.equal(formatCost(0.01234), "$0.0123");
  assert.equal(formatCost(2.5), "$2.50");
  assert.equal(formatCost(0.5, "CNY"), "¥0.5000");
  assert.equal(formatCost(0.00001), "$1.00e-5");
  assert.equal(formatCost(null), "—");
});

test("computeCost: aggregates by stage/model, unknown models, cached savings", () => {
  const meta = {
    stages: {
      reviews: [
        { name: "A", model: "model-a", usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 } },
        { name: "B", model: "model-b", usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 }, cached: true },
      ],
      critiques: [],
      final: { name: "A", model: "mystery-model", usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 } },
    },
  };
  const pricing = [{ match: "model-a", input: 1e6, output: 1e6 }, { match: "model-b", input: 1e6, output: 1e6 }];
  // model-a: 10 + 20 = 30 (per-call token counts * 1 USD/token = 30); model-b cached -> saved 30
  const cost = computeCost({ meta, pricing, currency: "USD" });
  assert.equal(cost.total, 30);
  assert.equal(cost.saved, 30);
  assert.deepEqual(cost.unknownModels, ["mystery-model"]);
  assert.equal(cost.byStage.reviews, 30);
  assert.equal(cost.calls.length, 3);
  assert.equal(cost.estimated, true);
});

test("estimateCost: upper-bound estimate with unknown models listed", () => {
  const est = estimateCost({
    reviewers: [
      { name: "A", model: "deepseek-chat" },
      { name: "B", model: "unknown-xyz" },
    ],
    chairman: { name: "A", model: "deepseek-chat" },
    inputChars: 3000,
    maxTokens: 2000,
    rounds: 2,
  });
  assert.equal(est.upperBound, true);
  assert.ok(est.total > 0);
  assert.deepEqual(est.unknownModels, ["unknown-xyz"]);
  assert.equal(est.rows.length, 5);
  assert.equal(est.rows.reduce((n, r) => n + r.calls, 0), 5);
});

test("runCouncil: computes cost from usage and enforces the budget between stages", async () => {
  const server = await startMockServer((record, res) => {
    const sys = record.body?.messages?.[0]?.content || "";
    jsonReply(res, sys.includes("主席") ? "# 合并评审意见\n\n- 主席汇总" : "## 评审\n\n- 独立评审");
  });
  const cwd = tmpDir();
  try {
    const baseConfig = {
      reviewers: [
        { name: "Alpha", baseUrl: server.url, model: "model-a", apiKeyEnv: "PST_COST_KEY" },
        { name: "Beta", baseUrl: server.url, model: "model-b", apiKeyEnv: "PST_COST_KEY" },
      ],
      chairman: "Alpha",
      options: {
        rounds: 2,
        retries: 0,
        timeoutMs: 3000,
        cache: false,
        pricing: { "model-a": { input: 1000, output: 1000 }, "model-b": { input: 1000, output: 1000 } },
      },
    };

    // 0.03 per call (10 prompt + 20 completion tokens at 1000 USD per 1M tokens)
    const ok = await runCouncil({ docText: DOC, docName: "doc.md", config: resolveConfig(baseConfig), outRoot: path.join(cwd, "ok"), env: ENV, cwd });
    assert.ok(ok.meta.cost);
    assert.equal(ok.meta.cost.currency, "USD");
    assert.ok(Math.abs(ok.meta.cost.total - 0.15) < 1e-9, `total=${ok.meta.cost.total}`); // 5 calls * 0.03
    assert.equal(ok.meta.stages.reviews.length, 2);
    assert.equal(ok.meta.stages.critiques.length, 2);

    // budget 0.05 -> after stage 1 (2 calls = 0.06) it must abort before critiques/chairman
    const tightConfig = resolveConfig({ ...baseConfig, options: { ...baseConfig.options, budget: 0.05 } });
    const out2 = path.join(cwd, "tight");
    await assert.rejects(
      runCouncil({ docText: DOC, docName: "doc.md", config: tightConfig, outRoot: out2, env: ENV, cwd }),
      /已超出预算/
    );
    const dirs = fs.readdirSync(out2);
    assert.equal(dirs.length, 1);
    const meta = JSON.parse(fs.readFileSync(path.join(out2, dirs[0], "meta.json"), "utf8"));
    assert.equal(meta.stages.reviews.length, 2);
    assert.equal(meta.stages.critiques.length, 0);
    assert.equal(meta.stages.final, null);
    assert.ok(meta.cost.total > 0.05);
    assert.ok(meta.finishedAt);
    assert.ok(fs.existsSync(path.join(out2, dirs[0], "reviews", "1-alpha.md")));
    // only the two review calls happened
    assert.equal(server.requests.length, 5 + 2);
  } finally {
    await server.close();
  }
});

test("lint: detects structural hints and renders markdown", () => {
  const doc = [
    "# 总标题",
    "### 跳级标题",
    "## 重复标题",
    "## 重复标题",
    "- 项目一",
    "* 项目二",
    "1. 第一",
    "3. 第三",
    "TODO 待补充这一段",
    "| A | B |",
    "| --- | --- |",
    "| 只有一列 |",
    "这是一段很长很长的正文。".repeat(60),
    "## 空章节",
    "```js",
    "const x = 1;",
  ].join("\n");
  const lint = runLint(doc);
  const rules = new Set(lint.findings.map((f) => f.rule));
  for (const rule of [
    "heading-skip",
    "duplicate-heading",
    "mixed-list-markers",
    "ordered-list-sequence",
    "placeholder",
    "table-column-mismatch",
    "long-paragraph",
    "empty-section",
    "unclosed-code-fence",
  ]) {
    assert.ok(rules.has(rule), `missing rule ${rule}; got ${[...rules].join(",")}`);
  }
  assert.ok(lint.stats.headings >= 4);
  assert.ok(lint.stats.listItems >= 4);
  assert.equal(lint.stats.tables, 1);
  const mdZh = renderLintMarkdown(lint, "zh");
  assert.match(mdZh, /# 本地规则检查/);
  assert.match(mdZh, /提示（\d+ 条）/);
  const mdEn = renderLintMarkdown(lint, "en");
  assert.match(mdEn, /# Local rule checks/);

  const clean = runLint("# 标题\n\n一段正常的话。\n\n## 小节\n\n- 甲\n- 乙\n");
  assert.equal(clean.findings.length, 0);
  assert.match(renderLintMarkdown(clean, "zh"), /未发现结构性提示/);
});

test("runCouncil: lint results land in meta/lint.md/html; lint can be disabled; cost chip renders when cost > 0", async () => {
  const cwd = tmpDir();
  const demo = await runCouncil({ docText: DOC, docName: "doc.md", config: demoConfig({ rounds: 1 }), outRoot: path.join(cwd, "demo"), cwd });
  assert.ok(demo.meta.lint);
  assert.equal(demo.meta.lint.stats.chars, DOC.length);
  assert.ok(fs.existsSync(path.join(demo.runDir, "lint.md")));
  const html = fs.readFileSync(demo.htmlPath, "utf8");
  assert.match(html, /本地规则检查/);
  assert.ok(demo.meta.cost);
  assert.equal(demo.meta.cost.total, 0);
  assert.ok(!html.includes("费用估算"), "no cost chip when total is 0");

  const noLint = await runCouncil({
    docText: DOC,
    docName: "doc.md",
    config: demoConfig({ rounds: 1, lint: false }),
    outRoot: path.join(cwd, "nolint"),
    cwd,
  });
  assert.equal(noLint.meta.lint, null);
  assert.ok(!fs.existsSync(path.join(noLint.runDir, "lint.md")));

  const { renderReportHtml } = await import("../src/html.js");
  const withCost = renderReportHtml({
    meta: {
      demo: false,
      chairman: "X",
      document: { name: "d.md", title: "T", sha256: "abc" },
      stages: { reviews: [] },
      options: {},
      cost: { currency: "USD", total: 0.1234, saved: 0 },
      lint: { stats: { chars: 5, headings: 1, listItems: 0, tables: 0, codeBlocks: 0 }, findings: [] },
    },
    finalMarkdown: "# 标题\n\n正文",
  });
  assert.match(withCost, /费用估算/);
  assert.match(withCost, /USD 0\.1234/);
  assert.match(withCost, /本地规则检查/);
  assert.match(withCost, /未发现结构性提示/);
});
