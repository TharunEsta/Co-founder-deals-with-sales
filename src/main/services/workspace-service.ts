import type {
  ActionDrivenTodaySummary,
  ConversionInsight,
  ConversionMetrics,
  DashboardInsight,
  OpportunityPipelineItem,
  DashboardPipelineItem,
  DashboardStat,
  DashboardSummary,
  EscalationLevel,
  FocusDashboard,
  LeadIntelligence,
  LeadFlag,
  LeadRecord,
  OwnerPerformance,
  OutreachDraft,
  PipelineBottleneck,
  RevenueForecast,
  RiskAlert,
  SalesPerformanceMetrics,
  SolutionRecommendation,
  StageVelocityMetrics,
  TodaySummary,
  WorkspaceSnapshot,
} from "../../shared/models.js";
import { founderProfileSeed } from "../seeds/founder-profile.js";
import { listLeadRecords } from "./lead-records.js";
import {
  buildActionSummary,
  getConversionInsights,
  getFocusDashboard,
  getConversionMetrics,
  getMetrics,
  getOwnerPerformance,
  getPipelineBottleneck,
  getRevenueForecast,
  getStageVelocityMetrics,
  getTopPriorityLeads,
  getTodaySummary,
} from "./metrics-engine.js";
import { getSheetStatus } from "./sheet-service.js";

export function getWorkspaceSnapshot(): WorkspaceSnapshot {
  const leads = listLeadRecords().map(enrichOperationalLead);
  const summary = buildSummary(leads);
  const salesPerformance = getMetrics(leads);
  const conversions = getConversionMetrics(salesPerformance);
  const today = getTodayTasks(leads);
  const todaySummary = getTodaySummary(leads);
  const actionSummary = buildActionSummary(leads);
  const stageVelocity = getStageVelocityMetrics(leads);
  const pipelineBottleneck = getPipelineBottleneck(leads, conversions, stageVelocity);
  const revenueForecast = getRevenueForecast(leads);
  const ownerPerformance = getOwnerPerformance(leads);
  const topPriorityLeads = getTopPriorityLeads(leads, 12);
  const focusDashboard = getFocusDashboard(leads);
  const conversionInsights = getConversionInsights(leads);
  const needsAttentionNow = getTopPriorityLeads(
    leads.filter((lead) => !isClosed(lead.status) && (lead.flags.includes("overdue") || lead.flags.includes("needs_followup") || lead.flags.includes("at_risk"))),
    10
  );

  return {
    founderProfile: founderProfileSeed,
    summary,
    salesPerformance,
    conversions,
    todaySummary,
    actionSummary,
    stageVelocity,
    pipelineBottleneck,
    revenueForecast,
    ownerPerformance,
    topPriorityLeads,
    focusDashboard,
    needsAttentionNow,
    conversionInsights,
    metrics: buildMetrics(summary, leads),
    risks: buildRisks(summary, leads),
    insights: buildInsights(summary, leads),
    overdueLeads: leads
      .filter((lead) => isOverdue(lead.followUpDueDate) && !isClosed(lead.status))
      .sort((a, b) => a.followUpDueDate.localeCompare(b.followUpDueDate))
      .slice(0, 5),
    hotLeads: [...leads].sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 12),
    stuckDeals: leads.filter((lead) => lead.flags.includes("stuck_in_stage")).slice(0, 6),
    pipeline: leads
      .filter((lead) => lead.pipelineValue > 0 && !isClosed(lead.status))
      .sort((a, b) => b.pipelineValue - a.pipelineValue)
      .slice(0, 6)
      .map<DashboardPipelineItem>((lead) => ({
        id: lead.id,
        company: lead.companyName,
        contact: lead.contactName || lead.email || "No contact",
        value: lead.pipelineValue,
        status: lead.status,
        nextAction: lead.nextAction || lead.intelligence?.nextBestAction || "Set next action",
        dueDate: lead.followUpDueDate || "Unscheduled",
      })),
    opportunityPipeline: leads
      .filter((lead) => lead.intelligence)
      .sort((a, b) => (b.intelligence?.qualificationScore ?? 0) - (a.intelligence?.qualificationScore ?? 0))
      .slice(0, 12)
      .map<OpportunityPipelineItem>((lead) => ({
        leadId: lead.id,
        companyName: lead.companyName,
        opportunityType: lead.intelligence?.opportunityType ?? "",
        qualificationScore: lead.intelligence?.qualificationScore ?? lead.score,
        leadPotential: lead.intelligence?.leadPotential ?? "LOW PRIORITY",
        recommendedPitch: lead.intelligence?.recommendedPitch ?? lead.whyRelevant,
        nextBestAction: lead.intelligence?.nextBestAction ?? lead.nextAction,
      })),
    leads,
    today,
    motivationalNote:
      summary.overdueFollowUps > 0
        ? "Revenue is hiding in the follow-ups you already owe. Clear those before chasing novelty."
        : "Use the live sheet to move from surface-level leads to real account strategy and sent outreach discipline.",
    workbook: getSheetStatus(),
  };
}

