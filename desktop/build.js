/* 组装可打包的应用目录并调用 @electron/packager 生成独立桌面端（Windows 便携版） */
const fs = require("fs");
const os = require("os");
const path = require("path");

const desktopDir = __dirname;
const repoRoot = path.resolve(desktopDir, "..");
// 临时组装目录统一放进默认数据目录的 tmp/ 下，不在仓库或磁盘其他位置散落
const dataHome = process.env.PINGSHENTUAN_HOME
  ? path.resolve(process.env.PINGSHENTUAN_HOME)
  : process.platform === "win32" && fs.existsSync("D:\\")
    ? path.join("D:\\", "Pingshentuan")
    : path.join(os.homedir(), "Pingshentuan");
const buildDir = path.join(dataHome, "tmp", "desktop-build");
const distDir = path.join(desktopDir, "dist");

async function main() {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));

  // 1) 组装应用目录：<dataHome>/tmp/desktop-build/{main.js,preload.js,package.json, app/{src,templates,docs,package.json}}
  fs.mkdirSync(path.dirname(buildDir), { recursive: true });
  fs.rmSync(buildDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(buildDir, "app"), { recursive: true });
  for (const file of ["main.js", "preload.js"]) {
    fs.copyFileSync(path.join(desktopDir, file), path.join(buildDir, file));
  }
  fs.writeFileSync(
    path.join(buildDir, "package.json"),
    JSON.stringify(
      {
        name: "pingshentuan-desktop",
        productName: "Pingshentuan",
        version: rootPkg.version,
        private: true,
        description: "评审团独立桌面端 — 多模型文档评审",
        main: "main.js",
        author: "1aaahyz",
        license: "MIT",
      },
      null,
      2
    ) + "\n"
  );
  fs.cpSync(path.join(repoRoot, "src"), path.join(buildDir, "app", "src"), { recursive: true });
  // bin 一并打包：桌面端生成的 MCP 配置用内置运行时（ELECTRON_RUN_AS_NODE=1）启动 app/bin/pingshentuan.js
  fs.cpSync(path.join(repoRoot, "bin"), path.join(buildDir, "app", "bin"), { recursive: true });
  fs.cpSync(path.join(repoRoot, "templates"), path.join(buildDir, "app", "templates"), { recursive: true });
  fs.cpSync(path.join(repoRoot, "docs"), path.join(buildDir, "app", "docs"), { recursive: true });
  // src/utils.js 通过 ../package.json 读取版本号；app/package.json 提供版本号与 "type": "module"
  fs.copyFileSync(path.join(repoRoot, "package.json"), path.join(buildDir, "app", "package.json"));

  // 2) 调用 @electron/packager（v20 为 ESM 命名导出 packager）
  const mod = require("@electron/packager");
  const packager = typeof mod === "function" ? mod : typeof mod.packager === "function" ? mod.packager : typeof mod.default === "function" ? mod.default : null;
  if (!packager) throw new Error("无法加载 @electron/packager（请先在 desktop/ 下 npm install）");

  const electronPkg = JSON.parse(fs.readFileSync(path.join(desktopDir, "node_modules", "electron", "package.json"), "utf8"));
  const appPaths = await packager({
    dir: buildDir,
    out: distDir,
    name: "Pingshentuan",
    electronVersion: electronPkg.version,
    platform: process.argv[2] || "win32",
    arch: process.argv[3] || "x64",
    overwrite: true,
    appCopyright: "MIT · 1aaahyz",
    ignore: [/^\/dist($|\/)/, /^\/\.build($|\/)/],
  });
  console.log(`打包完成：${appPaths.join(", ")}`);
  console.log(`可执行文件：${path.join(appPaths[0], process.platform === "win32" ? "Pingshentuan.exe" : "Pingshentuan")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
