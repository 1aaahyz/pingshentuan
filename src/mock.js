function jsonBlock(obj) {
  return ["```json", JSON.stringify(obj), "```"].join("\n");
}

const LABELS = {
  zh: {
    assessment: "总体评价",
    keyIssues: "关键问题",
    location: "位置",
    problem: "问题",
    suggestion: "建议",
    highlights: "亮点",
    gaps: "遗漏与风险",
    verdict: "一句话结论",
    structured: "结构化结果（必须输出）",
    demoNote: "> 说明：以下内容由 `pingshentuan --demo` 的本地模拟模型生成，未调用任何真实大模型，仅用于展示报告结构与格式。",
  },
  en: {
    assessment: "Overall assessment",
    keyIssues: "Key issues",
    location: "Location",
    problem: "Problem",
    suggestion: "Suggestion",
    highlights: "Highlights",
    gaps: "Gaps and risks",
    verdict: "One-line verdict",
    structured: "Structured result (required)",
    demoNote: "> Note: the content below was generated locally by `pingshentuan --demo` mock models. No real LLM was called; this only demonstrates the report structure.",
  },
};

const REVIEW_FLAVORS = {
  zh: [
    (c) => ({
      overall: `《${c.title}》方向是清楚的，但目标不可度量、范围与排期明显不匹配，按当前版本直接开工大概率返工。`,
      findings: [
        {
          severity: "P0",
          title: "目标没有可验证的指标",
          location: "目标 / 背景相关章节",
          problem: "只有“做得好、受欢迎”一类定性描述，没有基线值、目标值和统计口径。",
          suggestion: "补充 1–2 个可量化指标（例如首月有效交易笔数、周活跃用户数），并写明数据来源与统计周期。",
        },
        {
          severity: "P1",
          title: "范围偏大，缺少优先级",
          location: `功能 / 内容清单（文中列出约 ${c.bulletCount} 个条目）`,
          problem: "所有条目并列，没有区分“必须有”和“以后再做”，无法支撑排期。",
          suggestion: "按 MVP 思路裁剪，只保留验证核心假设所需的 3–4 项，其余移入后续版本。",
        },
        {
          severity: "P2",
          title: "缺少验收标准",
          location: "目标 / 进度章节",
          problem: "没有定义“做到什么程度算完成”。",
          suggestion: "为每个 P0 项补充可检查的验收条件。",
        },
      ],
      highlights: ["选题来自真实场景，问题意识明确。"],
      risks: ["未说明主要风险、依赖条件和兜底方案。", "若涉及用户数据或资金，缺少合规与隐私说明。"],
      conclusion: "先明确指标和边界，再谈排期与上线。",
    }),
    (c) => ({
      overall: `《${c.title}》的场景有现实基础，但目标用户定义过宽、使用场景没有收窄，后续很难判断需求优先级。`,
      findings: [
        {
          severity: "P0",
          title: "目标用户过于笼统",
          location: "目标用户相关章节",
          problem: "把所有人当作目标用户，等于没有目标用户；不同人群的诉求差异很大。",
          suggestion: "选 1 个最典型的细分人群，写清其特征、规模与现有替代方案。",
        },
        {
          severity: "P1",
          title: "缺少对核心使用流程的描述",
          location: `功能清单（约 ${c.bulletCount} 个条目）`,
          problem: "只罗列功能，没有说明用户在什么场景下、按什么步骤完成任务。",
          suggestion: "补一条端到端主流程（触发—操作—结果），并标注每步的关键信息。",
        },
        {
          severity: "P2",
          title: "未说明竞品或替代方案",
          location: "背景章节",
          problem: "没有回答“用户现在怎么解决这个问题、为什么现有方案不够好”。",
          suggestion: "列出 2–3 个替代方案并做简要对比。",
        },
      ],
      highlights: ["出发点贴近日常，容易获得早期种子用户。"],
      risks: ["未考虑冷启动阶段的供需平衡问题。"],
      conclusion: "先收窄人群与场景，功能清单自然就能砍一半。",
    }),
    (c) => ({
      overall: `《${c.title}》想法完整，但排期过于乐观、风险只列不评，按当前计划推进风险较高。`,
      findings: [
        {
          severity: "P0",
          title: "排期与工作量明显不匹配",
          location: "进度 / 计划相关章节",
          problem: `清单里有约 ${c.bulletCount} 项内容，却给出极短的周期，没有考虑设计、联调、测试与返工。`,
          suggestion: "按“设计—开发—内测—修复”拆分里程碑，每阶段至少留出 20% 缓冲。",
        },
        {
          severity: "P1",
          title: "风险描述停留在表面",
          location: "风险相关章节",
          problem: "只写了“还没想清楚”，没有给出应对方案和触发条件。",
          suggestion: "用“风险—概率—影响—应对”表格重写，至少覆盖进度、成本、合规三类。",
        },
        {
          severity: "P2",
          title: "缺少资源与分工说明",
          location: "全篇",
          problem: "没有说明由谁来做、需要哪些工具或预算。",
          suggestion: "补一张人员 / 资源清单，标注外部依赖。",
        },
      ],
      highlights: ["节奏意识强，愿意先做小范围验证。"],
      risks: ["合规与数据安全未提及；若涉及在线支付需单独评估。"],
      conclusion: "把排期放宽一倍，把风险写成可执行的应对表。",
    }),
  ],
  en: [
    (c) => ({
      overall: `《${c.title}》 has a clear direction, but its goals are not measurable and the scope does not fit the schedule; starting now would likely mean rework.`,
      findings: [
        {
          severity: "P0",
          title: "Goals have no verifiable metrics",
          location: "Goals / background section",
          problem: "Only qualitative wording (“popular”, “great”); no baseline, target value or measurement method.",
          suggestion: "Add 1–2 measurable metrics (e.g. monthly transactions, weekly active users) with data source and cadence.",
        },
        {
          severity: "P1",
          title: "Scope is too broad and lacks priorities",
          location: `Feature / content list (about ${c.bulletCount} items)`,
          problem: "Every item is listed as equal; there is no must-have vs. later split to support planning.",
          suggestion: "Trim to the 3–4 items needed to validate the core hypothesis; move the rest to later versions.",
        },
        {
          severity: "P2",
          title: "No acceptance criteria",
          location: "Goals / timeline section",
          problem: "There is no definition of “done”.",
          suggestion: "Add checkable acceptance criteria for each P0 item.",
        },
      ],
      highlights: ["The topic comes from a real scenario and the problem is clearly felt."],
      risks: ["Main risks, dependencies and fallbacks are not described.", "Compliance and privacy notes are missing if user data or money is involved."],
      conclusion: "Define metrics and boundaries before planning the launch.",
    }),
    (c) => ({
      overall: `《${c.title}》 addresses a real scenario, but the target audience is too broad and the usage scenario is not narrowed down, making prioritization impossible.`,
      findings: [
        {
          severity: "P0",
          title: "Target audience is too vague",
          location: "Target users section",
          problem: "“Everyone” as the target audience means no target audience; different groups have very different needs.",
          suggestion: "Pick one typical segment and describe its traits, size and current alternatives.",
        },
        {
          severity: "P1",
          title: "Core user flow is missing",
          location: `Feature list (about ${c.bulletCount} items)`,
          problem: "Features are listed without explaining in what scenario and in what steps a user completes the task.",
          suggestion: "Add one end-to-end flow (trigger → action → result) and mark key information at each step.",
        },
        {
          severity: "P2",
          title: "Competitors and alternatives not discussed",
          location: "Background section",
          problem: "It does not answer how users solve this today or why existing options fall short.",
          suggestion: "List 2–3 alternatives and compare them briefly.",
        },
      ],
      highlights: ["Close to everyday needs; early adopters should be easy to find."],
      risks: ["Cold-start supply/demand balance is not considered."],
      conclusion: "Narrow the audience and scenario; the feature list will halve itself.",
    }),
    (c) => ({
      overall: `《${c.title}》 is complete as an idea, but the schedule is overly optimistic and risks are listed without judgement. The current plan carries high delivery risk.`,
      findings: [
        {
          severity: "P0",
          title: "Schedule clearly does not match the workload",
          location: "Timeline / plan section",
          problem: `About ${c.bulletCount} items are scheduled in an extremely short cycle, ignoring design, integration, testing and rework.`,
          suggestion: "Split milestones into design → build → pilot → fix, with at least 20% buffer per phase.",
        },
        {
          severity: "P1",
          title: "Risk section stays on the surface",
          location: "Risks section",
          problem: "It only says “not figured out yet”, without mitigations or trigger conditions.",
          suggestion: "Rewrite as a risk / likelihood / impact / mitigation table covering schedule, cost and compliance.",
        },
        {
          severity: "P2",
          title: "No resources or ownership stated",
          location: "Whole document",
          problem: "It does not say who does the work or what tools and budget are needed.",
          suggestion: "Add a people / resource list and mark external dependencies.",
        },
      ],
      highlights: ["Strong sense of pace and willingness to validate small first."],
      risks: ["Compliance and data security are unaddressed; online payment needs separate assessment."],
      conclusion: "Double the schedule and turn risks into an actionable table.",
    }),
  ],
};