function enrichOperationalLead(lead: LeadRecord): LeadRecord {
  return {
    ...lead,
    temperature: deriveTemperature(lead),
    recommendedMessage: buildRecommendedMessage(lead),
  };
}


function buildSummary(leads: LeadRecord[]): DashboardSummary {
  const salesPerformance = getMetrics(leads);
  const activeLeads = leads.filter((lead) => !isClosed(lead.status));
  const sent = salesPerformance.outboundSent || activeLeads.filter((lead) => lead.outreachHistory.some((item) => item.status === "sent")).length;
  return {
    totalLeads: leads.length,
    newLeads: leads.filter((lead) => lead.dealStage === "new").length,
    hotReplies: leads.filter((lead) => lead.dealStage === "replied" || lead.temperature === "HOT").length,
    contacted: leads.filter((lead) => lead.status !== "new").length,
    replied: leads.filter((lead) => ["replied", "meeting-booked", "proposal-sent", "won"].includes(lead.status) || lead.dealStage === "negotiation")
      .length,
    meetingsBooked: salesPerformance.meetingsBooked,
    proposalsSent: salesPerformance.proposalsSent,
    dealsWon: salesPerformance.dealsWon,
    dealsLost: salesPerformance.dealsLost,
    totalRevenue: salesPerformance.totalRevenue,
    pipelineValue: activeLeads.reduce((sum, lead) => sum + lead.pipelineValue, 0),
    overdueFollowUps: leads.filter((lead) => isOverdue(lead.followUpDueDate) && !isClosed(lead.status)).length,
    websiteOpportunityCount: leads.filter((lead) => lead.intelligence?.opportunityType === "website_opportunity").length,
    crmOpportunityCount: leads.filter((lead) => lead.intelligence?.opportunityType === "crm_follow_up_opportunity").length,
    automationOpportunityCount: leads.filter((lead) => lead.intelligence?.opportunityType === "automation_opportunity").length,
    highValueLeadCount: leads.filter((lead) => lead.intelligence?.opportunityType === "high_value_lead").length,
    focusQueueCount: leads.filter((lead) => lead.priorityScore >= 75 || lead.priority === "HIGH").length,
    followUpsDue: leads.filter((lead) => lead.flags.includes("needs_followup") && !isClosed(lead.status)).length,
    outreachConversionRate: sent ? Math.round((salesPerformance.meetingsBooked / sent) * 100) : 0,
  };
}

function buildMetrics(summary: DashboardSummary, leads: LeadRecord[]): DashboardStat[] {
  const salesPerformance = getMetrics(leads);
  return [
    {
      label: "Total Leads",
      value: String(summary.totalLeads),
      hint: "All active imported and manually entered leads",
    },
    {
      label: "New Leads",
      value: String(summary.newLeads),
      hint: "Fresh accounts that still need first-touch action",
    },
    {
      label: "Contacted",
      value: String(summary.contacted),
      hint: "Accounts that already received a first touch",
    },
    {
      label: "Replied",
      value: String(summary.replied),
      hint: "Leads who moved beyond cold outbound silence",
    },
    {
      label: "Meetings",
      value: String(summary.meetingsBooked),
      hint: "Deals that reached a booked call stage",
    },
    {
      label: "Proposals",
      value: String(summary.proposalsSent),
      hint: "Accounts that already received a commercial proposal",
    },
    {
      label: "Revenue",
      value: `$${summary.totalRevenue.toLocaleString("en-US")}`,
      hint: `${salesPerformance.dealsWon} won / ${salesPerformance.dealsLost} lost`,
    },
    {
      label: "Website Opps",
      value: String(summary.websiteOpportunityCount),
      hint: "Businesses with site rebuild or conversion gaps",
    },
    {
      label: "High Value",
      value: String(summary.highValueLeadCount),
      hint: "Best-fit accounts already showing buying signal",
    },
  ];
}

export function getTodayTasks(leads = listLeadRecords()) {
  return {
    newLeads: leads.filter((lead) => lead.dealStage === "new").sort(byPriorityScore).slice(0, 6),
    followUps: leads
      .filter((lead) => lead.followUpDueDate && lead.followUpDueDate <= new Date().toISOString().slice(0, 10) && !isClosed(lead.status))
      .sort(byUrgencyThenDueDate)
      .slice(0, 6),
    hotLeads: leads
      .filter((lead) => lead.dealStage === "replied" || lead.temperature === "HOT")
      .sort(byPriorityScore)
      .slice(0, 6),
  };
}

