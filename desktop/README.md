# 评审团桌面端（Electron 外壳）

一个**独立桌面应用**：双击打开即得到重新设计的「评审团」窗口，不需要终端、不需要自己起服务。

## 界面（重新设计版，`/app`）

- **无边框窗口 + 自绘标题栏**：右上角最小化 / 最大化 / 关闭（快捷键 F12 开发者工具、Ctrl+R 重新加载）；视觉为深墨蓝渐变侧边栏 + 极光渐变画布（细噪点纹理）+ 玻璃质感卡片，深浅色自适应；刷新或深链可用 `#history` / `#settings` 直达页面
- **逐 AI 评审与思考过程**：评审以异步任务运行，主区域实时展示阶段步骤条（① 独立评审 → ② 交叉质疑 → ③ 主席汇总）与每位 AI 的卡片（等待中 / 思考中… / ✓ 完成·耗时 / ✗ 失败）；每个 AI 完成即展示**思考过程**（模型返回的 `reasoning_content`，演示模式带演示思考）与**评审意见 / 交叉质疑 / 汇总意见**；完成后结果卡片内嵌「评审与思考过程（逐 AI）」，失败任务展示错误与已执行过程
- **侧边栏**：品牌标识、「工作台」分组与三页导航（新建评审 / 历史报告 / 模型与接入）、**「任务」任务栏**（实时列出正在运行 / 排队 / 已完成 / 失败的任务：运行中有旋转指示与当前阶段，已完成绿点 + 时间；点击任意任务切换查看主区域，底部「清空已完成」）、底部「本地运行 · 数据在本机」与玻璃状态卡
- **新建评审**：文档路径（原生「浏览…」选择文档 / 图片 / `.zip`，原生「文件夹…」选择整个文件夹，也可把文件、文件夹或压缩包直接拖进卡片；文件夹与压缩包会自动收集文档 / 代码 / `.docx` / 图片并合并为「文档集合」）/ 粘贴文本切换、图片附件（最多 6 张）、**评审团多选与主席下拉**（列出所有已配置的模型 / Agent，缺 Key 的以虚线标注；主席可选任意已配置模型）、模板 / 轮次 / 语言胶囊、8 个关注维度、**自定义提示词输入框**（可选，附在评审与主席汇总提示词末尾）、渐变主按钮、`Ctrl/⌘+Enter` 快捷开始，并自动记住上次设置；评审中有不确定进度动画与计时，完成后展示结论徽标、**评审团逐位状态与耗时**、四项统计卡、打开报告与 Word / Markdown / HTML 下载按钮、**「用修改稿复审」**、原文折叠预览
- **历史报告**：搜索、状态徽标（通过 / 需修改 / 不建议 + 复审 / demo 标记）、主席与评审人数、查看报告、**「过程」逐 AI 回看**（读取报告目录，展示每位 AI 的评审正文与思考过程）、**一键「复审」**、下载 Word / MD
- **模型与接入**：运行状态、**「快速接入向导」**（勾选服务商 → 填 API Key / 模型名 → 保存即自动写入 `council.config.json` 与 `.env`、生成 `pingshentuan-integrations/` 的 MCP / GitHub Action 模板，并即时刷新模型状态；演示模式下会提示先退出演示模式）、**「Agent 直接接入」**（检测本机 Qoder CN / WorkBuddy / CodeBuddy / Codex / OpenCode / Claude Code 等客户端并一键写入 MCP 配置、备份原文件、支持移除；展示 HTTP MCP 地址 `http://127.0.0.1:8787/mcp` 供豆包 / 千问办公等自定义连接器填写，可复制提示词粘贴给任意 Agent）、当前模型与 Key 状态、三步接入指引，以及「打开配置目录 / 打开报告目录 / API 接入指南」按钮
- **原生菜单**：打开配置目录、打开报告目录、演示模式开关（复选框，重启生效）、重启应用、API 接入指南

## 它是什么（以及不是什么）

- 外壳是 Electron；评审引擎、报告生成、HTML/Word 导出全部复用仓库原有的 `src/`（零第三方依赖的业务代码），主进程直接 `import` 并启动本机服务，窗口加载桌面专属界面 `GET /app`
- **没有后端服务器、没有账号、没有费用**：模型调用由用户自己填的 API Key 直连厂商；作者只需发布一次安装包，之后与你无关
- 数据都在本机的统一数据目录：`D:\Pingshentuan\`（`council.config.json`、`.env`、`reports/`、`cache/`、`tmp/`；无 D 盘 / 非 Windows 时为 `~/Pingshentuan`，可用 `PINGSHENTUAN_HOME` 覆盖）。与 CLI / Web 控制台共用同一目录，不会在别处散落文件

## 开发运行（在仓库里）

```bash
cd desktop
npm install            # 仅安装 Electron 与打包器（devDependencies，不影响根项目的"零依赖"）
npm start              # 真实模型模式（在 workspace 的 .env 里填 Key）
npm run start:demo     # 演示模式：不调用真实 API，离线可用
```

首次启动会自动把 `council.config.json`、`.env`、`.env.example` 模板复制到数据目录 `D:\Pingshentuan\`；从菜单「评审团 → 打开配置目录」编辑 `.env`，保存后点「评审团 → 重启应用」生效（也可用菜单里的「演示模式」离线体验）。想单独看界面：仓库根目录运行 `pingshentuan ui --demo`，浏览器打开 `http://127.0.0.1:8787/app`。

## 打包独立可执行文件

```bash
cd desktop
npm run build          # 默认 win32 / x64 → desktop/dist/Pingshentuan-win32-x64/Pingshentuan.exe
# 其他平台（需在对应系统上执行 / 或配 CI）：
node build.js darwin arm64
node build.js linux x64
```

`build.js` 会把 `main.js`、`preload.js` 与 `app/{src, bin, templates, docs, package.json}` 组装到 `<数据目录>/tmp/desktop-build/`（默认 `D:\Pingshentuan\tmp\desktop-build`），再调用 `@electron/packager` 输出便携版目录；临时组装目录不会散落在仓库里。打包版生成的 MCP 配置使用内置运行时（`ELECTRON_RUN_AS_NODE=1` + `app/bin/pingshentuan.js`）启动评审团，用户机器无需安装 Node。

## 发布与"对你没影响"

- 把 `desktop/dist/Pingshentuan-win32-x64/` 压缩成 zip，上传到 GitHub Releases 即可；用户解压双击 `Pingshentuan.exe` 使用
- GitHub Releases 免费、没有服务器成本；你不再更新旧版本也能一直用（本地直连模型 API，不依赖你的任何服务）
- 注意：**未签名的 Windows 可执行文件**首次运行会被 SmartScreen 提示"更多信息 → 仍要运行"；macOS 需用户手动允许（公证需 Apple 开发者账号，非必需）
- 体积：Electron 便携版约 200+ MB（Electron 固有体积）；更轻量的替代是浏览器控制台（`pingshentuan ui`）或 Obsidian / VS Code 集成