const CRITIQUE_FLAVORS = {
  zh: [
    () =>
      [
        "## 我同意的核心问题",
        "- 评审 A 提出的“目标不可度量”是当前最需要先解决的问题。",
        "- 评审 B 对使用场景的质疑成立，补充后能直接帮助裁剪范围。",
        "",
        "## 我不同意或存疑的判断",
        "- 对“排期整体不可行”的结论略有保留：如果先砍到最小范围，短周期验证是可行的，问题在范围而不是速度本身。",
        "",
        "## 其他评审遗漏的问题",
        "- 文档没有说明后续由谁维护、数据如何保存与删除。",
        "",
        "## 补充建议",
        "- 在修改稿开头加一张“当前版本一页纸”：目标、指标、范围、时间、负责人各一行。",
      ].join("\n"),
    () =>
      [
        "## 我同意的核心问题",
        "- 同意评审关于“范围过大、缺少优先级”的判断，这是其他问题的根因。",
        "- 同意“需要补充验收标准”，否则无法判断是否完成。",
        "",
        "## 我不同意或存疑的判断",
        "- “目标用户过宽”更像是表达问题：如果加一句“首期只面向某一类人群”，成本很低，可以和其他修改一起处理。",
        "- 对合规风险的强调可以更具体，指出究竟涉及哪类数据。",
        "",
        "## 其他评审遗漏的问题",
        "- 没有提到失败后的退出机制：如果首期验证不达预期，如何止损？",
        "",
        "## 补充建议",
        "- 用一张“问题—假设—验证指标”的小表，把目标、范围和指标串起来。",
      ].join("\n"),
    () =>
      [
        "## 我同意的核心问题",
        "- 同意“目标缺少量化指标”这一点，这是评审团里共识度最高的问题。",
        "- 同意“风险只列不评”，需要改成可执行的风险应对表。",
        "",
        "## 我不同意或存疑的判断",
        "- “所有条目都该砍到 3–4 项”未必：可以保留清单，但必须标明优先级和依赖关系。",
        "",
        "## 其他评审遗漏的问题",
        "- 没有讨论文档的读者与用途：这份文档是给执行者看，还是给评审看？不同读者需要的信息不同。",
        "",
        "## 补充建议",
        "- 先在开头增加“一句话摘要 + 当前最需要拍板的 3 个问题”，再展开正文。",
      ].join("\n"),
  ],
  en: [
    () =>
      [
        "## Core points I agree with",
        "- Reviewer A's point that goals are not measurable is the first issue to fix.",
        "- Reviewer B is right about the usage scenario; adding it will directly help trim scope.",
        "",
        "## Judgements I disagree with or doubt",
        "- I partly disagree that the schedule is impossible: with a minimal scope, a short validation cycle can work. The problem is scope, not speed.",
        "",
        "## Issues other reviewers missed",
        "- The document never says who maintains it, or how data is stored and deleted.",
        "",
        "## Additional suggestions",
        "- Add a one-page summary at the top: goal, metric, scope, timeline, owner — one line each.",
      ].join("\n"),
    () =>
      [
        "## Core points I agree with",
        "- Agree that the scope is too broad and unprioritized — that is the root cause behind the other issues.",
        "- Agree that acceptance criteria are needed; otherwise “done” is undefined.",
        "",
        "## Judgements I disagree with or doubt",
        "- “Audience too broad” is more a wording problem: one sentence narrowing the first release is cheap to add.",
        "- The compliance point could be more specific about which data is involved.",
        "",
        "## Issues other reviewers missed",
        "- No exit mechanism: what happens if the first validation fails?",
        "",
        "## Additional suggestions",
        "- Use a small problem–hypothesis–metric table to connect goal, scope and metrics.",
      ].join("\n"),
    () =>
      [
        "## Core points I agree with",
        "- Agree that goals lack quantifiable metrics — the highest-consensus issue in the council.",
        "- Agree that risks need to become an actionable mitigation table.",
        "",
        "## Judgements I disagree with or doubt",
        "- Cutting everything to 3–4 items is not strictly necessary: keep the list, but mark priorities and dependencies.",
        "",
        "## Issues other reviewers missed",
        "- Audience and purpose are not discussed: is this document for builders or for reviewers?",
        "",
        "## Additional suggestions",
        "- Open with a one-sentence summary plus the top 3 decisions needed, then the body.",
      ].join("\n"),
  ],
};

