export const DOC_TEMPLATES = {
  general: {
    label: { zh: "通用文档", en: "General document" },
    instruction: {
      zh: "",
      en: "",
    },
  },
  prd: {
    label: { zh: "需求文档 / PRD", en: "Product requirements document (PRD)" },
    instruction: {
      zh: "本文档是产品需求文档（PRD）。请重点审查：目标用户与使用场景是否收窄；目标是否可量化（基线、目标值、统计口径）；范围与优先级（必须有 / MVP / 以后再做）；核心流程是否闭环；验收标准；依赖、风险与合规。",
      en: "This is a product requirements document (PRD). Focus on: whether target users and scenarios are narrowed down; whether goals are measurable (baseline, target, measurement method); scope and prioritization (must-have / MVP / later); whether the core flow is closed-loop; acceptance criteria; dependencies, risks and compliance.",
    },
  },
  paper: {
    label: { zh: "论文 / 研究报告", en: "Academic paper / research report" },
    instruction: {
      zh: "本文档是学术论文或研究报告。请重点审查：研究问题与贡献是否清晰；方法与数据是否足以支撑结论；论证链条与逻辑漏洞；文献与引用是否充分、准确；创新点是否成立；结论是否存在过度外推；图表与正文数据是否一致。",
      en: "This is an academic paper or research report. Focus on: whether the research question and contribution are clear; whether methods and data support the conclusions; argument chain and logical gaps; whether citations are sufficient and accurate; whether the novelty claim holds; over-generalization of conclusions; consistency between figures/tables and the text.",
    },
  },
  pitch: {
    label: { zh: "路演 / 商业计划", en: "Pitch deck / business plan" },
    instruction: {
      zh: "本文档是路演或商业计划材料。请重点审查：痛点与需求是否真实；解决方案与差异化；商业模式与盈利路径；市场规模测算是否可信；竞争壁垒；团队与执行可行性；数据口径是否夸大。",
      en: "This is a pitch or business plan. Focus on: whether the pain point is real; the solution and its differentiation; business model and path to revenue; credibility of market sizing; competitive moat; team and execution feasibility; whether numbers are exaggerated.",
    },
  },
  resume: {
    label: { zh: "简历 / 个人陈述", en: "Resume / personal statement" },
    instruction: {
      zh: "本文档是简历或个人陈述。请重点审查：信息与目标岗位是否匹配；成果是否量化（STAR）；有无空话与夸大；结构与信息密度；时间线是否连续可信；措辞是否专业。",
      en: "This is a resume or personal statement. Focus on: fit with the target role; whether achievements are quantified (STAR); empty claims or exaggeration; structure and information density; timeline consistency; professional wording.",
    },
  },
  report: {
    label: { zh: "总结 / 复盘报告", en: "Retrospective / summary report" },
    instruction: {
      zh: "本文档是总结或复盘报告。请重点审查：事实与数据是否准确；归因是否符合逻辑、有无幸存者偏差；是否区分现象与原因；经验是否可迁移为行动；下一步计划是否具体可执行。",
      en: "This is a retrospective or summary report. Focus on: factual and numerical accuracy; whether attribution is logical and free of survivorship bias; distinguishing symptoms from causes; whether lessons turn into actions; whether next steps are concrete and executable.",
    },
  },
};

export const FOCUS_DIMENSIONS = {
  logic: {
    label: { zh: "逻辑", en: "Logic" },
    instruction: {
      zh: "论证链条、因果推断、前后一致性、以偏概全",
      en: "argument chain, causal reasoning, internal consistency, overgeneralization",
    },
  },
  facts: {
    label: { zh: "事实", en: "Facts" },
    instruction: {
      zh: "数据、时间、人名、引用、法条等可核查信息是否准确，有无臆造",
      en: "accuracy of checkable facts: numbers, dates, names, citations, laws; any fabrication",
    },
  },
  compliance: {
    label: { zh: "合规与风险", en: "Compliance & risk" },
    instruction: {
      zh: "隐私、数据安全、法律与资质、伦理风险",
      en: "privacy, data security, legal/qualification requirements, ethical risk",
    },
  },
  metrics: {
    label: { zh: "目标与指标", en: "Goals & metrics" },
    instruction: {
      zh: "目标是否可量化、指标口径、验收标准",
      en: "whether goals are measurable, metric definitions, acceptance criteria",
    },
  },
  structure: {
    label: { zh: "结构与表达", en: "Structure & clarity" },
    instruction: {
      zh: "层次、详略、术语一致、冗余与歧义",
      en: "structure, level of detail, terminology consistency, redundancy and ambiguity",
    },
  },
  feasibility: {
    label: { zh: "可行性与成本", en: "Feasibility & cost" },
    instruction: {
      zh: "排期、资源、预算、依赖与落地风险",
      en: "schedule, resources, budget, dependencies and delivery risk",
    },
  },
  competitive: {
    label: { zh: "市场与竞争", en: "Market & competition" },
    instruction: {
      zh: "用户、替代方案、差异化、壁垒",
      en: "users, alternatives, differentiation, moat",
    },
  },
  writing: {
    label: { zh: "文风与可读性", en: "Writing & readability" },
    instruction: {
      zh: "空话套话、翻译腔、清晰度",
      en: "filler, awkward phrasing, overall clarity",
    },
  },
};

export function normalizeFocus(input) {
  if (input === undefined || input === null || input === "") return [];
  let tokens;
  if (Array.isArray(input)) tokens = input;
  else if (typeof input === "string") tokens = input.split(/[,，\s]+/);
  else throw new Error("focus 必须是字符串或字符串数组");
  const keys = [];
  for (const raw of tokens) {
    const key = String(raw).trim().toLowerCase();
    if (!key) continue;
    if (key === "all" || key === "全部" || key === "*") {
      for (const k of Object.keys(FOCUS_DIMENSIONS)) if (!keys.includes(k)) keys.push(k);
      continue;
    }
    if (!FOCUS_DIMENSIONS[key]) {
      throw new Error(`未知的评审维度：${raw}（可选：${Object.keys(FOCUS_DIMENSIONS).join(", ")}，或 all）`);
    }
    if (!keys.includes(key)) keys.push(key);
  }
  return keys;
}

export function buildBrief({ lang = "zh", template = "general", focus = [] } = {}) {
  const tpl = DOC_TEMPLATES[template];
  if (!tpl) throw new Error(`未知的评审模板：${template}（可选：${Object.keys(DOC_TEMPLATES).join(", ")}）`);
  const focusKeys = normalizeFocus(focus);
  const lines = [];
  if (tpl.instruction[lang]) {
    lines.push(lang === "en" ? `- Document type: ${tpl.label.en} — ${tpl.instruction.en}` : `- 文档类型：${tpl.label.zh}——${tpl.instruction.zh}`);
  }
  if (focusKeys.length) {
    lines.push(lang === "en" ? "- Focus dimensions:" : "- 关注维度：");
    for (const key of focusKeys) {
      const dim = FOCUS_DIMENSIONS[key];
      lines.push(lang === "en" ? `  · ${dim.label.en}: ${dim.instruction.en}` : `  · ${dim.label.zh}：${dim.instruction.zh}`);
    }
  }
  if (!lines.length) return "";
  return (lang === "en" ? "【Review focus】\n" : "【评审重点】\n") + lines.join("\n") + "\n\n";
}
