# VS Code 扩展：评审团 Pingshentuan（最小版）

在 VS Code 里对当前 Markdown 文件运行 `pingshentuan review` / 复审，完成后一键打开 HTML 报告或 Word 文档。

## 前置条件

同 Obsidian 插件：本机已安装并配置好 `pingshentuan` CLI，且 `council.config.json` 与 `.env` 位于工作区根目录（或通过设置指定配置文件路径；`.env` 也可用系统环境变量代替）。

## 安装（开发模式，无需发布）

1. 把本目录复制到本机任意位置（如 `C:\tools\pingshentuan-vscode`）。
2. 在 VS Code 中：`Ctrl/Cmd + Shift + P` → **Developer: Install Extension from Location…**（旧版为 `Extensions: Install from VSIX…` 旁的“从文件夹安装”），选择该目录。
3. 打开 Settings，搜索 `pingshentuan`，把 **Cli Script** 设为 `pingshentuan/bin/pingshentuan.js` 的绝对路径（`npm root -g` 可找到全局安装位置；或使用你 clone 的仓库路径）。

## 使用

- 打开任意 `.md` 文件 → 编辑器右键 → **评审团：评审当前文件**，或在命令面板选择：
  - `评审团：评审当前文件`
  - `评审团：复审当前文件（对比最近一次报告）`
  - `评审团：打开最近一次报告`
- 完成后右下角提示报告目录，并可点击「打开可视化报告」/「打开 Word」。

## 设置项

| 设置 | 默认值 | 说明 |
| --- | --- | --- |
| `pingshentuan.cliScript` | 空 | `pingshentuan.js` 绝对路径（推荐） |
| `pingshentuan.nodePath` | `node` | 运行脚本所用 node |
| `pingshentuan.cliCommand` | `pingshentuan` | cliScript 留空时直接执行的命令 |
| `pingshentuan.configPath` | 空 | `council.config.json` 路径 |
| `pingshentuan.outDir` | `评审团报告` | 报告输出目录 |
| `pingshentuan.extraArgs` | 空 | 追加参数，如 `--template prd --rounds 2` |

> 本扩展未在本机 VS Code 中做过自动化测试（环境依赖桌面编辑器）；如遇问题请先在终端用相同参数运行 CLI 排查。
