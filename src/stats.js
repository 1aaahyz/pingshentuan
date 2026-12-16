import { parseAllStructured } from "./parse.js";

export function countSeverities(findings) {
  const counts = { P0: 0, P1: 0, P2: 0 };
  for (const item of findings || []) {
    const severity = String(item?.severity || "").trim().toUpperCase();
    if (severity in counts) counts[severity]++;
  }
  return counts;
}

function normalizeStatus(value) {
  const s = String(value || "").trim().toLowerCase();
  if (["resolved", "done", "fixed", "已解决"].includes(s)) return "resolved";
  if (["partial", "partially_resolved", "partially-resolved", "部分解决"].includes(s)) return "partial";
  if (["unresolved", "open", "未解决"].includes(s)) return "unresolved";
  return "unknown";
}

export function computeStats({ reviews = [], chairmanParsed = null, followUpMode = false } = {}) {
  const reviewerFindings = reviews.map((review) => {
    const blocks = parseAllStructured(review.content, { expectKeys: ["findings"] });
    const findings = blocks.flatMap((block) => (Array.isArray(block.data.findings) ? block.data.findings : []));
    const counts = countSeverities(findings);
    return {
      name: review.name,
      parsed: blocks.length > 0,
      findings: counts,
      total: counts.P0 + counts.P1 + counts.P2,
    };
  });

  const stats = {
    generatedAt: new Date().toISOString(),
    reviewerFindings,
    chairman: { parsed: false, verdict: null, issueCount: null, bySeverity: null, consensus: null, individual: null, consensusRate: null, disputeCount: null, actionCount: null, issues: [], disputes: [], actions: [] },
  };

  const data = chairmanParsed && chairmanParsed.ok ? chairmanParsed.data : null;
  if (!data) return stats;

  const issues = Array.isArray(data.issues) ? data.issues.filter((it) => it && typeof it === "object") : [];
  const disputes = Array.isArray(data.disputes) ? data.disputes.filter((it) => it && typeof it === "object") : [];
  const actions = Array.isArray(data.actions) ? data.actions.map((a) => String(a)) : [];
  const bySeverity = countSeverities(issues);
  const consensus = issues.filter((it) => (Array.isArray(it.raisedBy) ? it.raisedBy.length >= 2 : false)).length;

  stats.chairman = {
    parsed: true,
    verdict: typeof data.verdict === "string" ? data.verdict.trim().toLowerCase() : null,
    issueCount: issues.length,
    bySeverity,
    consensus,
    individual: issues.length - consensus,
    consensusRate: issues.length ? Math.round((consensus / issues.length) * 100) : null,
    disputeCount: disputes.length,
    actionCount: actions.length,
    issues,
    disputes,
    actions,
  };

  if (followUpMode && Array.isArray(data.checklist)) {
    const items = data.checklist
      .filter((it) => it && typeof it === "object")
      .map((it) => ({
        item: String(it.item || ""),
        severity: String(it.severity || "").trim().toUpperCase(),
        status: normalizeStatus(it.status),
        note: String(it.note || ""),
      }));
    const count = (status) => items.filter((it) => it.status === status).length;
    const resolved = count("resolved");
    const partial = count("partial");
    const unresolved = count("unresolved");
    const total = items.length;
    stats.followUp = {
      total,
      resolved,
      partial,
      unresolved,
      resolutionRate: total ? Math.round(((resolved + partial * 0.5) / total) * 100) : null,
      items,
    };
  }

  return stats;
}