const CHAIRMAN_TEXT = {
  zh: {
    colon: "：",
    title: "# 合并评审意见（演示输出）",
    verdictHeading: "## 总体结论",
    verdict: (title, count) =>
      `《${title}》选题方向获得评审团一致认可，但当前版本**不建议直接进入执行**：目标不可度量、范围缺少优先级、排期过于乐观三个问题被全部 ${count} 位评审提及。建议先按下方清单完成一轮修改，再启动实际工作。`,
    consensusHeading: "## 共识问题（按优先级）",
    fieldLocation: "位置",
    fieldProblem: "问题",
    fieldSuggestion: "修改建议",
    fieldRaisedBy: "提出方",
    disputesHeading: "## 分歧与仲裁",
    disputesTable: ["| 议题 | 各方观点 | 主席裁定 |", "| --- | --- | --- |", "| 清单是否应全部砍到 3–4 项 | 一方认为只保留核心项；另一方认为可保留清单但需标注优先级 | 采纳后者：保留清单，按 P0/P1/P2 标注并写明依赖关系 |"],
    notableHeading: "## 各方独到建议",
    notable: ["- 补充端到端主流程与目标用户画像，便于裁剪范围。", "- 增加“当前版本一页纸”与“最需要拍板的 3 个问题”放在开头。", "- 补充失败后的退出机制与止损条件。"],
    actionsHeading: "## 行动清单",
    disputes: [{ topic: "清单是否应全部砍到 3–4 项", views: "一方认为只保留核心项；另一方认为可保留清单但需标注优先级", ruling: "采纳后者：保留清单，按 P0/P1/P2 标注并写明依赖关系" }],
  },
  en: {
    colon: ": ",
    title: "# Merged Review (demo output)",
    verdictHeading: "## Overall verdict",
    verdict: (title, count) =>
      `《${title}》 has been recognised by all reviewers as a relevant direction, but this version is **not ready to execute**: goals are not measurable, scope lacks priorities, and the schedule is unrealistic — all ${count} reviewers raised these. Fix the list below first, then start the work.`,
    consensusHeading: "## Consensus issues (by priority)",
    fieldLocation: "Location",
    fieldProblem: "Problem",
    fieldSuggestion: "Suggestion",
    fieldRaisedBy: "Raised by",
    disputesHeading: "## Disagreements and rulings",
    disputesTable: ["| Topic | Views | Chairman ruling |", "| --- | --- | --- |", "| Should the list be cut to 3–4 items? | One side says keep only the core items; the other says keep the list but mark priorities | Adopt the latter: keep the list, label P0/P1/P2 and state dependencies |"],
    notableHeading: "## Notable individual suggestions",
    notable: ["- Add an end-to-end flow and a target-user profile to make scoping easier.", "- Put a one-page summary and the top 3 decisions at the top.", "- Add an exit / stop-loss mechanism if validation fails."],
    actionsHeading: "## Action list",
    disputes: [{ topic: "Should the list be cut to 3–4 items?", views: "One side says keep only the core items; the other says keep the list but mark priorities", ruling: "Adopt the latter: keep the list, label P0/P1/P2 and state dependencies" }],
  },
};

