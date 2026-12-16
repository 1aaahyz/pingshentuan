/* 评审团 Pingshentuan — Obsidian 插件（桌面端） */
const { Plugin, Notice, PluginSettingTab, Setting, MarkdownView, normalizePath } = require("obsidian");
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

const DEFAULT_SETTINGS = {
  cliScript: "",
  nodePath: "node",
  cliCommand: "pingshentuan",
  configPath: "",
  outDir: "评审团报告",
  resultFolder: "评审团结果",
  extraArgs: "",
  openReport: true,
  openResultNote: true,
};

function splitArgs(input) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(input || "")))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

function timestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

function findLatestRun(outDir) {
  let entries;
  try {
    entries = fs.readdirSync(outDir, { withFileTypes: true });
  } catch {
    return null;
  }
  let best = null;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(outDir, entry.name);
    if (!fs.existsSync(path.join(dir, "final-review.md"))) continue;
    let mtime = 0;
    try {
      mtime = fs.statSync(path.join(dir, "final-review.md")).mtimeMs;
    } catch {
      continue;
    }
    if (!best || mtime > best.mtime) best = { dir, name: entry.name, mtime };
  }
  return best ? best.dir : null;
}

module.exports = class PingshentuanPlugin extends Plugin {
  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: "review-active-note",
      name: "评审当前笔记",
      callback: () => this.runReview(false),
    });
    this.addCommand({
      id: "followup-active-note",
      name: "复审当前笔记（对比最近一次报告）",
      callback: () => this.runReview(true),
    });
    this.addCommand({
      id: "open-latest-report",
      name: "打开最近一次报告（浏览器）",
      callback: () => this.openLatestReport(),
    });

    this.addSettingTab(new PingshentuanSettingTab(this.app, this));
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getVaultBase() {
    const adapter = this.app.vault.adapter;
    if (adapter && typeof adapter.getBasePath === "function") return adapter.getBasePath();
    return null;
  }

  resolveOutDir(base) {
    const configured = (this.settings.outDir || DEFAULT_SETTINGS.outDir).trim();
    return path.isAbsolute(configured) ? configured : path.join(base, configured);
  }

  invokeCli(args, cwd) {
    const s = this.settings;
    const extra = splitArgs(s.extraArgs);
    const allArgs = [...args, ...extra];
    return new Promise((resolve, reject) => {
      const script = (s.cliScript || "").trim();
      let file;
      let argv;
      const options = { cwd, env: process.env, maxBuffer: 20 * 1024 * 1024, windowsHide: true };
      if (script) {
        // 推荐：cliScript 指向 pingshentuan/bin/pingshentuan.js，用 node 直接运行（跨平台最稳）
        file = (s.nodePath || "node").trim();
        argv = [script, ...allArgs];
      } else {
        file = (s.cliCommand || "pingshentuan").trim();
        argv = allArgs;
        if (process.platform === "win32") options.shell = true;
      }
      execFile(file, argv, options, (err, stdout, stderr) => {
        if (err) {
          const detail = (stderr && String(stderr).trim()) || err.message || String(err);
          reject(new Error(detail));
          return;
        }
        resolve({ stdout: String(stdout || ""), stderr: String(stderr || "") });
      });
    });
  }

  async runReview(followUp) {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file) {
      new Notice("评审团：请先打开一个 Markdown 笔记");
      return;
    }
    const base = this.getVaultBase();
    if (!base) {
      new Notice("评审团：当前仓库不是本地磁盘仓库，无法定位文件路径");
      return;
    }
    await this.app.workspace.saveAll?.(false);
    const noteAbs = path.join(base, view.file.path);
    const outDir = this.resolveOutDir(base);
    const args = ["review", noteAbs, "--out", outDir];
    const configPath = (this.settings.configPath || "").trim();
    if (configPath) args.push("--config", path.isAbsolute(configPath) ? configPath : path.join(base, configPath));
    if (followUp) {
      const latest = findLatestRun(outDir);
      if (!latest) {
        new Notice("评审团：还没有可复审的历史报告，请先执行一次评审");
        return;
      }
      args.push("--follow-up", latest);
    }
    const label = followUp ? "复审" : "评审";
    const notice = new Notice(`评审团：正在${label}《${view.file.basename}》…（可能需要 10 秒–3 分钟）`, 0);
    try {
      await this.invokeCli(args, base);
      const runDir = findLatestRun(outDir);
      if (!runDir) throw new Error("命令已结束，但未找到生成的报告目录");
      await this.createResultNote(view.file, runDir, followUp);
      if (this.settings.openReport) {
        try {
          const { shell } = require("electron");
          shell.openPath(path.join(runDir, "report.html"));
        } catch {
          // ignore if electron shell is unavailable
        }
      }
      new Notice(`评审团：${label}完成 ✓`);
    } catch (err) {
      new Notice(`评审团失败：${String(err.message || err).split("\n").slice(0, 3).join(" ").slice(0, 300)}`, 12000);
    } finally {
      notice.hide();
    }
  }

  async createResultNote(sourceFile, runDir, followUp) {
    const finalPath = path.join(runDir, "final-review.md");
    const review = fs.readFileSync(finalPath, "utf8").replace(/^<!--[\s\S]*?-->\s*/, "").trim();
    let title = sourceFile.basename;
    let verdict = "";
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(runDir, "meta.json"), "utf8"));
      title = meta?.document?.title || title;
      verdict = meta?.stats?.chairman?.verdict || "";
    } catch {
      // meta.json is optional
    }
    const noteName = `${sourceFile.basename}-评审团${followUp ? "复审" : ""}-${timestamp()}.md`;
    const folder = normalizePath(this.settings.resultFolder || "评审团结果");
    if (!this.app.vault.getAbstractFileByPath(folder)) {
      try {
        await this.app.vault.createFolder(folder);
      } catch {
        // folder may already exist
      }
    }
    const content = [
      "---",
      `source: "[[${sourceFile.basename}]]"`,
      `generated: ${new Date().toISOString()}`,
      `verdict: ${verdict || "unknown"}`,
      `report: "${path.join(runDir, "report.html").replace(/\\/g, "/")}"`,
      "---",
      "",
      `> [!info] 评审团${followUp ? "复审" : "评审"} · 源笔记 [[${sourceFile.basename}]] · 结论 ${verdict || "—"}`,
      `> 可视化报告与 Word 文档在：\`${runDir}\``,
      "",
      review,
      "",
    ].join("\n");
    const existing = this.app.vault.getAbstractFileByPath(folder);
    const target = existing ? normalizePath(`${folder}/${noteName}`) : noteName;
    const file = await this.app.vault.create(target, content);
    if (this.settings.openResultNote) {
      await this.app.workspace.getLeaf(true).openFile(file);
    }
  }

  openLatestReport() {
    const base = this.getVaultBase();
    if (!base) {
      new Notice("评审团：当前仓库不是本地磁盘仓库");
      return;
    }
    const runDir = findLatestRun(this.resolveOutDir(base));
    if (!runDir) {
      new Notice("评审团：还没有历史报告");
      return;
    }
    try {
      const { shell } = require("electron");
      shell.openPath(path.join(runDir, "report.html"));
    } catch {
      new Notice(`评审团：报告位于 ${runDir}`);
    }
  }
};

class PingshentuanSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "评审团 Pingshentuan 设置" });
    containerEl.createEl("p", {
      text: "先在终端安装并配置好 pingshentuan（init + .env + doctor）。插件会调用本地 CLI 评审当前笔记。",
    });

    new Setting(containerEl)
      .setName("CLI 脚本路径（推荐）")
      .setDesc("pingshentuan 的 bin/pingshentuan.js 绝对路径，例如：C:\\Users\\你\\AppData\\Roaming\\npm\\node_modules\\pingshentuan\\bin\\pingshentuan.js（用 npm root -g 查找）")
      .addText((t) => t.setPlaceholder("…/pingshentuan/bin/pingshentuan.js").setValue(this.plugin.settings.cliScript).onChange(async (v) => {
        this.plugin.settings.cliScript = v.trim();
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("Node 路径")
      .setDesc("运行 CLI 脚本使用的 node 可执行文件（默认 node，需在 PATH 中）")
      .addText((t) => t.setValue(this.plugin.settings.nodePath).onChange(async (v) => {
        this.plugin.settings.nodePath = v.trim() || "node";
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("CLI 命令（兜底）")
      .setDesc("当上面的脚本路径留空时，直接执行该命令（如 pingshentuan 或 pingshentuan.cmd）")
      .addText((t) => t.setValue(this.plugin.settings.cliCommand).onChange(async (v) => {
        this.plugin.settings.cliCommand = v.trim() || "pingshentuan";
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("配置文件路径（可选）")
      .setDesc("council.config.json 的路径（相对仓库根目录或绝对路径）；留空则使用仓库根目录的默认配置")
      .addText((t) => t.setValue(this.plugin.settings.configPath).onChange(async (v) => {
        this.plugin.settings.configPath = v.trim();
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("报告输出目录")
      .setDesc("相对仓库根目录或绝对路径")
      .addText((t) => t.setValue(this.plugin.settings.outDir).onChange(async (v) => {
        this.plugin.settings.outDir = v.trim() || DEFAULT_SETTINGS.outDir;
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("结果笔记目录")
      .setDesc("评审完成后在仓库中创建的笔记所在文件夹")
      .addText((t) => t.setValue(this.plugin.settings.resultFolder).onChange(async (v) => {
        this.plugin.settings.resultFolder = v.trim() || DEFAULT_SETTINGS.resultFolder;
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("额外参数（可选）")
      .setDesc("追加到 review 命令后，例如：--template prd --rounds 2 --lang zh")
      .addText((t) => t.setPlaceholder("--template prd").setValue(this.plugin.settings.extraArgs).onChange(async (v) => {
        this.plugin.settings.extraArgs = v;
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("完成后用浏览器打开 report.html")
      .addToggle((t) => t.setValue(this.plugin.settings.openReport).onChange(async (v) => {
        this.plugin.settings.openReport = v;
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName("完成后打开评审结果笔记")
      .addToggle((t) => t.setValue(this.plugin.settings.openResultNote).onChange(async (v) => {
        this.plugin.settings.openResultNote = v;
        await this.plugin.saveSettings();
      }));
  }
}
