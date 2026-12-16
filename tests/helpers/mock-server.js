import http from "node:http";

export async function startMockServer(handler) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    let json = null;
    try {
      json = JSON.parse(body);
    } catch {
      // keep null
    }
    const record = { method: req.method, url: req.url, headers: req.headers, body: json };
    requests.push(record);
    try {
      await handler(record, res, requests.length);
    } catch (err) {
      if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
      if (!res.writableEnded) res.end(JSON.stringify({ error: { message: String(err?.message || err) } }));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}/v1`,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

export function jsonReply(res, content, { usage, status = 200 } = {}) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(
    JSON.stringify({
      id: "mock-chatcmpl",
      object: "chat.completion",
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      usage: usage || { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    })
  );
}