function chairmanMock({ title, reviewerNames, reviewCount, lang }) {
  const t = CHAIRMAN_TEXT[lang] || CHAIRMAN_TEXT.zh;
  const names = reviewerNames && reviewerNames.length ? reviewerNames : ["评审 A", "评审 B", "评审 C"];
  const all = names.join(lang === "en" ? ", " : "、");
  const first = names[0] || "A";
  const second = names[1] || names[0] || "B";

  const issues =
    lang === "en"
      ? [
          { severity: "P0", title: "Goals lack verifiable metrics", location: "Goals / background", problem: "Only qualitative wording; no baseline, target or measurement method.", suggestion: "Add 1–2 measurable metrics with data source and cadence.", raisedBy: names },
          { severity: "P0", title: "Scope is too broad and unprioritized", location: "Feature / content list", problem: "All items look equal; must-have vs. later is not separated.", suggestion: "Trim to the 3–4 items needed to validate the core hypothesis.", raisedBy: names },
          { severity: "P1", title: "Schedule does not match the workload", location: "Timeline / plan", problem: "A full list is crammed into a very short cycle without testing or rework time.", suggestion: "Split milestones and reserve at least 20% buffer.", raisedBy: names },
          { severity: "P1", title: "Risks are listed without judgement", location: "Risks section", problem: "No mitigations or trigger conditions are given.", suggestion: "Rewrite as a risk / likelihood / impact / mitigation table.", raisedBy: [first] },
          { severity: "P2", title: "Acceptance criteria and compliance notes are missing", location: "Whole document", problem: "“Done” is undefined and data handling is not addressed.", suggestion: "Add acceptance criteria per P0 item and a short data & compliance note.", raisedBy: [second] },
        ]
      : [
          { severity: "P0", title: "目标缺少可验证的指标", location: "目标 / 背景章节", problem: "只有定性描述，没有基线、目标值与统计口径。", suggestion: "补充 1–2 个可量化指标，并写明数据来源与统计周期。", raisedBy: names },
          { severity: "P0", title: "范围过大，缺少优先级", location: "功能 / 内容清单", problem: "所有条目并列，没有区分“必须有”和“以后再做”。", suggestion: "按 MVP 思路裁剪，只保留验证核心假设所需的 3–4 项。", raisedBy: names },
          { severity: "P1", title: "排期与工作量不匹配", location: "进度 / 计划章节", problem: "短周期内安排了完整清单，未计入联调、测试与返工。", suggestion: "拆分里程碑并预留至少 20% 缓冲，或放宽周期。", raisedBy: names },
          { severity: "P1", title: "风险描述停留在表面", location: "风险相关章节", problem: "只写了“还没想清楚”，没有应对方案和触发条件。", suggestion: "用“风险—概率—影响—应对”表格重写。", raisedBy: [first] },
          { severity: "P2", title: "缺少验收标准与合规说明", location: "全篇", problem: "没有定义“做到什么程度算完成”，也未说明数据处理方式。", suggestion: "为每个 P0 项补充验收条件，并加一段数据与合规说明。", raisedBy: [second] },
        ];

  const actions =
    lang === "en"
      ? ["P0 Add measurable goals and measurement method", "P0 Prioritize the list and cut a first-release scope", "P1 Rewrite the schedule with buffer", "P1 Turn risks into a mitigation table", "P2 Add acceptance criteria and compliance notes"]
      : ["P0 为目标补充可量化指标与统计口径", "P0 为清单标注优先级并裁剪出首期范围", "P1 重写排期并预留缓冲", "P1 将风险改写为“风险—概率—影响—应对”表", "P2 补充验收标准与数据合规说明"];

  const lines = [t.title, "", t.demoNote, "", t.verdictHeading, t.verdict(title, reviewCount || names.length), "", t.consensusHeading];
  for (const issue of issues) {
    lines.push(
      `### [${issue.severity}] ${issue.title}`,
      `- ${t.fieldLocation}${t.colon}${issue.location}`,
      `- ${t.fieldProblem}${t.colon}${issue.problem}`,
      `- ${t.fieldSuggestion}${t.colon}${issue.suggestion}`,
      `- ${t.fieldRaisedBy}${t.colon}${issue.raisedBy.join(lang === "en" ? ", " : "、")}`,
      ""
    );
  }
  lines.push(
    t.disputesHeading,
    ...t.disputesTable,
    "",
    t.notableHeading,
    ...t.notable,
    "",
    t.actionsHeading,
    ...actions.map((a) => `- [ ] ${a}`),
    "",
    "## " + (lang === "en" ? "Structured result (required)" : "结构化结果（必须输出）"),
    jsonBlock({ verdict: "revise", issues, disputes: t.disputes, actions })
  );
  return lines.join("\n");
}

