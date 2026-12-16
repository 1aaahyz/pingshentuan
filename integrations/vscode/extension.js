const vscode = require("vscode");
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

function cfg() {
  return vscode.workspace.getConfiguration("pingshentuan");
}

function splitArgs(input) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(input || "")))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

function workspaceBase() {
  const folders = vscode.workspace.workspaceFolders;
  return folders && folders.length ? folders[0].uri.fsPath : process.cwd();
}

function resolveOutDir() {
  const out = (cfg().get("outDir") || "评审团报告").trim();
  return path.isAbsolute(out) ? out : path.join(workspaceBase(), out);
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
    const finalPath = path.join(dir, "final-review.md");
    if (!fs.existsSync(finalPath)) continue;
    let mtime = 0;
    try {
      mtime = fs.statSync(finalPath).mtimeMs;
    } catch {
      continue;
    }
    if (!best || mtime > best.mtime) best = { dir, mtime };
  }
  return best ? best.dir : null;
}

function runCli(args, cwd) {
  const script = (cfg().get("cliScript") || "").trim();
  const extra = splitArgs(cfg().get("extraArgs") || "");
  const allArgs = [...args, ...extra];
  const file = script ? (cfg().get("nodePath") || "node").trim() : (cfg().get("cliCommand") || "pingshentuan").trim();
  const argv = script ? [script, ...allArgs] : allArgs;
  const options = { cwd, env: process.env, maxBuffer: 20 * 1024 * 1024, windowsHide: true };
  if (!script && process.platform === "win32") options.shell = true;
  return new Promise((resolve, reject) => {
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

async function reviewActiveFile(followUp) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("评审团：请先打开一个 Markdown 文件");
    return;
  }
  const doc = editor.document;
  if (doc.isUntitled) {
    vscode.window.showWarningMessage("评审团：请先保存文件再评审");
    return;
  }
  if (doc.isDirty) await doc.save();
  const base = workspaceBase();
  const outDir = resolveOutDir();
  const args = ["review", doc.uri.fsPath, "--out", outDir];
  const configPath = (cfg().get("configPath") || "").trim();
  if (configPath) args.push("--config", path.isAbsolute(configPath) ? configPath : path.join(base, configPath));
  if (followUp) {
    const latest = findLatestRun(outDir);
    if (!latest) {
      vscode.window.showWarningMessage("评审团：还没有可复审的历史报告，请先执行一次评审");
      return;
    }
    args.push("--follow-up", latest);
  }
  const label = followUp ? "复审" : "评审";
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `评审团：正在${label} ${path.basename(doc.uri.fsPath)}…（可能需要 10 秒–3 分钟）`, cancellable: false },
      () => runCli(args, base)
    );
  } catch (err) {
    vscode.window.showErrorMessage(`评审团失败：${String(err.message || err).split("\n").slice(0, 3).join(" ").slice(0, 400)}`);
    return;
  }
  const runDir = findLatestRun(outDir);
  if (!runDir) {
    vscode.window.showWarningMessage("评审团：命令已结束，但未找到生成的报告目录");
    return;
  }
  const htmlPath = path.join(runDir, "report.html");
  const docxPath = path.join(runDir, "final-review.docx");
  const buttons = ["打开可视化报告", "打开 Word"];
  const picked = await vscode.window.showInformationMessage(`评审团：${label}完成 ✓ → ${runDir}`, ...buttons);
  if (picked === buttons[0] && fs.existsSync(htmlPath)) await vscode.env.openExternal(vscode.Uri.file(htmlPath));
  if (picked === buttons[1] && fs.existsSync(docxPath)) await vscode.env.openExternal(vscode.Uri.file(docxPath));
}

async function openLatestReport() {
  const runDir = findLatestRun(resolveOutDir());
  if (!runDir) {
    vscode.window.showWarningMessage("评审团：还没有历史报告");
    return;
  }
  const htmlPath = path.join(runDir, "report.html");
  if (fs.existsSync(htmlPath)) await vscode.env.openExternal(vscode.Uri.file(htmlPath));
  else vscode.window.showInformationMessage(`评审团：报告位于 ${runDir}`);
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("pingshentuan.review", () => reviewActiveFile(false)),
    vscode.commands.registerCommand("pingshentuan.followUp", () => reviewActiveFile(true)),
    vscode.commands.registerCommand("pingshentuan.openLatestReport", () => openLatestReport())
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
