import type {
  ActionDrivenTodaySummary,
  ActionSummaryItem,
  ConversionMetrics,
  ConversionInsight,
  FocusDashboard,
  FocusLeadItem,
  LeadRecord,
  OwnerPerformance,
  PipelineBottleneck,
  RevenueForecast,
  SalesPerformanceMetrics,
  StageVelocityMetrics,
  TodaySummary,
  UrgencyLevel,
} from "../../shared/models.js";
import { listLeadRecords } from "./lead-records.js";

export function getMetrics(leads = listLeadRecords()): SalesPerformanceMetrics {
  const weightedPipelineValue = leads
    .filter((lead) => !isClosed(lead.dealStage))
    .reduce((sum, lead) => sum + lead.dealValue * lead.winProbability, 0);

  return {
    totalLeads: leads.length,
    outboundSent: leads.reduce((sum, lead) => sum + lead.outboundCount, 0),
    followUpsSent: leads.reduce((sum, lead) => sum + lead.followUpCount, 0),
    meetingsBooked: leads.filter((lead) => stageRank(lead.dealStage) >= stageRank("meeting_scheduled")).length,
    proposalsSent: leads.filter((lead) => stageRank(lead.dealStage) >= stageRank("proposal_sent")).length,
    dealsWon: leads.filter((lead) => lead.dealStage === "won").length,
    dealsLost: leads.filter((lead) => lead.dealStage === "lost").length,
    totalRevenue: leads
      .filter((lead) => lead.dealStage === "won")
      .reduce((sum, lead) => sum + lead.dealValue, 0),
    weightedPipelineValue,
    expectedRevenue30Days: Math.round(weightedPipelineValue),
  };
}

export function getConversionMetrics(metrics: SalesPerformanceMetrics): ConversionMetrics {
  return {
    leadToMeeting: ratio(metrics.meetingsBooked, metrics.totalLeads),
    meetingToProposal: ratio(metrics.proposalsSent, metrics.meetingsBooked),
    proposalToClose: ratio(metrics.dealsWon, metrics.proposalsSent),
  };
}

export function getTodaySummary(leads = listLeadRecords()): TodaySummary {
  const today = new Date().toISOString().slice(0, 10);

  return {
    newLeadsAdded: leads.filter((lead) => lead.createdAt.slice(0, 10) === today).length,
    outboundSentToday: leads.reduce(
      (sum, lead) =>
        sum + lead.outreachHistory.filter((item) => item.sentAt?.slice(0, 10) === today && item.status === "sent").length,
      0
    ),
    followUpsToday: leads.reduce(
      (sum, lead) =>
        sum +
        lead.outreachHistory.filter(
          (item) => item.sentAt?.slice(0, 10) === today && item.status === "sent" && item.body.toLowerCase().includes("follow")
        ).length,
      0
    ),
    meetingsBookedToday: leads.filter((lead) => lead.meetingScheduledAt.slice(0, 10) === today).length,
  };
}