function defaultChecklist(lang) {
  return lang === "en"
    ? [
        { id: "C1", severity: "P0", title: "Goals lack verifiable metrics" },
        { id: "C2", severity: "P0", title: "Scope is too broad and unprioritized" },
        { id: "C3", severity: "P1", title: "Schedule does not match the workload" },
      ]
    : [
        { id: "C1", severity: "P0", title: "目标缺少可验证的指标" },
        { id: "C2", severity: "P0", title: "范围过大，缺少优先级" },
        { id: "C3", severity: "P1", title: "排期与工作量不匹配" },
      ];
}

const STATUS_PLAN = ["resolved", "partial", "unresolved"];

function checkStatusPlan(index, total) {
  if (index === 0) return "resolved";
  if (index === 1) return total > 2 ? "partial" : "unresolved";
  return "unresolved";
}

function followupMock({ meta, lang }) {
  const checklist = Array.isArray(meta.checklist) && meta.checklist.length ? meta.checklist : defaultChecklist(lang);
  const items = checklist.map((it, i) => ({
    item: it.title || String(it),
    status: checkStatusPlan(i, checklist.length),
    evidence: lang === "en" ? "Addressed in the revised draft (mock evidence)." : "新文档中已补充对应内容与表述（模拟依据）。",
  }));
  const findings =
    lang === "en"
      ? [
          {
            severity: "P1",
            title: "New issues introduced by the revision",
            location: "Revised scope / timeline section",
            problem: "The trimmed scope is not reflected in the timeline, leaving the schedule inconsistent with the plan.",
            suggestion: "Update the timeline to match the new scope and state what moved out of the first release.",
          },
        ]
      : [
          {
            severity: "P1",
            title: "修改引入的新问题",
            location: "修改后的范围 / 进度章节",
            problem: "范围已经裁剪，但排期没有同步更新，计划前后不一致。",
            suggestion: "同步更新排期，并写清哪些内容移出了首个版本。",
          },
        ];

  const zhStatus = { resolved: "已解决", partial: "部分解决", unresolved: "未解决" };
  const enStatus = { resolved: "Resolved", partial: "Partially resolved", unresolved: "Unresolved" };
  const statusLabel = (s) => (lang === "en" ? enStatus[s] : zhStatus[s]);

  const sep = lang === "en" ? ": " : "：";
  const lines =
    lang === "en"
      ? ["## Resolution of previous issues", ...items.map((it) => `- [${statusLabel(it.status)}] ${it.item} — Evidence: ${it.evidence}`), "", "## Newly found issues"]
      : ["## 上轮问题核销", ...items.map((it) => `- [${statusLabel(it.status)}] ${it.item} —— 依据：${it.evidence}`), "", "## 新发现的问题"];
  for (const f of findings) {
    lines.push(
      `### [${f.severity}] ${f.title}`,
      `- ${lang === "en" ? "Location" : "位置"}${sep}${f.location}`,
      `- ${lang === "en" ? "Problem" : "问题"}${sep}${f.problem}`,
      `- ${lang === "en" ? "Suggestion" : "建议"}${sep}${f.suggestion}`,
      ""
    );
  }
  lines.push(
    "## " + (lang === "en" ? "Highlights and progress" : "亮点与进步"),
    lang === "en" ? "- Most previous issues were addressed in the revision." : "- 上一轮的大部分问题在修改稿中已有回应。",
    "",
    "## " + (lang === "en" ? "One-line verdict" : "一句话结论"),
    lang === "en" ? "Clear progress; keep the timeline in sync with the new scope." : "进步明显，记得同步更新排期与范围。",
    "",
    "## " + (lang === "en" ? "Structured result (required)" : "结构化结果（必须输出）"),
    jsonBlock({ items, findings })
  );
  return lines.join("\n");
}

