# Obsidian 插件：评审团 Pingshentuan

在 Obsidian 里直接对当前笔记运行多模型评审团评审 / 复审，结果写入一条新笔记，并可在浏览器打开完整的 HTML 报告。

> 仅桌面端（依赖本地 CLI 与 Node.js）。

## 前置条件

1. 在本机安装并配置好 `pingshentuan` CLI（见仓库根目录 README「快速开始」：`init` → 填 `.env` → `doctor`）。
2. 确认 `council.config.json` 与 `.env` 在**仓库根目录**（或稍后在插件设置里指定 `council.config.json` 路径；`.env` 需要在卡片根目录且 Key 环境变量可见，或直接设为系统环境变量）。
3. 找到 CLI 脚本路径：
   - 全局安装（`npm install -g pingshentuan`）后：`npm root -g` 输出的目录下 `pingshentuan/bin/pingshentuan.js`
   - 或直接使用你 clone 的仓库里的 `bin/pingshentuan.js`

## 安装

1. 把本文件夹（`integrations/obsidian/pingshentuan`）整体复制到你的 Obsidian 仓库：
   ```text
   <你的仓库>/.obsidian/plugins/pingshentuan/
     ├─ manifest.json
     ├─ main.js
     └─ styles.css
   ```
2. 打开 Obsidian → 设置 → 第三方插件 → 关闭「安全模式」（如尚未关闭）→ 已安装插件里启用 **评审团 Pingshentuan**。
3. 打开插件设置：
   - **CLI 脚本路径**：填入 `pingshentuan/bin/pingshentuan.js` 的绝对路径（推荐方式，跨平台最稳）
   - **配置文件路径**（可选）：如 `council.config.json`（相对仓库根目录）或绝对路径
   - **报告输出目录**：默认 `评审团报告`（相对仓库根目录）
   - **额外参数**（可选）：如 `--template prd --rounds 2`
4. 可选：在插件设置里打开「完成后用浏览器打开 report.html」。

## 使用

在命令面板（`Ctrl/Cmd + P`）中：

| 命令 | 说明 |
| --- | --- |
| `评审团：评审当前笔记` | 对当前打开的笔记运行 `pingshentuan review`（先自动保存） |
| `评审团：复审当前笔记（对比最近一次报告）` | 以输出目录中最近一次报告作为 `--follow-up`，逐条核销修改 |
| `评审团：打开最近一次报告（浏览器）` | 直接打开最近报告的 `report.html` |

完成后：
- 生成一条新笔记 `评审团结果/<笔记名>-评审团-<时间>.md`，内含合并评审意见与报告路径；
- 若开启设置，浏览器自动打开 `report.html`，同目录还有 `final-review.docx` / `final-review.md` / `final-review.png` 等产物。

## 故障排查

- **提示找不到 pingshentuan / ENOENT**：填写「CLI 脚本路径」而不是依赖 PATH 中的命令。
- **缺少 API Key**：`.env` 未在 CLI 的工作目录（仓库根目录）找到，或改为设置系统环境变量。
- **超时 / 失败**：先在终端用同一条命令跑通（如 `pingshentuan review 你的笔记.md`），错误信息与插件提示一致。
