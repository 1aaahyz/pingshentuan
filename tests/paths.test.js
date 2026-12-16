import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { APP_FOLDER_NAME, dataPaths, ensureDataHome, resolveDataHome } from "../src/paths.js";
import { runCouncil } from "../src/council.js";
import { demoConfig } from "../src/config.js";

test("paths: PINGSHENTUAN_HOME / PINGSHENTUAN_DATA_DIR override and directory layout", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pst-paths-"));
  const custom = path.join(root, "my-home");
  assert.equal(resolveDataHome({ env: { PINGSHENTUAN_HOME: custom } }), path.resolve(custom));
  assert.equal(resolveDataHome({ env: { PINGSHENTUAN_DATA_DIR: path.join(root, "data") } }), path.resolve(path.join(root, "data")));
  assert.equal(resolveDataHome({ env: { PINGSHENTUAN_HOME: "  " } }) !== "", true);
  const p = dataPaths({ env: { PINGSHENTUAN_HOME: custom } });
  assert.equal(p.home, path.resolve(custom));
  assert.equal(p.reports, path.join(path.resolve(custom), "reports"));
  assert.equal(p.cache, path.join(path.resolve(custom), "cache"));
  assert.equal(p.tmp, path.join(path.resolve(custom), "tmp"));
});

test("paths: default home is absolute and ends with Pingshentuan (D:\\Pingshentuan on Windows with D:)", () => {
  const def = resolveDataHome({ env: {} });
  assert.ok(path.isAbsolute(def));
  assert.equal(path.basename(def), APP_FOLDER_NAME);
  assert.equal(APP_FOLDER_NAME, "Pingshentuan");
  if (process.platform === "win32" && fs.existsSync("D:\\")) {
    assert.equal(def.toLowerCase(), path.join("D:\\", APP_FOLDER_NAME).toLowerCase());
  }
});

test("paths: ensureDataHome creates home / reports / cache / tmp", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pst-paths-"));
  const home = path.join(root, "home");
  const p = ensureDataHome({ env: { PINGSHENTUAN_HOME: home } });
  for (const dir of [p.home, p.reports, p.cache, p.tmp]) assert.ok(fs.existsSync(dir), dir);
});

test("paths: runCouncil default outRoot lands in <home>/reports and never scatters into cwd", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "pst-cwd-"));
  const home = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pst-home-")), "Pingshentuan");
  const prev = process.env.PINGSHENTUAN_HOME;
  process.env.PINGSHENTUAN_HOME = home;
  try {
    const result = await runCouncil({
      docText: "# 落盘测试\n\n- a\n- b\n- c\n正文",
      docName: "doc.md",
      config: demoConfig({ rounds: 1 }),
      cwd,
    });
    assert.ok(result.runDir.startsWith(path.join(home, "reports") + path.sep), `runDir=${result.runDir}`);
    assert.ok(fs.existsSync(result.finalPath));
    assert.ok(!fs.existsSync(path.join(cwd, "reports")), "cwd must stay clean");
    assert.ok(!fs.existsSync(path.join(cwd, ".pingshentuan-cache")), "no cache dir in cwd");
  } finally {
    if (prev === undefined) delete process.env.PINGSHENTUAN_HOME;
    else process.env.PINGSHENTUAN_HOME = prev;
  }
});
