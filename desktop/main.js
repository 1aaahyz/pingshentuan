const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

const DEMO = process.argv.includes("--demo") || process.env.PINGSHENTUAN_DESKTOP_DEMO === "1" || process.env.PINGSHENTUAN_DESKTOP_DEMO === "true";

let serverHandle = null;
let mainWindow = null;
let workspaceDir = "";

// 开发时使用仓库根目录；打包后使用 resources/app/app（由 build.js 组装）
function bundleRoot() {
  const bundled = path.join(__dirname, "app");
  return fs.existsSync(bundled) ? bundled : path.join(__dirname, "..");
}

function workspace() {
  if (!workspaceDir) workspaceDir = path.join(app.getPath("userData"), "workspace");
  return workspaceDir;
}

function ensureWorkspace() {
  const dir = workspace();
  fs.mkdirSync(dir, { recursive: true });
  for (const sub of ["reports", "cache", "tmp"]) {
    try {
      fs.mkdirSync(path.join(dir, sub), { recursive: true });
    } catch {
      // ignore
    }
  }
  const templates = path.join(bundleRoot(), "templates");
  const copyIfMissing = (from, to) => {
    if (!fs.existsSync(to) && fs.existsSync(from)) {
      try {
        fs.copyFileSync(from, to);
      } catch {
        // best-effort bootstrap
      }
    }
  };
  copyIfMissing(path.join(templates, "council.config.json"), path.join(dir, "council.config.json"));
  copyIfMissing(path.join(templates, ".env.example"), path.join(dir, ".env.example"));
  copyIfMissing(path.join(templates, ".env.example"), path.join(dir, ".env"));
  return dir;
}

function relaunch(demo) {
  app.relaunch({ args: demo ? ["--demo"] : [] });
  app.exit(0);
}

function createMenu(dir) {
  const template = [
    {
      label: "评审团",
      submenu: [
        { label: "打开配置目录（council.config.json / .env）", click: () => shell.openPath(dir) },
        {
          label: "打开报告目录",
          click: () => {
            const reports = path.join(dir, "reports");
            try {
              fs.mkdirSync(reports, { recursive: true });
            } catch {
              // ignore
            }
            shell.openPath(reports);
          },
        },
        { type: "separator" },
        { label: "演示模式（不调用真实 API）", type: "checkbox", checked: DEMO, click: (item) => relaunch(item.checked) },
        { label: "重启应用", click: () => relaunch(DEMO) },
        { type: "separator" },
        { label: "退出", role: "quit" },
      ],
    },
    {
      label: "编辑",
      submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }],
    },
    {
      label: "视图",
      submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "togglefullscreen" }],
    },
    {
      label: "帮助",
      submenu: [
        { label: "API 接入指南", click: () => shell.openPath(path.join(bundleRoot(), "docs", "api-access.html")) },
        {
          label: "配置说明",
          click: () =>
            dialog.showMessageBox({
              type: "info",
              title: "评审团桌面端",
              message: "配置与数据目录",
              detail: `工作目录：${dir}\n\n1. 在目录里编辑 .env，填入至少一个模型的 API Key（或直接使用「演示模式」菜单体验）。\n2. 修改 .env / council.config.json 后，请点击菜单「评审团 → 重启应用」生效。\n3. 评审报告与导出文件保存在该目录下的 reports/ 中。`,
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(url) {
  const isMac = process.platform === "darwin";
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 940,
    minHeight: 660,
    title: "评审团 · 桌面端",
    backgroundColor: "#f5f5f7",
    frame: isMac,
    titleBarStyle: isMac ? "hiddenInset" : "default",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });
  mainWindow.loadURL(`${url}/app`);
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith(url)) {
      return { action: "allow", overrideBrowserWindowOptions: { width: 1180, height: 860, autoHideMenuBar: true } };
    }
    if (/^https?:/i.test(target) || target.startsWith("mailto:")) {
      shell.openExternal(target);
    }
    return { action: "deny" };
  });
  // 无边框窗口下的开发快捷键：F12 开发者工具 / Ctrl+R 重新加载
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F12" || (input.control && input.shift && input.key.toLowerCase() === "i")) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    } else if (input.control && input.key.toLowerCase() === "r") {
      mainWindow.webContents.reload();
      event.preventDefault();
    }
  });
  mainWindow.on("maximize", () => mainWindow && mainWindow.webContents.send("ps:maximized", true));
  mainWindow.on("unmaximize", () => mainWindow && mainWindow.webContents.send("ps:maximized", false));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

async function boot() {
  app.setName("评审团 Pingshentuan");
  // 统一数据目录：默认 D:\Pingshentuan（reports / cache / tmp，配置与 .env 也在这里）；可用 PINGSHENTUAN_HOME 覆盖
  const pathsModuleUrl = pathToFileURL(path.join(bundleRoot(), "src", "paths.js")).href;
  const pathsModule = await import(pathsModuleUrl);
  const homePaths = pathsModule.ensureDataHome();
  workspaceDir = homePaths.home;
  const dir = ensureWorkspace();
  const serverModuleUrl = pathToFileURL(path.join(bundleRoot(), "src", "server.js")).href;
  const { startApiServer } = await import(serverModuleUrl);
  serverHandle = await startApiServer({
    port: 8787,
    host: "127.0.0.1",
    cwd: dir,
    configPath: "council.config.json",
    envPath: ".env",
    demo: DEMO,
  });
  console.log(`[pingshentuan-desktop] ${serverHandle.url}${DEMO ? " (demo)" : ""}`);

  ipcMain.handle("ps:pick-document", async () => {
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      title: "选择要评审的文档 / 压缩包",
      properties: ["openFile"],
      filters: [
        { name: "文档 / 图片 / 压缩包", extensions: ["md", "markdown", "txt", "docx", "png", "jpg", "jpeg", "webp", "gif", "zip"] },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });
  ipcMain.handle("ps:pick-folder", async () => {
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      title: "选择要评审的文件夹",
      properties: ["openDirectory"],
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });
  ipcMain.handle("ps:open-workspace", async () => {
    await shell.openPath(dir);
    return dir;
  });
  ipcMain.handle("ps:open-reports", async () => {
    const reports = path.join(dir, "reports");
    try {
      fs.mkdirSync(reports, { recursive: true });
    } catch {
      // ignore
    }
    return shell.openPath(reports);
  });
  ipcMain.handle("ps:open-guide", async () => {
    return shell.openPath(path.join(bundleRoot(), "docs", "api-access.html"));
  });
  ipcMain.on("ps:window-control", (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    if (action === "minimize") win.minimize();
    else if (action === "maximize") {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (action === "close") win.close();
  });

  createMenu(dir);
  createWindow(serverHandle.url);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(async () => {
    try {
      await boot();
    } catch (err) {
      dialog.showErrorBox("评审团启动失败", String((err && err.stack) || err));
      app.quit();
    }
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverHandle) createWindow(serverHandle.url);
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("before-quit", () => {
    if (serverHandle && serverHandle.close) {
      try {
        serverHandle.close();
      } catch {
        // ignore
      }
      serverHandle = null;
    }
  });
}
