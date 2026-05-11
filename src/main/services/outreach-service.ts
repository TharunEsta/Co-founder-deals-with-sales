import { randomUUID } from "node:crypto";
import { getDatabase } from "../db/client.js";
import type {
  DealStage,
  ExecutionResult,
  LeadExecutionInput,
  LeadFollowUpInput,
  LeadRecord,
  LeadReplyInput,
  LeadStageUpdateInput,
  LeadStatus,
  OutreachDraft,
  OutreachGenerationInput,
  OutreachStatusUpdateInput,
} from "../../shared/models.js";
import { buildFollowUpCopy } from "./growth-engine/followup-engine.js";
import { openGmailDraft, openWhatsApp } from "./growth-engine/execution-engine.js";
import { buildHumanPitch } from "./growth-engine/pitch-engine.js";
import { getFounderMemoryOverview } from "./founder-memory-service.js";
import { dealStageToStatus, getLeadById, syncFollowUpTask, syncLeadWorkbook } from "./lead-service.js";

const FOLLOW_UP_CADENCE_DAYS = [0, 2, 3, 7] as const;

export async function generateOutreach(input: OutreachGenerationInput): Promise<OutreachDraft> {
  const founder = getFounderOrThrow();
  const lead = getLeadById(input.leadId);
  const draftContent =
    input.channel === "linkedin"
      ? buildLinkedInDraft(lead)
      : buildHumanPitch(founder, lead, input.channel === "whatsapp" ? "whatsapp" : "email");

  return insertDraft(lead.id, input.channel, draftContent.subject, draftContent.body, draftContent.personalizationSummary);
}

export async function generateLeadPitch(
  leadId: string,
  channel: "email" | "whatsapp"
): Promise<OutreachDraft> {
  const founder = getFounderOrThrow();
  const lead = getLeadById(leadId);
  const draftContent = buildHumanPitch(founder, lead, channel);
  const draft = insertDraft(lead.id, channel, draftContent.subject, draftContent.body, draftContent.personalizationSummary);
  await persistLeadCommunicationState(lead.id, {
    pitchText: draft.body,
    primaryChannel: channel,
    pitchAngle: lead.suggestedSolution?.systemName || lead.pitchAngle,
    dealStage: lead.dealStage,
  });
  return draft;
}

export async function generateLeadFollowUp(input: LeadFollowUpInput): Promise<OutreachDraft> {
  const founder = getFounderOrThrow();
  const lead = getLeadById(input.leadId);
  const channel = input.channel ?? ((lead.primaryChannel || "email") as "email" | "whatsapp");
  const followUp = buildFollowUpCopy(founder, lead, channel);
  const draft = insertDraft(lead.id, channel, followUp.subject, followUp.body, "Timed follow-up based on last contact date.");
  const nextFollowUpDueAt = nextCadenceDueAt(new Date().toISOString(), lead.followUpCount + 1);
  await persistLeadCommunicationState(lead.id, {
    pitchText: followUp.body,
    followUpDueDate: nextFollowUpDueAt.slice(0, 10),
    followUpDueAt: nextFollowUpDueAt,
    nextAction: `Send ${channel} follow-up`,
    dealStage: lead.dealStage,
  });
  return draft;
}

export async function executeLeadMessage(input: LeadExecutionInput): Promise<ExecutionResult> {
  const lead = getLeadById(input.leadId);
  const draft = input.outreachId ? getDraftById(input.outreachId) : await generateLeadPitch(input.leadId, input.channel);
  const isFollowUpMessage = draft.body.toLowerCase().includes("follow");

  const targetUrl =
    input.channel === "email"
      ? await openGmailDraft(lead.email, draft)
      : await openWhatsApp(assertWhatsAppPhone(lead.phone), draft);

  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  await updateOutreachStatus({ outreachId: draft.id, status: "sent" });
  const updatedLead = await persistLeadCommunicationState(lead.id, {
    status: "contacted",
    dealStage: lead.dealStage === "new" ? "contacted" : lead.dealStage,
    primaryChannel: input.channel,
    lastContactedAt: nowIso,
    followUpDueDate: nextCadenceDueAt(nowIso, isFollowUpMessage ? lead.followUpCount + 1 : lead.followUpCount).slice(0, 10),
    followUpDueAt: nextCadenceDueAt(nowIso, isFollowUpMessage ? lead.followUpCount + 1 : lead.followUpCount),
    nextAction: isFollowUpMessage ? "Wait for reply or prepare the next scheduled touch" : "Wait for reply or send follow-up 1 on Day 2",
    pitchText: draft.body,
    nextActionDueAt: nextCadenceDueAt(nowIso, isFollowUpMessage ? lead.followUpCount + 1 : lead.followUpCount),
    incrementOutboundCount: true,
    incrementFollowUpCount: isFollowUpMessage,
  });

  return {
    lead: updatedLead,
    draft: getDraftById(draft.id),
    targetUrl,
  };
}

