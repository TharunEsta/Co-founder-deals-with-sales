import { getDatabase } from "../db/client.js";
import type { DealStage, EscalationLevel, LeadFlag, LeadPriority, LeadRecord, UrgencyLevel } from "../../shared/models.js";
import { listLeadRecords } from "./lead-records.js";
import { syncLeadWorkbook } from "./lead-service.js";

const NEW_LEAD_SLA_MINUTES = 90;
const FOLLOW_UP_CADENCE_DAYS = [0, 2, 3, 7] as const;
const stageThresholdHours: Record<DealStage, number> = {
  new: 2,
  contacted: 72,
  replied: 48,
  meeting_scheduled: 72,
  proposal_sent: 96,
  negotiation: 120,
  won: 9999,
  lost: 9999,
};

export async function evaluateEnforcementRules() {
  const db = getDatabase();
  const leads = listLeadRecords();
  const maxDealValue = Math.max(
    1,
    ...leads.map((lead) => Math.max(lead.dealValue, lead.expectedValue, lead.pipelineValue, 0))
  );

  for (const lead of leads) {
    const evaluation = evaluateLead(lead, maxDealValue);
    const followUpDueDate = evaluation.followUpDueAt ? evaluation.followUpDueAt.slice(0, 10) : "";
    const nextAction = lead.nextAction || evaluation.recommendedNextStep;
    const nextActionDueAt = lead.nextActionDueAt || evaluation.nextActionDueAt;
    const shouldUpdate =
      !sameFlags(lead.flags, evaluation.flags) ||
      lead.priority !== evaluation.priority ||
      lead.priorityScore !== evaluation.priorityScore ||
      lead.escalationLevel !== evaluation.escalationLevel ||
      lead.dealNarrative !== evaluation.dealNarrative ||
      lead.followUpDueAt !== evaluation.followUpDueAt ||
      lead.followUpDueDate !== followUpDueDate ||
      lead.winProbability !== evaluation.winProbability ||
      lead.stuckReason !== evaluation.stuckReason ||
      lead.recommendedNextStep !== evaluation.recommendedNextStep ||
      lead.nextAction !== nextAction ||
      lead.nextActionDueAt !== nextActionDueAt;

    if (!shouldUpdate) {
      continue;
    }

    db.prepare(
      `
      UPDATE leads
      SET flags_json = @flagsJson,
          priority = @priority,
          priority_score = @priorityScore,
          escalation_level = @escalationLevel,
          deal_narrative = @dealNarrative,
          follow_up_due_at = @followUpDueAt,
          follow_up_due_date = @followUpDueDate,
          win_probability = @winProbability,
          stuck_reason = @stuckReason,
          recommended_next_step = @recommendedNextStep,
          next_action = @nextAction,
          next_action_due_at = @nextActionDueAt,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
      `
    ).run({
      id: lead.id,
      flagsJson: JSON.stringify(evaluation.flags),
      priority: evaluation.priority,
      priorityScore: evaluation.priorityScore,
      escalationLevel: evaluation.escalationLevel,
      dealNarrative: evaluation.dealNarrative,
      followUpDueAt: evaluation.followUpDueAt || null,
      followUpDueDate: followUpDueDate || null,
      winProbability: evaluation.winProbability,
      stuckReason: evaluation.stuckReason || null,
      recommendedNextStep: evaluation.recommendedNextStep,
      nextAction,
      nextActionDueAt: nextActionDueAt || null,
    });

    await syncLeadWorkbook("update", {
      ...lead,
      flags: evaluation.flags,
      priority: evaluation.priority,
      priorityScore: evaluation.priorityScore,
      escalationLevel: evaluation.escalationLevel,
      dealNarrative: evaluation.dealNarrative,
      followUpDueAt: evaluation.followUpDueAt,
      followUpDueDate,
      winProbability: evaluation.winProbability,
      stuckReason: evaluation.stuckReason,
      recommendedNextStep: evaluation.recommendedNextStep,
      nextAction,
      nextActionDueAt,
    });
  }
}