function chairmanFollowupMock({ title, reviewerNames, lang, meta }) {
  const checklist = Array.isArray(meta.checklist) && meta.checklist.length ? meta.checklist : defaultChecklist(lang);
  const names = reviewerNames && reviewerNames.length ? reviewerNames : ["评审 A", "评审 B", "评审 C"];
  const items = checklist.map((it, i) => ({
    item: it.title || String(it),
    severity: it.severity || "P1",
    status: checkStatusPlan(i, checklist.length),
    note: lang === "en" ? "Evidence found in the revised draft (mock)." : "修改稿中已找到对应依据（模拟）。",
  }));
  const count = (s) => items.filter((it) => it.status === s).length;
  const resolution = { resolved: count("resolved"), partial: count("partial"), unresolved: count("unresolved") };
  const issues =
    lang === "en"
      ? [
          {
            severity: "P1",
            title: "Timeline not updated after scope reduction",
            location: "Revised scope / timeline section",
            problem: "The scope was trimmed, but the schedule still reflects the old plan.",
            suggestion: "Align milestones with the trimmed scope and list what was deferred.",
            raisedBy: names,
          },
        ]
      : [
          {
            severity: "P1",
            title: "裁剪范围后排期未同步",
            location: "修改后的范围 / 进度章节",
            problem: "范围已经裁剪，但排期仍按旧计划书写，前后不一致。",
            suggestion: "按裁剪后的范围重排里程碑，并列出被推迟的内容。",
            raisedBy: names,
          },
        ];
  const actions =
    lang === "en"
      ? ["P1 Sync the timeline with the trimmed scope", "P0 Close the remaining unresolved items from the previous round"]
      : ["P1 按裁剪后的范围同步更新排期", "P0 继续关闭上轮仍未解决的问题"];

  const statusLabel = (s) => (lang === "en" ? { resolved: "Resolved", partial: "Partial", unresolved: "Unresolved" }[s] : { resolved: "已解决", partial: "部分解决", unresolved: "未解决" }[s]);
  const sep = lang === "en" ? ": " : "：";

  const lines = [
    "# " + (lang === "en" ? "Merged Review — Follow-up (demo output)" : "合并评审意见（复审·演示输出）"),
    "",
    CHAIRMAN_TEXT[lang].demoNote,
    "",
    "## " + (lang === "en" ? "Follow-up verdict" : "复审结论"),
    lang === "en"
      ? `《${title}》 shows clear progress: ${resolution.resolved} resolved, ${resolution.partial} partially resolved, ${resolution.unresolved} unresolved. Keep going — align the timeline and close the remaining items.`
      : `《${title}》取得明显进展：已解决 ${resolution.resolved} 项、部分解决 ${resolution.partial} 项、未解决 ${resolution.unresolved} 项。继续收尾：同步排期并关闭剩余问题。`,
    "",
    "## " + (lang === "en" ? "Resolution table" : "上轮问题核销总表"),
    lang === "en" ? "| Previous issue | Final status | Evidence and notes |" : "| 上轮问题 | 最终状态 | 依据与说明 |",
    "| --- | --- | --- |",
    ...items.map((it) => `| ${it.item} | ${statusLabel(it.status)} | ${it.note} |`),
    "",
    "## " + (lang === "en" ? "Remaining / newly introduced issues" : "仍未解决 / 新发现的问题"),
  ];
  for (const issue of issues) {
    lines.push(
      `### [${issue.severity}] ${issue.title}`,
      `- ${lang === "en" ? "Location" : "位置"}${sep}${issue.location}`,
      `- ${lang === "en" ? "Problem" : "问题"}${sep}${issue.problem}`,
      `- ${lang === "en" ? "Suggestion" : "修改建议"}${sep}${issue.suggestion}`,
      `- ${lang === "en" ? "Raised by" : "提出方"}${sep}${issue.raisedBy.join(lang === "en" ? ", " : "、")}`,
      ""
    );
  }
  lines.push(
    "## " + (lang === "en" ? "Action list" : "行动清单"),
    ...actions.map((a) => `- [ ] ${a}`),
    "",
    "## " + (lang === "en" ? "Structured result (required)" : "结构化结果（必须输出）"),
    jsonBlock({ verdict: "revise", resolution, checklist: items, issues, disputes: [], actions })
  );
  return lines.join("\n");
}