export async function markLeadReplied(input: LeadReplyInput): Promise<LeadRecord> {
  const lead = getLeadById(input.leadId);
  const repliedDraft = lead.outreachHistory.find((item) => item.status === "sent") ?? lead.latestOutreach;

  if (repliedDraft) {
    await updateOutreachStatus({ outreachId: repliedDraft.id, status: "replied" });
  }

  return persistLeadCommunicationState(lead.id, {
    status: "replied",
    dealStage: "replied",
    nextAction: "Reply fast, book the meeting, and qualify buying urgency",
    nextActionDueAt: addHoursIso(new Date().toISOString(), 12),
    followUpDueAt: addHoursIso(new Date().toISOString(), 12),
    followUpDueDate: addHoursIso(new Date().toISOString(), 12).slice(0, 10),
  });
}

export async function updateLeadStage(input: LeadStageUpdateInput): Promise<LeadRecord> {
  const lead = getLeadById(input.leadId);
  const nextAction = input.nextAction || defaultNextAction(input.dealStage, lead);
  return persistLeadCommunicationState(lead.id, {
    status: dealStageToStatus(input.dealStage),
    dealStage: input.dealStage,
    nextAction,
    founderNotes: input.founderNotes,
    nextActionDueAt: input.nextActionDueAt || defaultNextActionDueAtForStage(input.dealStage),
    followUpDueAt: defaultFollowUpDueAtForStage(input.dealStage),
    followUpDueDate: defaultFollowUpDueAtForStage(input.dealStage)?.slice(0, 10) ?? "",
  });
}

export async function updateOutreachStatus(input: OutreachStatusUpdateInput): Promise<LeadRecord> {
  const db = getDatabase();
  const existing = db
    .prepare("SELECT lead_id FROM outreach_messages WHERE id = ?")
    .get(input.outreachId) as { lead_id: string } | undefined;

  if (!existing) {
    throw new Error("Outreach record not found.");
  }

  db.prepare(
    `
    UPDATE outreach_messages
    SET status = @status,
        approved_by_user = CASE WHEN @status IN ('approved', 'sent', 'replied') THEN 1 ELSE approved_by_user END,
        sent_at = CASE WHEN @status = 'sent' THEN CURRENT_TIMESTAMP ELSE sent_at END
    WHERE id = @id
    `
  ).run({
    id: input.outreachId,
    status: input.status,
  });

  db.prepare(
    `
    INSERT INTO activity_events (id, entity_type, entity_id, event_type, payload_json)
    VALUES (@id, 'outreach', @entityId, 'status-updated', @payloadJson)
    `
  ).run({
    id: randomUUID(),
    entityId: input.outreachId,
    payloadJson: JSON.stringify({ status: input.status }),
  });

  return getLeadById(existing.lead_id);
}

function insertDraft(
  leadId: string,
  channel: OutreachDraft["channel"],
  subject: string,
  body: string,
  personalizationSummary: string
) {
  const db = getDatabase();
  const outreachId = randomUUID();

  db.prepare(
    `
    INSERT INTO outreach_messages (
      id, lead_id, channel, subject, body, status, approved_by_user, personalization_summary, sent_at
    ) VALUES (
      @id, @leadId, @channel, @subject, @body, 'draft', 0, @personalizationSummary, NULL
    )
    `
  ).run({
    id: outreachId,
    leadId,
    channel,
    subject,
    body,
    personalizationSummary,
  });

  db.prepare(
    `
    INSERT INTO activity_events (id, entity_type, entity_id, event_type, payload_json)
    VALUES (@id, 'outreach', @entityId, 'generated', @payloadJson)
    `
  ).run({
    id: randomUUID(),
    entityId: outreachId,
    payloadJson: JSON.stringify({ generator: "fallback", channel }),
  });

  return getDraftById(outreachId);
}

