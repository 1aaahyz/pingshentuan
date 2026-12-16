import test from "node:test";
import assert from "node:assert/strict";
import {
  extractJsonBlocks,
  parseAllStructured,
  parseStructured,
  stripGeneratedHeader,
  stripStructuredBlock,
} from "../src/parse.js";
import { computeStats, countSeverities } from "../src/stats.js";

test("extractJsonBlocks finds fenced json blocks regardless of case", () => {
  const text = 'a\n```json\n{"a":1}\n```\nb\n```JSON\n{"b":2}\n```\n```js\nconst x = 1;\n```';
  const blocks = extractJsonBlocks(text);
  assert.equal(blocks.length, 2);
  assert.deepEqual(JSON.parse(blocks[0]), { a: 1 });
  assert.deepEqual(JSON.parse(blocks[1]), { b: 2 });
});

test("parseStructured picks the last valid block that matches expected keys", () => {
  const text = '```json\n{"foo":1}\n```\nnoise\n```json\n{"findings":[]}\n```\ntrailing\n```json\nnot json\n```';
  const res = parseStructured(text, { expectKeys: ["findings"] });
  assert.equal(res.ok, true);
  assert.deepEqual(res.data, { findings: [] });
  assert.equal(parseStructured("no code block here", { expectKeys: ["issues"] }).ok, false);
  assert.match(parseStructured("no code block here").error, /未找到/);
  assert.equal(parseStructured('```json\n[1,2,3]\n```', { expectKeys: ["issues"] }).ok, false);
});

test("parseAllStructured aggregates every valid block", () => {
  const text =
    '```json\n{"findings":[{"severity":"P0"}]}\n```\n```json\n{"findings":[{"severity":"P1"},{"severity":"P2"}]}\n```';
  const all = parseAllStructured(text, { expectKeys: ["findings"] });
  assert.equal(all.length, 2);
});

test("stripStructuredBlock removes the JSON block, its heading and instructions", () => {
  const raw = JSON.stringify({ findings: [] });
  const text = "# 题\n\n## 总体评价\n不错\n\n## 结构化结果（必须输出）\n在回答最后输出一个 json 代码块\n```json\n" + raw + "\n```";
  const cleaned = stripStructuredBlock(text, raw);
  assert.ok(!cleaned.includes("```"));
  assert.ok(!cleaned.includes("结构化结果"));
  assert.ok(!cleaned.includes("在回答最后"));
  assert.match(cleaned, /# 题/);
  assert.match(cleaned, /不错/);

  const enRaw = JSON.stringify({ issues: [] });
  const enText = "# Title\n\nBody\n\n## Structured result (required)\nEnd your answer with...\n```json\n" + enRaw + "\n```";
  const enCleaned = stripStructuredBlock(enText, enRaw);
  assert.ok(!enCleaned.includes("Structured result"));
  assert.match(enCleaned, /# Title/);
  assert.match(enCleaned, /Body/);
});

test("stripGeneratedHeader removes the leading HTML comment", () => {
  assert.equal(stripGeneratedHeader("<!-- a -->\n\n# Hi\nbody"), "# Hi\nbody");
});

test("countSeverities and computeStats aggregate reviewer findings and chairman consensus", () => {
  assert.deepEqual(countSeverities([{ severity: "p0" }, { severity: "P1" }, { severity: "x" }, {}]), { P0: 1, P1: 1, P2: 0 });
  const review1 = 'text\n```json\n{"findings":[{"severity":"P0"},{"severity":"P1"}]}\n```';
  const review2 = 'text\n```json\n{"findings":[{"severity":"P1"}]}\n```\n```json\n{"findings":[{"severity":"P2"}]}\n```';
  const chairman = {
    ok: true,
    data: {
      verdict: "Revise",
      issues: [
        { severity: "P0", title: "A", raisedBy: ["r1", "r2"] },
        { severity: "P1", title: "B", raisedBy: ["r1"] },
        { severity: "P1", title: "C", raisedBy: ["r1", "r2"] },
      ],
      disputes: [{ topic: "t" }],
      actions: ["a1", "a2"],
    },
  };
  const stats = computeStats({
    reviews: [
      { name: "r1", content: review1 },
      { name: "r2", content: review2 },
    ],
    chairmanParsed: chairman,
  });
  assert.equal(stats.reviewerFindings[0].total, 2);
  assert.equal(stats.reviewerFindings[1].total, 2);
  assert.equal(stats.chairman.parsed, true);
  assert.equal(stats.chairman.verdict, "revise");
  assert.equal(stats.chairman.issueCount, 3);
  assert.equal(stats.chairman.consensus, 2);
  assert.equal(stats.chairman.consensusRate, 67);
  assert.equal(stats.chairman.disputeCount, 1);
  assert.equal(stats.chairman.actionCount, 2);
  assert.equal(stats.followUp, undefined);

  const fu = computeStats({
    reviews: [],
    chairmanParsed: {
      ok: true,
      data: {
        verdict: "pass",
        issues: [],
        disputes: [],
        actions: [],
        checklist: [
          { item: "x", status: "Resolved" },
          { item: "y", status: "partial" },
          { item: "z", status: "unresolved" },
        ],
      },
    },
    followUpMode: true,
  });
  assert.deepEqual(
    { r: fu.followUp.resolved, p: fu.followUp.partial, u: fu.followUp.unresolved, rate: fu.followUp.resolutionRate },
    { r: 1, p: 1, u: 1, rate: 50 }
  );

  const no = computeStats({ reviews: [{ name: "r1", content: "plain" }], chairmanParsed: { ok: false } });
  assert.equal(no.chairman.parsed, false);
  assert.equal(no.reviewerFindings[0].parsed, false);
});