function renderReviewMarkdown(data, lab, sep) {
  const lines = ["## " + lab.assessment, data.overall, "", "## " + lab.keyIssues];
  for (const f of data.findings) {
    lines.push(
      `### [${f.severity}] ${f.title}`,
      `- ${lab.location}${sep}${f.location}`,
      `- ${lab.problem}${sep}${f.problem}`,
      `- ${lab.suggestion}${sep}${f.suggestion}`,
      ""
    );
  }
  lines.push("## " + lab.highlights, ...data.highlights.map((h) => `- ${h}`), "");
  lines.push("## " + lab.gaps, ...data.risks.map((r) => `- ${r}`), "");
  lines.push("## " + lab.verdict, data.conclusion, "", "## " + lab.structured);
  lines.push(
    jsonBlock({
      findings: data.findings.map(({ severity, location, problem, suggestion }) => ({ severity, location, problem, suggestion })),
    })
  );
  return lines.join("\n");
}

function compareMock({ lang, titleA, titleB }) {
  if (lang === "en") {
    return [
      "# Comparison Verdict (demo output)",
      "",
      CHAIRMAN_TEXT.en.demoNote,
      "",
      "## Overall judgement",
      `Version B (**${titleB}**) is clearly more mature: goals are measurable, scope is trimmed to an MVP, and the plan includes buffers and an exit mechanism. Version A (**${titleA}**) is still a concept note. Verdict: B is much closer to executable.`,
      "",
      "## Key differences",
      "- Goals: A is qualitative only; B adds measurable targets and definitions.",
      "- Scope: A lists 8 equal items; B narrows to 4 core features and names what is out of scope.",
      "- Plan: A promises everything in 2 weeks; B gives milestones with 20% buffer.",
      "",
      "## Shared issues",
      "- Both still need a compliance and privacy note.",
      "",
      "## Next steps",
      "- Continue from B as the baseline and add acceptance criteria.",
      "",
      "## Structured result (required)",
      jsonBlock({ winner: "B", confidence: "high", reason: "B is measurable, scoped down and realistically scheduled." }),
    ].join("\n");
  }
  return [
    "# 双稿对比结论（演示输出）",
    "",
    CHAIRMAN_TEXT.zh.demoNote,
    "",
    "## 综合判断",
    `**B 版《${titleB}》明显更成熟**：目标可量化、范围收敛到 MVP、排期有缓冲并附退出机制；A 版《${titleA}》仍停留在创意提案阶段。综合判断：B 更接近可执行状态。`,
    "",
    "## 关键差异",
    "- 目标：A 只有定性描述，B 给出可量化指标与统计口径",
    "- 范围：A 8 项并列，B 收敛为 4 项核心功能并明确不做项",
    "- 计划：A 两周完成全部开发，B 给出里程碑与 20% 缓冲",
    "",
    "## 共同问题",
    "- 两版都需要补充合规与数据隐私说明",
    "",
    "## 下一步建议",
    "- 以 B 为基线继续迭代，并补充验收标准",
    "",
    "## 结构化结果（必须输出）",
    jsonBlock({ winner: "B", confidence: "high", reason: "B 版目标可量化、范围收敛、排期合理" }),
  ].join("\n");
}