export function buildActionSummary(leads = listLeadRecords()): ActionDrivenTodaySummary {
  return {
    leadsToContactNow: leads
      .filter((lead) => lead.dealStage === "new" || lead.flags.includes("overdue"))
      .sort(compareLeadFocus)
      .slice(0, 6)
      .map((lead) => toActionItem(lead, lead.recommendedNextStep || "Contact this lead now.", summarizeFlagsUrgency(lead.flags), "New lead SLA is active.")),
    followUpsDueNow: leads
      .filter((lead) => lead.flags.includes("needs_followup"))
      .sort(compareLeadFocus)
      .slice(0, 6)
      .map((lead) => toActionItem(lead, lead.recommendedNextStep || "Send the scheduled follow-up now.", summarizeFlagsUrgency(lead.flags), "Follow-up deadline has passed.")),
    hotLeadsWaiting: leads
      .filter((lead) => lead.dealStage === "replied" || lead.temperature === "HOT")
      .sort(compareLeadFocus)
      .slice(0, 6)
      .map((lead) => toActionItem(lead, lead.recommendedNextStep || "Book the meeting while this lead is warm.", "high", "Reply received and waiting for next step.")),
    proposalsPending: leads
      .filter((lead) => lead.dealStage === "meeting_scheduled" || lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation")
      .sort(compareLeadFocus)
      .slice(0, 6)
      .map((lead) => toActionItem(lead, lead.recommendedNextStep || "Move this deal toward proposal or close.", summarizeFlagsUrgency(lead.flags), "Commercial motion is pending.")),
    overdueTasks: leads
      .filter((lead) => lead.flags.includes("stuck_in_stage") || lead.flags.includes("stale_lead"))
      .sort(compareLeadFocus)
      .slice(0, 6)
      .map((lead) => toActionItem(lead, lead.recommendedNextStep || "Unblock this deal now.", "high", lead.stuckReason || "Deal is stale or stuck.")),
  };
}

export function getStageVelocityMetrics(leads = listLeadRecords()): StageVelocityMetrics {
  return {
    contactedToMeetingHours: averageHours(leads.map((lead) => diffHours(lead.lastContactedAt, lead.meetingScheduledAt))),
    meetingToProposalHours: averageHours(leads.map((lead) => diffHours(lead.meetingScheduledAt, lead.proposalSentAt))),
    proposalToCloseHours: averageHours(leads.map((lead) => diffHours(lead.proposalSentAt, lead.closedAt))),
  };
}

export function getPipelineBottleneck(
  leads = listLeadRecords(),
  conversions = getConversionMetrics(getMetrics(leads)),
  velocity = getStageVelocityMetrics(leads)
): PipelineBottleneck {
  const stages = [
    {
      stage: "Lead → Meeting",
      dropOffPercent: 100 - conversions.leadToMeeting,
      averageHours: velocity.contactedToMeetingHours,
      summary: "Initial contact is not converting into calls quickly enough.",
    },
    {
      stage: "Meeting → Proposal",
      dropOffPercent: 100 - conversions.meetingToProposal,
      averageHours: velocity.meetingToProposalHours,
      summary: "Discovery calls are not consistently turning into proposals.",
    },
    {
      stage: "Proposal → Close",
      dropOffPercent: 100 - conversions.proposalToClose,
      averageHours: velocity.proposalToCloseHours,
      summary: "Commercial deals are stalling after proposal stage.",
    },
  ].sort((a, b) => b.dropOffPercent - a.dropOffPercent);

  return stages[0];
}

export function getRevenueForecast(leads = listLeadRecords()): RevenueForecast {
  const metrics = getMetrics(leads);
  return {
    weightedPipelineValue: Math.round(metrics.weightedPipelineValue),
    expectedRevenue30Days: metrics.expectedRevenue30Days,
  };
}

export function getOwnerPerformance(leads = listLeadRecords()): OwnerPerformance[] {
  const grouped = new Map<string, LeadRecord[]>();
  for (const lead of leads) {
    const bucket = grouped.get(lead.ownerId) ?? [];
    bucket.push(lead);
    grouped.set(lead.ownerId, bucket);
  }

  return [...grouped.entries()].map(([ownerId, ownerLeads]) => {
    const responseTimes = ownerLeads
      .filter((lead) => lead.lastContactedAt)
      .map((lead) => diffHours(lead.createdAt, lead.lastContactedAt))
      .filter((value) => value > 0);

    return {
      ownerId,
      assignedLeads: ownerLeads.length,
      avgResponseHours: averageHours(responseTimes),
      conversionRate: ratio(ownerLeads.filter((lead) => lead.dealStage === "won").length, ownerLeads.length),
      followUpConsistency: ratio(
        ownerLeads.filter((lead) => !lead.flags.includes("needs_followup") && !lead.flags.includes("stale_lead")).length,
        ownerLeads.length
      ),
    };
  });
}

export function getTopPriorityLeads(leads = listLeadRecords(), limit = 5): FocusLeadItem[] {
  return [...leads]
    .filter((lead) => !isClosed(lead.dealStage))
    .sort(compareLeadFocus)
    .slice(0, limit)
    .map((lead) => ({
      leadId: lead.id,
      name: lead.companyName,
      temperature: lead.temperature,
      priorityScore: lead.priorityScore,
      escalationLevel: lead.escalationLevel,
      opportunityType: lead.intelligence?.opportunityType ?? "",
      qualificationScore: lead.intelligence?.qualificationScore ?? lead.score,
      recommendedPitch: lead.intelligence?.recommendedPitch ?? lead.whyRelevant,
      nextBestAction: lead.intelligence?.nextBestAction ?? lead.nextAction,
      dealNarrative: lead.dealNarrative,
      recommendedNextStep: lead.recommendedNextStep,
      nextActionDeadline: lead.nextActionDueAt || lead.followUpDueAt || "",
    }));
}

export function getFocusDashboard(leads = listLeadRecords()): FocusDashboard {
  return {
    topLeadsToContact: getTopPriorityLeads(
      leads.filter((lead) => !isClosed(lead.dealStage) && (lead.dealStage === "new" || lead.dealStage === "contacted")),
      10
    ),
    followUpsDueToday: getTopPriorityLeads(
      leads.filter((lead) => !isClosed(lead.dealStage) && lead.flags.includes("needs_followup")),
      10
    ),
    meetingsToSchedule: getTopPriorityLeads(
      leads.filter((lead) => !isClosed(lead.dealStage) && lead.dealStage === "replied"),
      10
    ),
    dealsAtRisk: getTopPriorityLeads(
      leads.filter((lead) => !isClosed(lead.dealStage) && (lead.flags.includes("at_risk") || lead.flags.includes("stuck_in_stage"))),
      10
    ),
    highPriorityOpportunities: getTopPriorityLeads(
      leads.filter((lead) => !isClosed(lead.dealStage) && (lead.temperature === "HOT" || lead.priority === "HIGH")),
      10
    ),
  };
}

export function getConversionInsights(leads = listLeadRecords()): ConversionInsight[] {
  const repliedLeads = leads.filter((lead) => lead.dealStage === "replied");
  const proposalLeads = leads.filter((lead) => lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation");
  const staleHotLeads = leads.filter((lead) => lead.temperature === "HOT" && lead.flags.includes("needs_followup"));
  const industries = new Map<string, { total: number; replied: number }>();

  for (const lead of leads) {
    const key = lead.intelligence?.industry || lead.niche || "unknown";
    const bucket = industries.get(key) ?? { total: 0, replied: 0 };
    bucket.total += 1;
    if (stageRank(lead.dealStage) >= stageRank("replied")) {
      bucket.replied += 1;
    }
    industries.set(key, bucket);
  }

  const bestIndustry = [...industries.entries()]
    .filter(([, bucket]) => bucket.total >= 2)
    .sort((a, b) => b[1].replied / b[1].total - a[1].replied / a[1].total)[0];

  return [
    {
      id: "insight-followup-timing",
      title: "Follow-up speed is the first multiplier",
      detail: staleHotLeads.length > 0
        ? `${staleHotLeads.length} hot leads already need a follow-up. Response probability is being lost on timing, not just messaging.`
        : "Hot leads are not currently backing up in the follow-up queue, which protects reply rates.",
      recommendation: staleHotLeads.length > 0
        ? "Clear hot follow-ups before adding more cold outreach today."
        : "Keep the Day 0 / 2 / 5 / 10 rhythm consistent.",
    },
    {
      id: "insight-stage-loss",
      title: "Replies must convert into meetings quickly",
      detail: repliedLeads.length > 0
        ? `${repliedLeads.length} replied leads are waiting to be advanced. This is usually the fastest path to booked meetings.`
        : "No replied leads are waiting right now, so message quality and targeting remain the bottleneck.",
      recommendation: repliedLeads.length > 0
        ? "Use direct meeting asks and fast response windows on replied leads."
        : "Refine first-touch messaging and prioritize better-fit accounts.",
    },
    {
      id: "insight-commercial-drag",
      title: "Commercial deals need active pressure",
      detail: proposalLeads.length > 0
        ? `${proposalLeads.length} deals are in proposal or negotiation. These need decision dates, objection handling, and close-path control.`
        : "There are no proposal-stage deals yet, so the system should optimize for replies and meetings first.",
      recommendation: proposalLeads.length > 0
        ? "Push every open proposal toward a concrete next decision milestone."
        : "Focus daily execution on getting warm conversations into meetings.",
    },
    {
      id: "insight-industry",
      title: "Best responding niche so far",
      detail: bestIndustry
        ? `${bestIndustry[0]} is currently replying best across real pipeline activity.`
        : "There is not enough reply history yet to call a winning niche with confidence.",
      recommendation: bestIndustry
        ? `Double down on ${bestIndustry[0]} while keeping a smaller test budget for other niches.`
        : "Collect more real outreach data before narrowing the niche mix.",
    },
  ];
}

function toActionItem(
  lead: LeadRecord,
  recommendedAction: string,
  urgency: UrgencyLevel,
  reason: string
): ActionSummaryItem {
  return {
    leadId: lead.id,
    companyName: lead.companyName,
    recommendedAction,
    urgency,
    reason,
    dealStage: lead.dealStage,
  };
}

function ratio(numerator: number, denominator: number) {
  if (!denominator) {
    return 0;
  }

  return Math.round((numerator / denominator) * 100);
}

function averageHours(values: number[]) {
  const valid = values.filter((value) => Number.isFinite(value) && value > 0);
  if (valid.length === 0) {
    return 0;
  }

  return Math.round((valid.reduce((sum, value) => sum + value, 0) / valid.length) * 10) / 10;
}

function diffHours(start: string, end: string) {
  if (!start || !end) {
    return 0;
  }

  return Math.max(0, (new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60 * 60));
}

function stageRank(stage: LeadRecord["dealStage"]) {
  switch (stage) {
    case "new":
      return 1;
    case "contacted":
      return 2;
    case "replied":
      return 3;
    case "meeting_scheduled":
      return 4;
    case "proposal_sent":
      return 5;
    case "negotiation":
      return 6;
    case "won":
      return 7;
    case "lost":
      return 7;
  }
}

function isClosed(stage: LeadRecord["dealStage"]) {
  return stage === "won" || stage === "lost";
}

function summarizeFlagsUrgency(flags: LeadRecord["flags"]): UrgencyLevel {
  if (flags.includes("overdue") || flags.includes("stuck_in_stage")) {
    return "high";
  }
  if (flags.includes("needs_followup") || flags.includes("at_risk")) {
    return "medium";
  }
  return "low";
}

function compareLeadFocus(a: LeadRecord, b: LeadRecord) {
  const escalationDelta = escalationRank(b.escalationLevel) - escalationRank(a.escalationLevel);
  if (escalationDelta !== 0) {
    return escalationDelta;
  }

  const scoreDelta = b.priorityScore - a.priorityScore;
  if (scoreDelta !== 0) {
    return scoreDelta;
  }

  return b.dealValue - a.dealValue;
}

function escalationRank(level: LeadRecord["escalationLevel"]) {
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
