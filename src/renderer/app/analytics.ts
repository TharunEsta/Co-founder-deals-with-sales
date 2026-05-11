import type { LeadRecord, WorkspaceSnapshot } from "../../shared/models";

export interface ServicePerformanceRow {
  service: string;
  generated: number;
  contacted: number;
  replies: number;
  followUps: number;
  meetings: number;
  proposals: number;
  won: number;
  pipelineValue: number;
  requirements: string[];
  topSources: string[];
  leads: LeadRecord[];
}

export interface SourcePerformanceRow {
  source: string;
  generated: number;
  contacted: number;
  replies: number;
  followUps: number;
  meetings: number;
  won: number;
  pipelineValue: number;
}

export interface FounderAnswer {
  title: string;
  answer: string;
  bullets: string[];
}

export function getServicePerformance(snapshot: WorkspaceSnapshot): ServicePerformanceRow[] {
  return snapshot.founderProfile.services
    .map((service) => {
      const leads = snapshot.leads.filter((lead) => classifyLeadService(lead) === service);
      const requirements = unique(
        leads.flatMap((lead) => lead.intelligence?.needs ?? []).filter(Boolean)
      ).slice(0, 6);
      const topSources = unique(
        leads
          .map((lead) => normalizeLabel(lead.source))
          .filter(Boolean)
          .sort()
      ).slice(0, 3);

      return {
        service,
        generated: leads.length,
        contacted: leads.filter((lead) => lead.status !== "new").length,
        replies: leads.filter((lead) => isReplied(lead)).length,
        followUps: leads.reduce((sum, lead) => sum + lead.followUpCount, 0),
        meetings: leads.filter((lead) => lead.dealStage === "meeting_scheduled").length,
        proposals: leads.filter((lead) => isProposalStage(lead)).length,
        won: leads.filter((lead) => lead.dealStage === "won").length,
        pipelineValue: leads
          .filter((lead) => lead.dealStage !== "lost")
          .reduce((sum, lead) => sum + lead.pipelineValue, 0),
        requirements,
        topSources,
        leads,
      };
    })
    .sort((a, b) => {
      if (b.pipelineValue !== a.pipelineValue) {
        return b.pipelineValue - a.pipelineValue;
      }
      return b.generated - a.generated;
    });
}

export function getSourcePerformance(snapshot: WorkspaceSnapshot): SourcePerformanceRow[] {
  const sourceMap = new Map<string, LeadRecord[]>();
  for (const lead of snapshot.leads) {
    const source = normalizeLabel(lead.source);
    const current = sourceMap.get(source) ?? [];
    current.push(lead);
    sourceMap.set(source, current);
  }

  return [...sourceMap.entries()]
    .map(([source, leads]) => ({
      source,
      generated: leads.length,
      contacted: leads.filter((lead) => lead.status !== "new").length,
      replies: leads.filter((lead) => isReplied(lead)).length,
      followUps: leads.reduce((sum, lead) => sum + lead.followUpCount, 0),
      meetings: leads.filter((lead) => lead.dealStage === "meeting_scheduled").length,
      won: leads.filter((lead) => lead.dealStage === "won").length,
      pipelineValue: leads.filter((lead) => lead.dealStage !== "lost").reduce((sum, lead) => sum + lead.pipelineValue, 0),
    }))
    .sort((a, b) => {
      if (b.generated !== a.generated) {
        return b.generated - a.generated;
      }
      return b.pipelineValue - a.pipelineValue;
    });
}

export function answerFounderQuery(
  question: string,
  snapshot: WorkspaceSnapshot,
  serviceRows: ServicePerformanceRow[],
  sourceRows: SourcePerformanceRow[]
): FounderAnswer {
  const query = question.trim().toLowerCase();
  if (!query) {
    return buildDefaultAnswer(snapshot, serviceRows, sourceRows);
  }

  if (query.includes("source")) {
    const strongest = sourceRows[0];
    return {
      title: "Lead source performance",
      answer: strongest
        ? `${strongest.source} is producing the heaviest flow right now with ${strongest.generated} generated leads and ${strongest.meetings} meetings reached.`
        : "No lead source data is available yet.",
      bullets: sourceRows.slice(0, 4).map(
        (row) =>
          `${row.source}: ${row.generated} generated, ${row.contacted} contacted, ${row.replies} replies, ${row.meetings} meetings, Rs ${row.pipelineValue.toLocaleString("en-IN")} pipeline`
      ),
    };
  }

  if (query.includes("service") || query.includes("requirement") || query.includes("requirements")) {
    const best = serviceRows.find((row) => row.generated > 0);
    return {
      title: "Service demand and requirements",
      answer: best
        ? `${best.service} is the strongest visible wedge in the current data. It has ${best.generated} matched leads and Rs ${best.pipelineValue.toLocaleString("en-IN")} in open pipeline.`
        : "No service-aligned demand is visible yet because the current lead list is still thin.",
      bullets: serviceRows
        .filter((row) => row.generated > 0)
        .slice(0, 4)
        .map((row) => {
          const needText = row.requirements.slice(0, 2).join(", ") || "requirements still need enrichment";
          return `${row.service}: ${row.generated} leads, ${row.replies} replies, ${row.meetings} meetings. Common requirements: ${needText}.`;
        }),
    };
  }

  if (query.includes("meeting") || query.includes("close") || query.includes("deal")) {
    const warm = snapshot.topPriorityLeads.slice(0, 3);
    return {
      title: "What to do to close deals",
      answer:
        snapshot.salesPerformance.dealsWon >= 5
          ? `The current dataset already shows ${snapshot.salesPerformance.dealsWon} closed deals, so the focus is protecting reply-to-meeting speed and proposal follow-up discipline.`
          : `To reach 5 closes in a month, the immediate priority is moving replied leads into meetings and meetings into proposals faster than you are today.`,
      bullets: warm.length
        ? warm.map(
            (lead) =>
              `${lead.name}: ${lead.recommendedNextStep} Priority ${lead.priorityScore}, escalation ${lead.escalationLevel}.`
          )
        : [
            "Increase generated leads from the best-performing source.",
            "Send follow-ups on every overdue lead before adding more cold outbound.",
            "Package one or two services into a sharper offer instead of selling everything at once.",
          ],
    };
  }

  return buildDefaultAnswer(snapshot, serviceRows, sourceRows);
}

