import test from "node:test";
import assert from "node:assert/strict";
import { UsageError, formatMs, mapPool, parseFlags, slugify, timestamp } from "../src/utils.js";

test("slugify keeps CJK, strips extension and odd characters", () => {
  assert.equal(slugify("我的方案.md"), "我的方案");
  assert.equal(slugify("Demo Doc (v2).md"), "demo-doc-v2");
  assert.equal(slugify("!!!"), "doc");
  assert.equal(slugify("", "fallback"), "fallback");
  assert.ok(slugify("a".repeat(100)).length <= 40);
});

test("timestamp formats as YYYYMMDD-HHmmss", () => {
  assert.equal(timestamp(new Date(2026, 11, 16, 17, 5, 9)), "20261216-170509");
});

test("formatMs", () => {
  assert.equal(formatMs(12), "12ms");
  assert.equal(formatMs(1500), "1.5s");
  assert.equal(formatMs(65000), "1m5s");
});

test("parseFlags handles aliases, inline values, booleans and positionals", () => {
  const spec = {
    config: { type: "string", alias: "c" },
    demo: { type: "boolean" },
    rounds: { type: "string" },
  };
  const { flags, positionals } = parseFlags(["doc.md", "-c", "a.json", "--demo", "--rounds=1"], spec);
  assert.deepEqual(positionals, ["doc.md"]);
  assert.equal(flags.config, "a.json");
  assert.equal(flags.demo, true);
  assert.equal(flags.rounds, "1");
  assert.equal(parseFlags(["--demo=false"], spec).flags.demo, false);
  assert.throws(() => parseFlags(["--nope"], spec), UsageError);
  assert.throws(() => parseFlags(["--config"], spec), UsageError);
});

test("mapPool preserves order and respects the concurrency limit", async () => {
  let active = 0;
  let peak = 0;
  const items = [0, 1, 2, 3, 4, 5, 6];
  const out = await mapPool(items, 3, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5 + (n % 3) * 4));
    active--;
    return n * 2;
  });
  assert.deepEqual(out, [0, 2, 4, 6, 8, 10, 12]);
  assert.ok(peak <= 3 && peak >= 2, `peak concurrency was ${peak}`);
  assert.deepEqual(await mapPool([], 3, async () => 1), []);
});
