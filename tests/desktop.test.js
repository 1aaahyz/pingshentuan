import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderDesktopAppHtml } from "../src/desktop-ui.js";
import { startApiServer } from "../src/server.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("desktop UI: renders the redesigned shell with sidebar, pages, bridge hooks and valid client JS", () => {
  const html = renderDesktopAppHtml({ version: "9.9.9" });
  assert.match(html, /评审团 · 桌面端/);
  assert.match(html, /NEW REVIEW/);
  assert.match(html, /把文档交给评审团/);
  assert.match(html, /新建评审/);
  assert.match(html, /历史报告/);
  assert.match(html, /模型与接入/);
  assert.match(html, /windowControl/);
  assert.match(html, /pingshentuanDesktop/);
  assert.match(html, /pick-doc/);
  assert.match(html, /9\.9\.9/);
  const script = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(script && script[1].length > 500);
  // client script must parse as valid JavaScript
  new Function(script[1]);
});

test("desktop shell files exist and pass node --check", () => {
  for (const rel of ["desktop/main.js", "desktop/preload.js", "desktop/build.js", "desktop/package.json", "desktop/README.md"]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing ${rel}`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "desktop", "package.json"), "utf8"));
  assert.equal(pkg.main, "main.js");
  assert.ok(pkg.devDependencies.electron);
  const mainSrc = fs.readFileSync(path.join(ROOT, "desktop", "main.js"), "utf8");
  assert.match(mainSrc, /startApiServer/);
  assert.match(mainSrc, /\/app/);
  assert.match(mainSrc, /frame:/);
  for (const rel of ["desktop/main.js", "desktop/preload.js", "desktop/build.js"]) {
    const res = spawnSync(process.execPath, ["--check", path.join(ROOT, rel)], { encoding: "utf8" });
    assert.equal(res.status, 0, `${rel}: ${res.stderr}`);
  }
});

test("server: GET /app serves the desktop UI shell (public even with token)", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "pst-dui-"));
  const srv = await startApiServer({ port: 0, host: "127.0.0.1", cwd, demo: true, token: "tok" });
  try {
    for (const p of ["/app", "/desktop"]) {
      const res = await fetch(srv.url + p);
      assert.equal(res.status, 200, p);
      assert.match(res.headers.get("content-type") || "", /text\/html/);
      const html = await res.text();
      assert.match(html, /把文档交给评审团/);
      assert.match(html, /pingshentuanDesktop/);
      assert.ok(!html.includes("__CLIENT_JS_PLACEHOLDER__"));
    }
    // the web dashboard at / is unchanged
    const dash = await fetch(srv.url + "/");
    assert.equal(dash.status, 200);
    assert.match(await dash.text(), /评审控制台/);
    // API still protected
    assert.equal((await fetch(srv.url + "/api/models")).status, 401);
  } finally {
    await srv.close();
  }
});
