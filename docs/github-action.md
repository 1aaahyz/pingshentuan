# 在 GitHub Actions 中使用「评审团」

仓库内置了一个 Composite Action（根目录 [action.yml](../action.yml)）：签出仓库 → 运行评审 → 把 `final-review.md` 写入 Job Summary，并上传完整报告（含 `report.html`）为 artifact。

## 示例工作流

在你的仓库里新建 `.github/workflows/review-docs.yml`：

```yaml
name: review-docs

on:
  pull_request:
    paths:
      - "docs/**/*.md"
  workflow_dispatch:

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: 1aaahyz/pingshentuan@main
        with:
          doc: docs/design.md          # 要评审的文档
          # config: council.config.json  # 默认仓库根目录的配置
          template: prd                # general|prd|paper|pitch|resume|report
          focus: logic,metrics         # 可选：评审维度
          rounds: 2
          lang: zh
          out: reports
        env:
          DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
          DASHSCOPE_API_KEY: ${{ secrets.DASHSCOPE_API_KEY }}
          MOONSHOT_API_KEY: ${{ secrets.MOONSHOT_API_KEY }}
```

## 配置说明

1. 把 `council.config.json` 提交到你的仓库（不要写 `apiKey` 明文，只写 `apiKeyEnv`）。
2. 在仓库 **Settings → Secrets and variables → Actions** 中添加模型 API Key，名称与配置里的 `apiKeyEnv` 一致（如 `DEEPSEEK_API_KEY`）。
3. Action 会在 PR 的 Checks 中运行；结果可在 **Job Summary** 直接阅读，完整报告（`final-review.md`、`report.html`、各评审原文、`meta.json`）作为 artifact 供下载。

## 输入参数

| 输入 | 默认值 | 说明 |
| --- | --- | --- |
| `doc` | （必填） | 要评审的文档路径 |
| `config` | `council.config.json` | 配置文件路径 |
| `rounds` | `2` | 1 = 独立评审+主席汇总；2 = 再加匿名交叉质疑 |
| `out` | `reports` | 报告输出根目录 |
| `template` | `general` | 文档类型模板 |
| `focus` | 空 | 关注维度（逗号分隔） |
| `lang` | `zh` | `zh` 或 `en` |
| `demo` | `false` | 设为 `true` 时使用本地模拟模型，无需任何 Key（适合先验证工作流） |
| `artifact-name` | `pingshentuan-report` | 上传的 artifact 名称，留空则不上传 |

## 本地调试

先用 `demo: true` 验证工作流是否通畅，再配置真实的模型 Secrets：

```yaml
      - uses: 1aaahyz/pingshentuan@main
        with:
          doc: docs/design.md
          demo: true
```
