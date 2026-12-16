import test from "node:test";
import assert from "node:assert/strict";
import { ProviderError, chatCompletion } from "../src/providers.js";
import { jsonReply, startMockServer } from "./helpers/mock-server.js";

const baseOptions = { maxTokens: 128, temperature: 0.2, timeoutMs: 3000, retries: 2, retryBaseMs: 5 };

function agentFor(url, extra = {}) {
  return { name: "Alpha", baseUrl: url, model: "test-model", apiKeyEnv: "PST_TEST_KEY", ...extra };
}

test("chatCompletion sends an OpenAI-compatible request and parses content/usage", async () => {
  const server = await startMockServer(async (record, res) => {
    jsonReply(res, "你好，世界", { usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 } });
  });
  try {
    const result = await chatCompletion({
      agent: agentFor(server.url),
      messages: [{ role: "user", content: "hi" }],
      options: { ...baseOptions, env: { PST_TEST_KEY: "sk-test" } },
    });
    assert.equal(result.content, "你好，世界");
    assert.deepEqual(result.usage, { promptTokens: 7, completionTokens: 3, totalTokens: 10 });
    assert.equal(server.requests.length, 1);
    const req = server.requests[0];
    assert.equal(req.url, "/v1/chat/completions");
    assert.equal(req.headers.authorization, "Bearer sk-test");
    assert.equal(req.body.model, "test-model");
    assert.equal(req.body.max_tokens, 128);
    assert.equal(req.body.temperature, 0.2);
    assert.equal(req.body.stream, false);
  } finally {
    await server.close();
  }
});

test("chatCompletion retries retryable errors and then succeeds", async () => {
  const server = await startMockServer(async (record, res, n) => {
    if (n < 3) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "boom" } }));
      return;
    }
    jsonReply(res, "第三次成功");
  });
  try {
    const result = await chatCompletion({
      agent: agentFor(server.url),
      messages: [{ role: "user", content: "hi" }],
      options: { ...baseOptions, env: { PST_TEST_KEY: "k" } },
    });
    assert.equal(result.content, "第三次成功");
    assert.equal(server.requests.length, 3);
  } finally {
    await server.close();
  }
});

test("chatCompletion does not retry non-retryable errors", async () => {
  const server = await startMockServer(async (record, res) => {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "invalid model" } }));
  });
  try {
    await assert.rejects(
      chatCompletion({
        agent: agentFor(server.url),
        messages: [{ role: "user", content: "hi" }],
        options: { ...baseOptions, env: { PST_TEST_KEY: "k" } },
      }),
      (err) => err instanceof ProviderError && /HTTP 400/.test(err.message) && /invalid model/.test(err.message)
    );
    assert.equal(server.requests.length, 1);
  } finally {
    await server.close();
  }
});

test("chatCompletion gives up after exhausting retries", async () => {
  const server = await startMockServer(async (record, res) => {
    res.writeHead(503, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "overloaded" } }));
  });
  try {
    await assert.rejects(
      chatCompletion({
        agent: agentFor(server.url),
        messages: [{ role: "user", content: "hi" }],
        options: { ...baseOptions, retries: 2, env: { PST_TEST_KEY: "k" } },
      }),
      /HTTP 503/
    );
    assert.equal(server.requests.length, 3);
  } finally {
    await server.close();
  }
});

test("chatCompletion fails before any network call when the API key is missing", async () => {
  let called = 0;
  const fetchImpl = async () => {
    called++;
    throw new Error("should not be called");
  };
  await assert.rejects(
    chatCompletion({
      agent: agentFor("http://127.0.0.1:1/v1"),
      messages: [],
      options: { ...baseOptions, env: {}, fetchImpl },
    }),
    /缺少 API Key/
  );
  assert.equal(called, 0);
});

test("chatCompletion turns a timeout into a readable error", async () => {
  const server = await startMockServer((record, res) => {
    setTimeout(() => {
      try {
        if (!res.writableEnded) jsonReply(res, "too late");
      } catch {
        // socket already closed
      }
    }, 300);
  });
  try {
    await assert.rejects(
      chatCompletion({
        agent: agentFor(server.url),
        messages: [{ role: "user", content: "hi" }],
        options: { ...baseOptions, timeoutMs: 40, retries: 0, env: { PST_TEST_KEY: "k" } },
      }),
      /超时/
    );
  } finally {
    await server.close();
  }
});

test("chatCompletion falls back to reasoning_content and joins array content", async () => {
  const server = await startMockServer(async (record, res, n) => {
    res.writeHead(200, { "content-type": "application/json" });
    if (n === 1) {
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "", reasoning_content: "来自 reasoning 的答案" } }] }));
    } else {
      res.end(
        JSON.stringify({
          choices: [
            { message: { role: "assistant", content: [{ type: "text", text: "第一段" }, { type: "text", text: "第二段" }] } },
          ],
        })
      );
    }
  });
  try {
    const a = await chatCompletion({
      agent: agentFor(server.url),
      messages: [],
      options: { ...baseOptions, env: { PST_TEST_KEY: "k" } },
    });
    assert.equal(a.content, "来自 reasoning 的答案");
    const b = await chatCompletion({
      agent: agentFor(server.url),
      messages: [],
      options: { ...baseOptions, env: { PST_TEST_KEY: "k" } },
    });
    assert.equal(b.content, "第一段第二段");
  } finally {
    await server.close();
  }
});

test("chatCompletion mock agents need neither API key nor network", async () => {
  const result = await chatCompletion({
    agent: { name: "模拟评审 A", mock: true, model: "mock-reviewer-1" },
    messages: [
      { role: "system", content: "评审专家" },
      { role: "user", content: "x" },
    ],
    meta: { stage: "review", title: "测试标题", docText: "# 测试标题\n- 一\n- 二\n- 三", reviewerIndex: 0 },
  });
  assert.match(result.content, /测试标题/);
  assert.match(result.content, /## 总体评价/);
  assert.equal(result.usage.totalTokens, 0);
});