export function evaluateLead(lead: LeadRecord, maxDealValue: number) {
  const flags = new Set<LeadFlag>(lead.flags);
  const now = new Date();
  const stageAgeHours = hoursSince(lead.stageEnteredAt || lead.updatedAt);
  const lastContactHours = hoursSince(lead.lastContactedAt || lead.createdAt);
  const followUpDueAt = lead.followUpDueAt || defaultFollowUpDueAt(lead);
  const nextActionDueAt = lead.nextActionDueAt || defaultNextActionDueAt(lead);
  const stuckReason = stageAgeHours > stageThresholdHours[lead.dealStage] ? buildStuckReason(lead, stageAgeHours) : "";
  const lastTouchCount = lead.outboundCount + lead.followUpCount;

  if (lead.dealStage === "new" && minutesSince(lead.createdAt) > NEW_LEAD_SLA_MINUTES) {
    flags.add("overdue");
  }

  if (followUpDueAt && new Date(followUpDueAt) <= now && !isClosed(lead.dealStage)) {
    flags.add("needs_followup");
  }

  if (lastContactHours > 96 && !isClosed(lead.dealStage)) {
    flags.add("stale_lead");
  }

  if (lead.score >= 85 || lead.priority === "HIGH") {
    flags.add("high_priority");
  }

  if (stuckReason) {
    flags.add("stuck_in_stage");
  }

  if (lead.followUpCount >= 3 && lead.dealStage !== "replied" && !isClosed(lead.dealStage)) {
    flags.add("at_risk");
  }

  if ((lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") && lastContactHours >= 48) {
    flags.add("at_risk");
  }

  const normalizedFlags = [...flags];
  const escalationLevel = deriveEscalationLevel(lead, followUpDueAt, nextActionDueAt, stuckReason);
  const priorityScore = computePriorityScore(lead, {
    stageAgeHours,
    lastContactHours,
    maxDealValue,
    escalationLevel,
    flags: normalizedFlags,
  });
  const recommendedNextStep = suggestNextStep(lead, escalationLevel, normalizedFlags);
  const dealNarrative = buildDealNarrative(lead, {
    stageAgeHours,
    lastContactHours,
    escalationLevel,
    stuckReason,
    recommendedNextStep,
  });

  return {
    flags: normalizedFlags,
    priority: derivePriority(lead, normalizedFlags, priorityScore, escalationLevel),
    priorityScore,
    escalationLevel,
    dealNarrative,
    followUpDueAt,
    nextActionDueAt,
    winProbability: defaultWinProbability(lead.dealStage),
    stuckReason,
    recommendedNextStep,
  };
}

export function defaultFollowUpDueAt(lead: LeadRecord) {
  if (isClosed(lead.dealStage)) {
    return "";
  }

  if (lead.dealStage === "new") {
    return lead.createdAt || lead.updatedAt;
  }

  if (lead.dealStage === "meeting_scheduled") {
    return addHours(lead.meetingScheduledAt || lead.stageEnteredAt || lead.updatedAt, 24);
  }

  if (lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") {
    const base = lead.lastContactedAt || lead.proposalSentAt || lead.stageEnteredAt || lead.updatedAt;
    return addDays(base, 2);
  }

  const cadenceDays = FOLLOW_UP_CADENCE_DAYS[Math.min(lead.followUpCount + 1, FOLLOW_UP_CADENCE_DAYS.length - 1)];
  const base = lead.lastContactedAt || lead.stageEnteredAt || lead.updatedAt;
  return addDays(base, cadenceDays || 0);
}

export function defaultNextActionDueAt(lead: LeadRecord) {
  if (lead.dealStage === "new") {
    return lead.createdAt || lead.updatedAt;
  }
  if (lead.dealStage === "replied") {
    return addHours(lead.lastContactedAt || lead.updatedAt, 12);
  }
  if (lead.dealStage === "meeting_scheduled") {
    return addHours(lead.meetingScheduledAt || lead.updatedAt, 24);
  }
  if (lead.dealStage === "proposal_sent") {
    return addDays(lead.proposalSentAt || lead.updatedAt, 2);
  }
  if (lead.dealStage === "contacted") {
    return addDays(lead.lastContactedAt || lead.updatedAt, 2);
  }
  return addDays(lead.updatedAt, 2);
}

export function defaultWinProbability(stage: DealStage) {
  switch (stage) {
    case "new":
      return 0.1;
    case "contacted":
      return 0.18;
    case "replied":
      return 0.35;
    case "meeting_scheduled":
      return 0.5;
    case "proposal_sent":
      return 0.65;
    case "negotiation":
      return 0.78;
    case "won":
      return 1;
    case "lost":
      return 0;
  }
}

export function summarizeUrgency(flags: LeadFlag[]): UrgencyLevel {
  if (flags.includes("overdue") || flags.includes("stuck_in_stage")) {
    return "high";
  }
  if (flags.includes("needs_followup") || flags.includes("at_risk")) {
    return "medium";
  }
  return "low";
}

function derivePriority(
  lead: LeadRecord,
  flags: LeadFlag[],
  priorityScore: number,
  escalationLevel: EscalationLevel
): LeadPriority {
  if (escalationLevel === "critical") {
    return "HIGH";
  }
  if (
    escalationLevel === "high" ||
    priorityScore >= 75 ||
    flags.includes("high_priority") ||
    flags.includes("overdue") ||
    flags.includes("stuck_in_stage")
  ) {
    return "HIGH";
  }
  if (lead.score >= 70 || priorityScore >= 55 || flags.includes("needs_followup")) {
    return "MEDIUM";
  }
  return "LOW";
}

function suggestNextStep(lead: LeadRecord, escalationLevel: EscalationLevel, flags: LeadFlag[]) {
  if (escalationLevel === "critical" && lead.dealStage === "proposal_sent") {
    return "Call today, push for a decision date, and force the proposal into negotiation or close.";
  }
  if (escalationLevel === "critical" && lead.dealStage === "replied") {
    return "Call now and convert the reply into a booked meeting before momentum drops.";
  }
  if (lead.followUpCount >= 3 && lead.dealStage === "contacted") {
    return "Run a no-reply recovery touch now, switch channel, and ask one direct qualifying question.";
  }
  if (flags.includes("needs_followup")) {
    return "Send the follow-up now and give the lead one clear next step to respond to.";
  }
  if (lead.dealStage === "meeting_scheduled" && !lead.proposalSentAt) {
    return "Complete the meeting, capture pain points, and prep proposal scope immediately.";
  }
  if ((lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") && !lead.closedAt) {
    return "Drive decision momentum with objection handling and a concrete close date.";
  }
  if (lead.dealStage === "replied") {
    return "Book the meeting while the reply is still warm.";
  }
  if (lead.dealStage === "new") {
    return "Send the first outbound message immediately.";
  }
  return lead.nextAction || "Set a concrete next action and deadline.";
}

function buildStuckReason(lead: LeadRecord, stageAgeHours: number) {
  if (lead.dealStage === "contacted") {
    return `No movement after ${Math.round(stageAgeHours)} hours in contacted stage. Consider a channel switch or sharper offer angle.`;
  }
  if (lead.dealStage === "meeting_scheduled") {
    return `Meeting stage has been open for ${Math.round(stageAgeHours)} hours without a proposal path.`;
  }
  if (lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") {
    return `Commercial stage is stalled after ${Math.round(stageAgeHours)} hours. Push for decision, objection handling, or close date.`;
  }
  return `Lead has been stuck in ${lead.dealStage} for ${Math.round(stageAgeHours)} hours.`;
}

function deriveEscalationLevel(
  lead: LeadRecord,
  followUpDueAt: string,
  nextActionDueAt: string,
  stuckReason: string
): EscalationLevel {
  const highValue = Math.max(lead.dealValue, lead.expectedValue, lead.pipelineValue) >= 10000;
  const overdueFollowUp = Boolean(followUpDueAt) && new Date(followUpDueAt) <= new Date();
  const proposalIdleHours = hoursSince(lead.lastContactedAt || lead.proposalSentAt || lead.stageEnteredAt || lead.updatedAt);

  if ((overdueFollowUp && highValue) || (lead.dealStage === "proposal_sent" && proposalIdleHours > stageThresholdHours.proposal_sent)) {
    return "critical";
  }

  if (lead.dealStage === "replied" && isWithinHours(nextActionDueAt, 0.5)) {
    return "critical";
  }

  if (
    (lead.dealStage === "new" && minutesSince(lead.createdAt) > NEW_LEAD_SLA_MINUTES) ||
    Boolean(stuckReason)
  ) {
    return "high";
  }

  if (isWithinHours(followUpDueAt, 12) || isWithinHours(nextActionDueAt, 12)) {
    return "attention";
  }

  return "normal";
}

function computePriorityScore(
  lead: LeadRecord,
  inputs: {
    stageAgeHours: number;
    lastContactHours: number;
    maxDealValue: number;
    escalationLevel: EscalationLevel;
    flags: LeadFlag[];
  }
) {
  const stageScore = normalizeStageScore(lead.dealStage);
  const recencyScore = normalizeRecencyScore(lead, inputs.lastContactHours);
  const engagementScore = normalizeEngagementScore(lead);
  const fitScore = normalizeFitScore(lead);
  const decisionMakerScore = normalizeDecisionMakerScore(lead);
  const dealValueScore = clamp(Math.max(lead.dealValue, lead.expectedValue, lead.pipelineValue) / inputs.maxDealValue, 0, 1);
  const meetingInterestScore = normalizeMeetingInterestScore(lead);
  const urgencyScore = normalizeUrgencyScore(inputs.escalationLevel, inputs.flags, inputs.stageAgeHours);
  const weighted =
    engagementScore * 0.2 +
    recencyScore * 0.12 +
    fitScore * 0.16 +
    urgencyScore * 0.16 +
    decisionMakerScore * 0.1 +
    dealValueScore * 0.1 +
    meetingInterestScore * 0.08 +
    stageScore * 0.08;
  const score = Math.round(weighted * 100);

  if (inputs.escalationLevel === "critical") {
    return Math.max(85, score);
  }

  return clamp(score, 0, 100);
}

function buildDealNarrative(
  lead: LeadRecord,
  inputs: {
    stageAgeHours: number;
    lastContactHours: number;
    escalationLevel: EscalationLevel;
    stuckReason: string;
    recommendedNextStep: string;
  }
) {
  const touchCount = lead.outboundCount + lead.followUpCount;
  const lastTouch = lead.lastContactedAt ? `${formatAge(inputs.lastContactHours)} since last contact` : "no contact yet";
  const isHighValue = Math.max(lead.dealValue, lead.expectedValue, lead.pipelineValue) >= 10000;

  if (lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") {
    return `${isHighValue ? "High-value" : "Active"} deal in ${humanizeStage(lead.dealStage)} — ${lastTouch}.`;
  }

  if (lead.dealStage === "meeting_scheduled" && !lead.proposalSentAt) {
    return `Meeting completed path is open, proposal still pending after ${formatAge(inputs.stageAgeHours)}.`;
  }

  if (inputs.stuckReason) {
    return `${isHighValue ? "High-value" : "Active"} deal stuck in ${humanizeStage(lead.dealStage)} for ${formatAge(inputs.stageAgeHours)}.`;
  }

  if (lead.dealStage === "contacted" || lead.dealStage === "replied") {
    return `Contacted ${Math.max(touchCount, 1)} times, ${lastTouch} — follow-up needed.`;
  }

  if (lead.dealStage === "new") {
    return `New lead with ${lead.website ? "website signal" : "limited signal"} — first contact is due now.`;
  }

  if (lead.dealStage === "won") {
    return `Closed-won deal worth $${Math.round(lead.dealValue).toLocaleString("en-US")}.`;
  }

  if (lead.dealStage === "lost") {
    return `Closed-lost after ${touchCount} touches.`;
  }

  return `${humanizeStage(lead.dealStage)} deal — ${inputs.recommendedNextStep}`;
}

function normalizeStageScore(stage: DealStage) {
  switch (stage) {
    case "new":
      return 0.2;
    case "contacted":
      return 0.35;
    case "replied":
      return 0.6;
    case "meeting_scheduled":
      return 0.75;
    case "proposal_sent":
      return 0.92;
    case "negotiation":
      return 1;
    case "won":
      return 0.15;
    case "lost":
      return 0.05;
  }
}

function normalizeRecencyScore(lead: LeadRecord, lastContactHours: number) {
  if (lead.dealStage === "new") {
    return clamp(minutesSince(lead.createdAt) / NEW_LEAD_SLA_MINUTES, 0, 1);
  }

  if (!lead.lastContactedAt) {
    return 0.95;
  }

  return clamp(lastContactHours / 48, 0, 1);
}

function normalizeEngagementScore(lead: LeadRecord) {
  let score = 0;
  if (lead.outboundCount > 0) score += 0.2;
  if (lead.followUpCount > 0) score += 0.15;
  if (lead.dealStage === "contacted") score += 0.1;
  if (lead.dealStage === "replied") score += 0.2;
  if (lead.dealStage === "meeting_scheduled") score += 0.25;
  if (lead.dealStage === "proposal_sent" || lead.dealStage === "negotiation") score += 0.35;
  return clamp(score, 0, 1);
}

function normalizeFitScore(lead: LeadRecord) {
  let score = 0.25;
  if (lead.intelligence?.websiteQualityScore) {
    score += clamp(lead.intelligence.websiteQualityScore / 100, 0, 0.25);
  }
  if (lead.intelligence?.needs.length) {
    score += clamp(lead.intelligence.needs.length / 5, 0, 0.2);
  }
  if (lead.intelligence?.growthSignals.length) {
    score += clamp(lead.intelligence.growthSignals.length / 4, 0, 0.15);
  }
  if (lead.signalSummary) {
    score += 0.1;
  }
  if (lead.suggestedSolution?.priceRange || lead.expectedValue > 0) {
    score += 0.15;
  }
  return clamp(score, 0, 1);
}

function normalizeDecisionMakerScore(lead: LeadRecord) {
  const role = `${lead.role} ${lead.contactPath}`.toLowerCase();
  if (/founder|owner|ceo|coo|director|head|manager/.test(role)) {
    return 1;
  }
  if (/lead|marketing|sales|operations/.test(role)) {
    return 0.7;
  }
  if (lead.contactName || lead.email || lead.phone) {
    return 0.45;
  }
  return 0.2;
}

function normalizeMeetingInterestScore(lead: LeadRecord) {
  if (lead.dealStage === "meeting_scheduled") return 1;
  if (lead.dealStage === "replied") return 0.8;
  if (lead.outreachHistory.some((item) => item.status === "replied")) return 0.75;
  if (lead.proposalSentAt) return 0.7;
  return lead.followUpCount > 0 ? 0.35 : 0.15;
}

function normalizeUrgencyScore(escalationLevel: EscalationLevel, flags: LeadFlag[], stageAgeHours: number) {
  let score = 0.1;
  if (flags.includes("needs_followup")) score += 0.25;
  if (flags.includes("overdue")) score += 0.25;
  if (flags.includes("stuck_in_stage")) score += 0.2;
  if (flags.includes("at_risk")) score += 0.1;
  score += clamp(stageAgeHours / 120, 0, 0.15);

  if (escalationLevel === "critical") return 1;
  if (escalationLevel === "high") return clamp(Math.max(score, 0.8), 0, 1);
  if (escalationLevel === "attention") return clamp(Math.max(score, 0.55), 0, 1);
  return clamp(score, 0, 1);
}

function addHours(value: string, hours: number) {
  const base = new Date(value || new Date().toISOString());
  base.setHours(base.getHours() + hours);
  return base.toISOString();
}

function addDays(value: string, days: number) {
  const base = new Date(value || new Date().toISOString());
  base.setDate(base.getDate() + days);
  return base.toISOString();
}

function hoursSince(value: string) {
  if (!value) return 0;
  return (Date.now() - new Date(value).getTime()) / (1000 * 60 * 60);
}

function minutesSince(value: string) {
  if (!value) return 0;
  return (Date.now() - new Date(value).getTime()) / (1000 * 60);
}

function isWithinHours(value: string, hours: number) {
  if (!value) {
    return false;
  }

  const diff = new Date(value).getTime() - Date.now();
  return diff > 0 && diff <= hours * 60 * 60 * 1000;
}

function sameFlags(a: LeadFlag[], b: LeadFlag[]) {
  if (a.length !== b.length) {
    return false;
  }

  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((value, index) => value === right[index]);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function humanizeStage(stage: DealStage) {
  return stage.replaceAll("_", " ");
}

function formatAge(hours: number) {
  if (hours < 24) {
    return `${Math.max(1, Math.round(hours))}h`;
  }

  return `${Math.max(1, Math.round(hours / 24))}d`;
}

function isClosed(stage: DealStage) {
  return stage === "won" || stage === "lost";
}