function buildRisks(summary: DashboardSummary, leads: LeadRecord[]): RiskAlert[] {
  const stale = leads.filter((lead) => lead.status === "contacted" && isOverdue(lead.followUpDueDate)).length;
  const noAnalysis = leads.filter((lead) => !lead.intelligence && lead.website).length;
  const noValue = leads.filter((lead) => lead.pipelineValue === 0 && !isClosed(lead.status)).length;

  return [
    {
      id: "risk-overdue",
      title: `${summary.overdueFollowUps} follow-ups are overdue`,
      description: "Warm opportunities decay fast when next actions slip past the promised time.",
      severity: summary.overdueFollowUps > 3 ? "high" : "medium",
    },
    {
      id: "risk-no-analysis",
      title: `${noAnalysis} website-based leads still lack account intelligence`,
      description: "Without understanding the company's real pain, the outreach will sound generic.",
      severity: noAnalysis > 2 ? "high" : "medium",
    },
    {
      id: "risk-unpriced",
      title: `${noValue} open leads have no pipeline value attached`,
      description: "If potential revenue is not estimated, prioritization becomes guesswork.",
      severity: noValue > 2 ? "medium" : "low",
    },
    {
      id: "risk-stale-contacted",
      title: `${stale} contacted leads need a sharper second touch`,
      description: "The first outbound message is rarely enough. Sequencing discipline protects response rate.",
      severity: stale > 2 ? "high" : "low",
    },
  ];
}

function buildInsights(summary: DashboardSummary, leads: LeadRecord[]): DashboardInsight[] {
  const highestValue = [...leads].sort((a, b) => b.pipelineValue - a.pipelineValue)[0];
  const bestReply = [...leads]
    .filter((lead) => lead.status === "replied" || lead.status === "meeting-booked")
    .sort((a, b) => b.score - a.score)[0];

  return [
    {
      id: "insight-1",
      title: "Protect the warmest pipeline first",
      description: highestValue
        ? `${highestValue.companyName} is the highest-value open opportunity. Push the proposal or meeting closer to a commercial decision.`
        : "Attach pipeline value to open leads so Vanta can force better prioritization.",
      actionLabel: highestValue
        ? highestValue.intelligence?.proposalRecommendation || `Review ${highestValue.companyName}`
        : "Add values to leads",
    },
    {
      id: "insight-2",
      title: "Turn replies into meetings aggressively",
      description: bestReply
        ? `${bestReply.companyName} already replied. The fastest path to revenue is a meeting ask tied to a concrete outcome.`
        : "No replied leads yet. Tighten personalization and follow-up timing.",
      actionLabel:
        bestReply?.intelligence?.nextBestAction || (bestReply ? "Generate follow-up draft" : "Improve outreach quality"),
    },
  ];
}

function isOverdue(dateValue: string) {
  if (!dateValue) {
    return false;
  }

  const today = new Date().toISOString().slice(0, 10);
  return dateValue < today;
}

function isClosed(status: string) {
  return status === "won" || status === "lost";
}

function deriveTemperature(lead: LeadRecord) {
  if (lead.escalationLevel === "critical" || lead.escalationLevel === "high" || lead.priorityScore >= 78) {
    return "HOT";
  }
  if (lead.priorityScore >= 52) {
    return "WARM";
  }
  return "COLD";
}

function buildRecommendedMessage(lead: LeadRecord) {
  if (lead.dealStage === "new") {
    return `Quick question — how are you currently handling inbound leads after they come in at ${lead.companyName}?`;
  }
  if (lead.dealStage === "contacted" && lead.followUpCount === 0) {
    return `Wanted to follow up in case my last note got buried. Is improving response speed and follow-up something you're actively working on right now?`;
  }
  if (lead.dealStage === "contacted" && lead.followUpCount >= 1) {
    return `Closing the loop from my side — is this something worth a quick conversation, or should I circle back later?`;
  }
  if (lead.dealStage === "replied") {
    return "Makes sense. Want to do a quick 15-minute call this week so I can show you exactly how we'd tighten the workflow?";
  }
  if (lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") {
    return "Wanted to check in on the proposal. What would you need to feel comfortable moving this forward?";
  }
  return lead.recommendedNextStep || lead.nextAction || "Set a clear next action and move the deal forward.";
}

function byPriorityScore(a: LeadRecord, b: LeadRecord) {
  return b.priorityScore - a.priorityScore;
}

function byUrgencyThenDueDate(a: LeadRecord, b: LeadRecord) {
  const escalationRank = rankEscalation(b.escalationLevel) - rankEscalation(a.escalationLevel);
  if (escalationRank !== 0) {
    return escalationRank;
  }
  return a.followUpDueDate.localeCompare(b.followUpDueDate);
}

function rankEscalation(level: EscalationLevel) {
  switch (level) {
    case "critical":
      return 4;
    case "high":
      return 3;
    case "attention":
      return 2;
    case "normal":
      return 1;
  }
}