export function classifyLeadService(lead: LeadRecord) {
  const haystack = [
    lead.suggestedSolution?.serviceLine,
    lead.suggestedSolution?.systemName,
    lead.intelligence?.mainProblem,
    lead.intelligence?.companySummary,
    lead.signalSummary,
    lead.pitchAngle,
    lead.niche,
    lead.whyRelevant,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (matchesAny(haystack, ["voice", "call bot", "phone", "ivr"])) {
    return "Voice AI System";
  }
  if (matchesAny(haystack, ["call intelligence", "call tracking", "call analysis", "missed call"])) {
    return "Call Intelligence Platform";
  }
  if (matchesAny(haystack, ["rag", "knowledge base", "knowledge", "docs search"])) {
    return "Knowledge Base AI (RAG System)";
  }
  if (matchesAny(haystack, ["document", "qa system", "pdf", "invoice", "forms"])) {
    return "Document AI System (QA System)";
  }
  if (matchesAny(haystack, ["chat", "support", "assistant", "customer support"])) {
    return "Custom AI System (Chat + Support)";
  }
  if (matchesAny(haystack, ["crm", "erp", "internal", "workflow", "operations"])) {
    return "Internal Software Systems / ERP / CRM";
  }
  if (matchesAny(haystack, ["saas", "product"])) {
    return "SaaS Product Development";
  }
  if (matchesAny(haystack, ["mobile", "android", "ios", "app"])) {
    return "Mobile Applications";
  }
  if (matchesAny(haystack, ["3d", "interactive", "three.js", "immersive"])) {
    return "3D / Interactive Web";
  }
  if (matchesAny(haystack, ["website", "web app", "portal", "dashboard"])) {
    return "Custom Web Applications";
  }
  return "AI Automation System";
}

function buildDefaultAnswer(
  snapshot: WorkspaceSnapshot,
  serviceRows: ServicePerformanceRow[],
  sourceRows: SourcePerformanceRow[]
): FounderAnswer {
  const topService = serviceRows.find((row) => row.generated > 0);
  const topSource = sourceRows[0];
  return {
    title: "Founder operating summary",
    answer: `You currently have ${snapshot.summary.totalLeads} leads, ${snapshot.salesPerformance.outboundSent} sent messages, ${snapshot.summary.replied} replies, ${snapshot.salesPerformance.followUpsSent} follow-ups, and ${snapshot.salesPerformance.meetingsBooked} booked meetings in the live workspace.`,
    bullets: [
      topService
        ? `Best service wedge: ${topService.service} with ${topService.generated} aligned leads and Rs ${topService.pipelineValue.toLocaleString("en-IN")} open pipeline.`
        : "Best service wedge is not visible yet because the lead pool is still too small.",
      topSource
        ? `Best source right now: ${topSource.source} with ${topSource.generated} generated leads and ${topSource.replies} replies.`
        : "No source performance has been recorded yet.",
      snapshot.summary.overdueFollowUps > 0
        ? `${snapshot.summary.overdueFollowUps} follow-ups are overdue, so revenue is most likely leaking there first.`
        : "No overdue follow-ups right now, which gives you room to push new outbound.",
    ],
  };
}

function normalizeLabel(value: string | undefined) {
  const normalized = (value || "manual").replace(/[_-]+/g, " ").trim();
  if (!normalized) {
    return "manual";
  }
  return normalized.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function unique(values: string[]) {
  return [...new Set(values)];
}

function isReplied(lead: LeadRecord) {
  return ["replied", "meeting_scheduled", "proposal_sent", "negotiation", "won"].includes(lead.dealStage);
}

function isProposalStage(lead: LeadRecord) {
  return ["proposal_sent", "negotiation", "won"].includes(lead.dealStage);
}

function matchesAny(text: string, needles: string[]) {
  return needles.some((needle) => text.includes(needle));
}