async function persistLeadCommunicationState(
  leadId: string,
  updates: {
    status?: LeadStatus;
    primaryChannel?: "email" | "whatsapp";
    lastContactedAt?: string;
    followUpDueDate?: string;
    nextAction?: string;
    nextActionDueAt?: string;
    pitchText?: string;
    pitchAngle?: string;
    dealStage?: DealStage;
    founderNotes?: string;
    incrementFollowUpCount?: boolean;
    incrementOutboundCount?: boolean;
    followUpDueAt?: string;
  }
) {
  const db = getDatabase();
  const lead = getLeadById(leadId);
  const nowIso = new Date().toISOString();
  const dateOnly = nowIso.slice(0, 10);
  const stage = updates.dealStage ?? lead.dealStage;
  const stageEnteredAt = stage !== lead.dealStage ? nowIso : lead.stageEnteredAt;
  const meetingScheduledAt =
    stage === "meeting_scheduled" ? lead.meetingScheduledAt || nowIso : stage === lead.dealStage ? lead.meetingScheduledAt : "";
  const proposalSentAt =
    stage === "proposal_sent" || stage === "negotiation" || stage === "won"
      ? lead.proposalSentAt || nowIso
      : stage === lead.dealStage
        ? lead.proposalSentAt
        : "";
  const closedAt =
    stage === "won" || stage === "lost" ? lead.closedAt || nowIso : stage === lead.dealStage ? lead.closedAt : "";

  db.prepare(
    `
    UPDATE leads
    SET status = COALESCE(@status, status),
        deal_stage = COALESCE(@dealStage, deal_stage),
        primary_channel = COALESCE(@primaryChannel, primary_channel),
        last_contacted_at = COALESCE(@lastContactedAt, last_contacted_at),
        follow_up_due_at = COALESCE(@followUpDueAt, follow_up_due_at),
        stage_entered_at = COALESCE(@stageEnteredAt, stage_entered_at),
        meeting_scheduled_at = CASE WHEN @meetingScheduledAt = '__KEEP__' THEN meeting_scheduled_at ELSE @meetingScheduledAt END,
        proposal_sent_at = CASE WHEN @proposalSentAt = '__KEEP__' THEN proposal_sent_at ELSE @proposalSentAt END,
        closed_at = CASE WHEN @closedAt = '__KEEP__' THEN closed_at ELSE @closedAt END,
        follow_up_count = follow_up_count + @followUpCountDelta,
        outbound_count = outbound_count + @outboundCountDelta,
        follow_up_due_date = COALESCE(@followUpDueDate, follow_up_due_date),
        next_action = COALESCE(@nextAction, next_action),
        next_action_due_at = COALESCE(@nextActionDueAt, next_action_due_at),
        founder_notes = COALESCE(@founderNotes, founder_notes),
        pitch_text = COALESCE(@pitchText, pitch_text),
        pitch_angle = COALESCE(@pitchAngle, pitch_angle),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
    `
  ).run({
    id: leadId,
    status: updates.status ?? null,
    dealStage: updates.dealStage ?? null,
    primaryChannel: updates.primaryChannel ?? null,
    lastContactedAt: updates.lastContactedAt ?? (updates.incrementFollowUpCount ? nowIso : null),
    followUpDueAt: updates.followUpDueAt ?? null,
    stageEnteredAt: stageEnteredAt ?? null,
    meetingScheduledAt: stage !== lead.dealStage ? meetingScheduledAt || null : "__KEEP__",
    proposalSentAt: stage !== lead.dealStage ? proposalSentAt || null : "__KEEP__",
    closedAt: stage !== lead.dealStage ? closedAt || null : "__KEEP__",
    followUpCountDelta: updates.incrementFollowUpCount ? 1 : 0,
    outboundCountDelta: updates.incrementOutboundCount ? 1 : 0,
    followUpDueDate: updates.followUpDueDate ?? null,
    nextAction: updates.nextAction ?? null,
    nextActionDueAt: updates.nextActionDueAt ?? null,
    founderNotes: updates.founderNotes ?? null,
    pitchText: updates.pitchText ?? null,
    pitchAngle: updates.pitchAngle ?? null,
  });

  const refreshed = getLeadById(leadId);
  syncFollowUpTask(
    refreshed.id,
    refreshed.companyName,
    refreshed.followUpDueDate,
    refreshed.nextAction,
    refreshed.status
  );
  await syncLeadWorkbook("update", refreshed);

  const normalizedStatus = updates.status ?? lead.status;
  if (normalizedStatus === "contacted" || normalizedStatus === "proposal-sent") {
    await updateLeadWorkbookFromOutreach(refreshed);
  }

  return refreshed;
}

