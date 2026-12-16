import test from "node:test";
import assert from "node:assert/strict";
import { DOC_TEMPLATES, FOCUS_DIMENSIONS, buildBrief, normalizeFocus } from "../src/templates.js";
import { DEFAULT_TEMPLATES, DEFAULT_TEMPLATES_BY_LANG, STAGES, buildMessages } from "../src/prompts.js";

test("normalizeFocus handles strings, arrays, 'all', dedupe and rejects unknown keys", () => {
  assert.deepEqual(normalizeFocus("logic, facts,logic"), ["logic", "facts"]);
  assert.deepEqual(normalizeFocus(["Metrics"]), ["metrics"]);
  assert.deepEqual(normalizeFocus("all"), Object.keys(FOCUS_DIMENSIONS));
  assert.deepEqual(normalizeFocus(""), []);
  assert.deepEqual(normalizeFocus(undefined), []);
  assert.throws(() => normalizeFocus("nonsense"), /未知的评审维度/);
});

test("buildBrief: empty for plain general docs; includes template and focus instructions", () => {
  assert.equal(buildBrief({}), "");
  const zh = buildBrief({ template: "prd", focus: ["logic", "metrics"] });
  assert.match(zh, /【评审重点】/);
  assert.match(zh, /需求文档/);
  assert.match(zh, /逻辑/);
  assert.match(zh, /目标与指标/);
  const en = buildBrief({ lang: "en", template: "paper", focus: "facts" });
  assert.match(en, /【Review focus】/);
  assert.match(en, /Academic paper/);
  assert.match(en, /Facts/);
  assert.throws(() => buildBrief({ template: "nope" }), /未知的评审模板/);
  assert.ok(DOC_TEMPLATES.prd.label.zh && DOC_TEMPLATES.prd.label.en);
});

test("prompts: bilingual templates exist for every stage", () => {
  for (const lang of ["zh", "en"]) {
    for (const stage of STAGES) {
      assert.ok(DEFAULT_TEMPLATES_BY_LANG[lang][stage], `missing template ${lang}/${stage}`);
    }
  }
  assert.ok(DEFAULT_TEMPLATES.review.includes("{{document}}"));
});

test("buildMessages fills placeholders safely and applies brief, checklist and language", () => {
  const zh = buildMessages({
    stage: "review",
    title: "标题",
    document: "正文 {{reviews}}",
    brief: "【评审重点】\n- 类型\n\n",
  });
  assert.equal(zh.length, 2);
  assert.equal(zh[0].role, "system");
  assert.match(zh[0].content, /评审专家/);
  assert.match(zh[1].content, /【文档标题】标题/);
  assert.match(zh[1].content, /【评审重点】/);
  assert.match(zh[1].content, /正文 \{\{reviews\}\}/);
  assert.ok(zh[1].content.includes('{"findings":[{"severity":"P0"'));
  assert.ok(zh[1].content.includes("```json") || zh[1].content.includes("json 代码块"));

  const en = buildMessages({ stage: "chairman", lang: "en", title: "T", document: "D", reviews: "R", critiques: "C" });
  assert.match(en[0].content, /chairman/);
  assert.match(en[1].content, /Merged Review/);
  assert.match(en[1].content, /【Independent reviews】\nR/);

  const fu = buildMessages({ stage: "followup", title: "T", document: "D", checklist: "- [P0] C1 foo" });
  assert.match(fu[0].content, /复审/);
  assert.match(fu[1].content, /- \[P0\] C1 foo/);
  const cfu = buildMessages({
    stage: "chairmanFollowup",
    title: "T",
    document: "D",
    checklist: "- [P0] C1 foo",
    reviews: "R",
    critiques: "C",
  });
  assert.match(cfu[1].content, /上轮问题核销总表/);

  const custom = buildMessages({ stage: "review", template: "自定义 {{title}} / {{document}}", title: "T", document: "D" });
  assert.ok(custom[1].content.startsWith("自定义 T / D"));
  assert.throws(() => buildMessages({ stage: "nope" }), /未知的提示词阶段/);
});
