import test from "node:test";
import assert from "node:assert/strict";
import * as api from "pingshentuan";

test("package exports the programmatic API (self-reference via package exports)", () => {
  for (const name of [
    "runCouncil",
    "selectAgents",
    "extractTitle",
    "CouncilError",
    "resolveConfig",
    "loadConfig",
    "demoConfig",
    "PRESETS",
    "DEFAULT_OPTIONS",
    "ConfigError",
    "chatCompletion",
    "ProviderError",
    "resolveApiKey",
    "buildMessages",
    "DEFAULT_TEMPLATES",
    "loadDotEnv",
    "mockComplete",
    "startApiServer",
    "createApiServer",
    "listReportRuns",
    "resolveReportRun",
    "renderReportHtml",
    "renderMarkdown",
    "computeStats",
    "loadPreviousReport",
    "splitDocument",
    "VERSION",
  ]) {
    assert.ok(name in api, `missing export: ${name}`);
  }
  assert.equal(typeof api.runCouncil, "function");
  assert.equal(typeof api.resolveConfig, "function");
  assert.ok(Object.keys(api.PRESETS).includes("deepseek"));
});