async function updateLeadWorkbookFromOutreach(lead: LeadRecord) {
  await syncLeadWorkbook("update", lead);
}

function getDraftById(outreachId: string) {
  const lead = getLeadById(
    (
      getDatabase().prepare("SELECT lead_id FROM outreach_messages WHERE id = ?").get(outreachId) as
        | { lead_id: string }
        | undefined
    )?.lead_id ?? ""
  );
  const draft = lead.outreachHistory.find((item) => item.id === outreachId);

  if (!draft) {
    throw new Error("Draft not found.");
  }

  return draft;
}

function buildLinkedInDraft(lead: LeadRecord) {
  const problem = lead.intelligence?.mainProblem || lead.signalSummary || "conversion friction";
  const solution = lead.suggestedSolution?.systemName || "a Revanta automation system";

  return {
    subject: `Idea for ${lead.companyName}`,
    body: `Hi ${lead.contactName || lead.companyName}, took a quick look at ${lead.companyName}. It feels like ${problem} may be slowing revenue. We usually fix that with ${solution}. Open to a short conversation? - Tharun`,
    personalizationSummary: `Short-form LinkedIn note tied to ${problem}.`,
  };
}

function defaultNextAction(stage: DealStage, lead: LeadRecord) {
  switch (stage) {
    case "meeting_scheduled":
      return "Confirm the meeting, prep pain-point questions, and drive to proposal scope";
    case "proposal_sent":
      return "Follow up on the proposal, handle objections, and lock a decision date";
    case "negotiation":
      return "Handle objections and move toward signed agreement";
    case "won":
      return "Start onboarding and define delivery milestones";
    case "lost":
      return "Capture loss reason and decide if reactivation is possible";
    case "replied":
      return "Push for a meeting while interest is fresh";
    case "contacted":
      return "Wait for reply or prepare the next follow-up";
    default:
      return lead.nextAction || "Set next action";
  }
}

function defaultNextActionDueAtForStage(stage: DealStage) {
  const now = new Date().toISOString();
  switch (stage) {
    case "replied":
      return addHoursIso(now, 12);
    case "meeting_scheduled":
      return addHoursIso(now, 24);
    case "proposal_sent":
    case "negotiation":
      return addHoursIso(now, 48);
    case "won":
    case "lost":
      return "";
    default:
      return addHoursIso(now, 24);
  }
}

function defaultFollowUpDueAtForStage(stage: DealStage) {
  const now = new Date().toISOString();
  switch (stage) {
    case "replied":
      return addHoursIso(now, 12);
    case "meeting_scheduled":
      return addHoursIso(now, 24);
    case "proposal_sent":
    case "negotiation":
      return addHoursIso(now, 48);
    case "won":
    case "lost":
      return "";
    default:
      return addHoursIso(now, 48);
  }
}

function getFounderOrThrow() {
  const founder = getFounderMemoryOverview();
  if (!founder) {
    throw new Error("Founder profile is not available.");
  }
  return founder;
}

function addDays(dateValue: string, days: number) {
  const base = new Date(`${dateValue}T00:00:00`);
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function addDaysIso(dateValue: string, days: number) {
  const base = new Date(dateValue);
  base.setDate(base.getDate() + days);
  return base.toISOString();
}

function addHoursIso(dateValue: string, hours: number) {
  const base = new Date(dateValue);
  base.setHours(base.getHours() + hours);
  return base.toISOString();
}

function nextCadenceDueAt(dateValue: string, followUpCount: number) {
  const days = FOLLOW_UP_CADENCE_DAYS[Math.min(followUpCount + 1, FOLLOW_UP_CADENCE_DAYS.length - 1)];
  return addDaysIso(dateValue, days);
}

function assertWhatsAppPhone(phone: string) {
  if (!phone.trim()) {
    throw new Error("This lead needs a phone number before opening a WhatsApp draft.");
  }

  return phone;
}