function mockReasoning({ stage, lang, title, bulletCount, index, agentName, reviewerCount }) {
  const en = lang === "en";
  const n = Math.max(1, bulletCount || 1);
  if (stage === "compare") {
    return en
      ? "（demo reasoning）Read both drafts, align their goals and scope, compare structure, evidence and metrics point by point, then weigh which one is stronger overall."
      : `（演示思考过程）先分别通读 A、B 两稿，对齐目标与范围；再逐项比较结构、论据、指标与可执行性，权衡后给出综合判断与下一步建议。`;
  }
  if (stage === "chairman" || stage === "chairmanFollowup") {
    return en
      ? `（demo reasoning）Collected ${reviewerCount || "all"} reviewer opinions and the cross-critique. I group duplicates, count consensus vs disputes, rank issues P0/P1/P2, and turn them into an actionable checklist.`
      : `（演示思考过程）汇总各位评审的独立意见与交叉质疑：先按主题归类、合并重复项，统计共识与分歧；再按 P0 / P1 / P2 排定优先级，整理成可执行的修改清单与结构化汇总。`;
  }
  if (stage === "critique") {
    return en
      ? "（demo reasoning）Read the anonymized peer reviews, spot where my judgment differs, re-check the document for evidence, and separate real disagreements from wording differences."
      : `（演示思考过程）匿名阅读其他评审的意见，找出与我的判断不一致之处；回到原文核对依据，区分真正的分歧与表述差异，再整理成交叉质疑（不透露作者身份）。`;
  }
  if (stage === "followup") {
    return en
      ? "（demo reasoning）Go through the previous checklist item by item, check whether the revised draft addresses each issue, and mark resolved / partial / unresolved while watching for new risks."
      : `（演示思考过程）对照上一轮问题清单逐条核对修改稿：查看每个问题是否真正解决，标记为已解决 / 部分解决 / 未解决，并留意修改是否引入新问题。`;
  }
  return en
    ? `（demo reasoning）I am ${agentName || "reviewer #" + (index + 1)}. I read "${title}" in full, outline its ${n} key points, then check clarity of goals, evidence, risks and metrics before writing the review and the structured json.`
    : `（演示思考过程）我是${agentName || `第 ${index + 1} 位评审`}。先通读《${title}》，梳理出 ${n} 条要点；再逐条检查目标是否清晰、论据是否支撑结论、有哪些遗漏的风险与指标；把没有把握的地方标为待确认，最后整理成评审意见与结构化 json。`;
}

export function mockComplete({ agent, meta = {} }) {
  const stage = meta.stage || "review";
  const lang = meta.lang === "en" ? "en" : "zh";
  const title = meta.title || (lang === "en" ? "Untitled document" : "未命名文档");
  const docText = meta.docText || "";
  const bulletCount = Math.max(1, docText.split(/\r?\n/).filter((line) => /^\s*[-*]\s+\S/.test(line)).length);
  const index = Number.isInteger(meta.reviewerIndex) && meta.reviewerIndex >= 0 ? meta.reviewerIndex : 0;
  const reviewers = Array.isArray(meta.reviewerNames) ? meta.reviewerNames.length : 0;

  let content;
  if (stage === "compare") {
    content = compareMock({ lang, titleA: meta.titleA || "A", titleB: meta.titleB || "B" });
  } else if (stage === "chairman") {
    content = chairmanMock({ title, reviewerNames: meta.reviewerNames || [], reviewCount: reviewers || meta.reviewCount || 0, lang });
  } else if (stage === "chairmanFollowup") {
    content = chairmanFollowupMock({ title, reviewerNames: meta.reviewerNames || [], lang, meta });
  } else if (stage === "critique") {
    const set = CRITIQUE_FLAVORS[lang];
    content = set[index % set.length]({ title, bulletCount });
  } else if (stage === "followup") {
    content = followupMock({ meta, lang });
  } else {
    const set = REVIEW_FLAVORS[lang];
    content = renderReviewMarkdown(set[index % set.length]({ title, bulletCount }), LABELS[lang], lang === "en" ? ": " : "：");
  }

  return {
    content,
    reasoning: mockReasoning({ stage, lang, title, bulletCount, index, agentName: agent.name, reviewerCount: reviewers || meta.reviewCount || 0 }),
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    mock: true,
    agentName: agent.name,
  };
}
