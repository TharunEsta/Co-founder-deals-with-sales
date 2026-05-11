import { randomUUID } from "node:crypto";
import { getDatabase } from "../db/client.js";
import type { CsvImportResult, DealStage, LeadFlag, LeadInput, LeadRecord, LeadStatus, UpdateLeadInput } from "../../shared/models.js";
import { addLeadRow, initSheet, updateLeadRow } from "./sheet-service.js";
import { getLeadRecordById } from "./lead-records.js";

let sheetReadyPromise: Promise<unknown> | null = null;

export async function createLead(input: LeadInput): Promise<LeadRecord> {
  const db = getDatabase();
  const companyId = randomUUID();
  const leadId = randomUUID();

  const transaction = db.transaction(() => {
    db.prepare(
      `
      INSERT INTO companies (id, name, niche, website, city, country, source, company_size)
      VALUES (@id, @name, @niche, @website, @city, @country, @source, NULL)
      `
    ).run({
      id: companyId,
      name: input.companyName,
      niche: input.niche,
      website: input.website,
      city: input.city,
      country: input.country,
      source: input.source ?? "manual",
    });

    db.prepare(
      `
      INSERT INTO leads (
        id, company_id, owner_id, name, role, email, phone, contact_path, score, priority, priority_score, escalation_level, deal_narrative, flags_json, status, deal_stage,
        expected_value, deal_value, win_probability, pipeline_value, follow_up_due_date, follow_up_due_at, last_contacted_at,
        stage_entered_at, meeting_scheduled_at, proposal_sent_at, closed_at, follow_up_count, outbound_count, stuck_reason,
        recommended_next_step, primary_channel, next_action, next_action_due_at, founder_notes, pitch_angle,
        pitch_text, why_relevant, signal_summary
      ) VALUES (
        @id, @companyId, @ownerId, @name, @role, @email, @phone, @contactPath, @score, @priority, @priorityScore, @escalationLevel, @dealNarrative, @flagsJson, @status, @dealStage,
        @expectedValue, @dealValue, @winProbability, @pipelineValue, @followUpDueDate, @followUpDueAt, NULL,
        @stageEnteredAt, @meetingScheduledAt, @proposalSentAt, @closedAt, @followUpCount, @outboundCount, @stuckReason,
        @recommendedNextStep, '', @nextAction, @nextActionDueAt, @founderNotes, @pitchAngle,
        @pitchText, @whyRelevant, @signalSummary
      )
      `
    ).run({
      id: leadId,
      companyId,
      ownerId: input.ownerId,
      name: input.contactName,
      role: input.role,
      email: input.email,
      phone: input.phone,
      contactPath: input.contactPath,
      score: input.score,
      priority: input.priority,
      priorityScore: input.priorityScore,
      escalationLevel: input.escalationLevel,
      dealNarrative: input.dealNarrative,
      flagsJson: JSON.stringify(input.flags),
      status: input.status,
      dealStage: input.dealStage,
      expectedValue: input.expectedValue,
      dealValue: input.dealValue || input.expectedValue,
      winProbability: input.winProbability,
      pipelineValue: input.pipelineValue,
      followUpDueDate: input.followUpDueDate || null,
      followUpDueAt: input.followUpDueAt || null,
      stageEnteredAt: input.stageEnteredAt || new Date().toISOString(),
      meetingScheduledAt: input.meetingScheduledAt || null,
      proposalSentAt: input.proposalSentAt || null,
      closedAt: input.closedAt || null,
      followUpCount: input.followUpCount,
      outboundCount: input.outboundCount,
      stuckReason: input.stuckReason || null,
      recommendedNextStep: input.recommendedNextStep || null,
      nextAction: input.nextAction,
      nextActionDueAt: input.nextActionDueAt || null,
      founderNotes: input.founderNotes,
      pitchAngle: input.pitchAngle,
      pitchText: input.pitchText,
      whyRelevant: input.whyRelevant,
      signalSummary: input.signalSummary,
    });

    syncFollowUpTask(leadId, input.companyName, input.followUpDueDate, input.nextAction, input.status);
  });

  transaction();

  const lead = getLeadById(leadId);
  await syncLeadWorkbook("add", lead);
  return lead;
}

export async function updateLead(input: UpdateLeadInput): Promise<LeadRecord> {
  const db = getDatabase();

  const transaction = db.transaction(() => {
    db.prepare(
      `
      UPDATE companies
      SET name = @name,
          niche = @niche,
          website = @website,
          city = @city,
          country = @country,
          source = @source,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
      `
    ).run({
      id: input.companyId,
      name: input.companyName,
      niche: input.niche,
      website: input.website,
      city: input.city,
      country: input.country,
      source: input.source ?? "manual",
    });

    db.prepare(
      `
      UPDATE leads
      SET owner_id = @ownerId,
          name = @name,
          role = @role,
          email = @email,
          phone = @phone,
          contact_path = @contactPath,
          score = @score,
          priority = @priority,
          priority_score = @priorityScore,
          escalation_level = @escalationLevel,
          deal_narrative = @dealNarrative,
          flags_json = @flagsJson,
          status = @status,
          deal_stage = @dealStage,
          expected_value = @expectedValue,
          deal_value = @dealValue,
          win_probability = @winProbability,
          pipeline_value = @pipelineValue,
          follow_up_due_date = @followUpDueDate,
          follow_up_due_at = @followUpDueAt,
          stage_entered_at = @stageEnteredAt,
          meeting_scheduled_at = @meetingScheduledAt,
          proposal_sent_at = @proposalSentAt,
          closed_at = @closedAt,
          follow_up_count = @followUpCount,
          outbound_count = @outboundCount,
          stuck_reason = @stuckReason,
          recommended_next_step = @recommendedNextStep,
          next_action = @nextAction,
          next_action_due_at = @nextActionDueAt,
          founder_notes = @founderNotes,
          pitch_angle = @pitchAngle,
          pitch_text = @pitchText,
          why_relevant = @whyRelevant,
          signal_summary = @signalSummary,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
      `
    ).run({
      id: input.id,
      ownerId: input.ownerId,
      name: input.contactName,
      role: input.role,
      email: input.email,
      phone: input.phone,
      contactPath: input.contactPath,
      score: input.score,
      priority: input.priority,
      priorityScore: input.priorityScore,
      escalationLevel: input.escalationLevel,
      dealNarrative: input.dealNarrative,
      flagsJson: JSON.stringify(input.flags),
      status: input.status,
      dealStage: input.dealStage,
      expectedValue: input.expectedValue,
      dealValue: input.dealValue || input.expectedValue,
      winProbability: input.winProbability,
      pipelineValue: input.pipelineValue,
      followUpDueDate: input.followUpDueDate || null,
      followUpDueAt: input.followUpDueAt || null,
      stageEnteredAt: input.stageEnteredAt || new Date().toISOString(),
      meetingScheduledAt: input.meetingScheduledAt || null,
      proposalSentAt: input.proposalSentAt || null,
      closedAt: input.closedAt || null,
      followUpCount: input.followUpCount,
      outboundCount: input.outboundCount,
      stuckReason: input.stuckReason || null,
      recommendedNextStep: input.recommendedNextStep || null,
      nextAction: input.nextAction,
      nextActionDueAt: input.nextActionDueAt || null,
      founderNotes: input.founderNotes,
      pitchAngle: input.pitchAngle,
      pitchText: input.pitchText,
      whyRelevant: input.whyRelevant,
      signalSummary: input.signalSummary,
    });

    syncFollowUpTask(input.id, input.companyName, input.followUpDueDate, input.nextAction, input.status);
  });

  transaction();

  const lead = getLeadById(input.id);
  await syncLeadWorkbook("update", lead);
  return lead;
}

export function deleteLead(leadId: string) {
  const db = getDatabase();
  const company = db
    .prepare("SELECT company_id FROM leads WHERE id = ?")
    .get(leadId) as { company_id: string } | undefined;

  if (!company) {
    return;
  }

  const transaction = db.transaction(() => {
    db.prepare("DELETE FROM tasks WHERE linked_entity_type = 'lead' AND linked_entity_id = ?").run(leadId);
    db.prepare("DELETE FROM outreach_messages WHERE lead_id = ?").run(leadId);
    db.prepare("DELETE FROM lead_research WHERE lead_id = ?").run(leadId);
    db.prepare("DELETE FROM leads WHERE id = ?").run(leadId);

    const remaining = db
      .prepare("SELECT COUNT(*) as count FROM leads WHERE company_id = ?")
      .get(company.company_id) as { count: number };

    if (remaining.count === 0) {
      db.prepare("DELETE FROM companies WHERE id = ?").run(company.company_id);
    }
  });

  transaction();
}

export async function importLeadsCsv(csvContent: string): Promise<CsvImportResult> {
  const rows = parseCsv(csvContent);
  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;

  for (const [index, row] of rows.entries()) {
    if (!row.companyName || !row.contactName) {
      skipped += 1;
      errors.push(`Row ${index + 2}: companyName and contactName are required.`);
      continue;
    }

    try {
      await createLead({
        companyName: row.companyName,
        source: row.source ?? "csv",
        contactName: row.contactName,
        role: row.role ?? "",
        email: row.email ?? "",
        phone: row.phone ?? "",
        niche: row.niche ?? "",
        website: row.website ?? "",
        city: row.city ?? "",
        country: row.country ?? "",
        contactPath: row.contactPath ?? "CSV import",
        status: normalizeStatus(row.status),
        score: Number(row.score ?? 70) || 70,
        priority: normalizePriority(row.priority),
        priorityScore: Number(row.priorityScore ?? 0) || 0,
        escalationLevel: normalizeEscalationLevel(row.escalationLevel),
        dealNarrative: row.dealNarrative ?? "",
        dealStage: normalizeDealStage(row.dealStage ?? row.status),
        expectedValue: Number(row.expectedValue ?? row.pipelineValue ?? 0) || 0,
        pipelineValue: Number(row.pipelineValue ?? 0) || 0,
        followUpDueDate: row.followUpDueDate ?? "",
        ownerId: row.ownerId ?? "tharun",
        flags: normalizeFlags(row.flags),
        dealValue: Number(row.dealValue ?? row.expectedValue ?? row.pipelineValue ?? 0) || 0,
        winProbability: Number(row.winProbability ?? 0.15) || 0.15,
        followUpDueAt: row.followUpDueAt ?? "",
        nextAction: row.nextAction ?? "Review and personalize first outreach",
        nextActionDueAt: row.nextActionDueAt ?? "",
        founderNotes: row.founderNotes ?? "",
        pitchAngle: row.pitchAngle ?? "",
        pitchText: row.pitchText ?? "",
        whyRelevant: row.whyRelevant ?? "",
        signalSummary: row.signalSummary ?? "",
        stageEnteredAt: row.stageEnteredAt ?? new Date().toISOString(),
        meetingScheduledAt: row.meetingScheduledAt ?? "",
        proposalSentAt: row.proposalSentAt ?? "",
        closedAt: row.closedAt ?? "",
        followUpCount: Number(row.followUpCount ?? 0) || 0,
        outboundCount: Number(row.outboundCount ?? 0) || 0,
        stuckReason: row.stuckReason ?? "",
        recommendedNextStep: row.recommendedNextStep ?? "",
      });
      imported += 1;
    } catch (error) {
      skipped += 1;
      errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed unexpectedly."}`
      );
    }
  }

  return { imported, skipped, errors };
}

export function getLeadById(leadId: string) {
  return getLeadRecordById(leadId);
}

export async function syncLeadWorkbook(mode: "add" | "update", lead: LeadRecord) {
  await ensureSheetReady();
  const payload = {
    dateAdded: (lead.createdAt || lead.updatedAt).slice(0, 10),
    leadId: lead.id,
    company: lead.companyName,
    name: lead.contactName,
    email: lead.email,
    phone: lead.phone,
    website: lead.website,
    industry: lead.intelligence?.industry || lead.niche,
    mainProblem: lead.intelligence?.mainProblem || lead.signalSummary,
    needs: (lead.intelligence?.needs ?? []).join(", "),
    suggestedSolution: lead.suggestedSolution
      ? `${lead.suggestedSolution.systemName} | ${lead.suggestedSolution.priceRange}`
      : lead.pitchAngle,
    pitchSent: lead.pitchText || lead.latestOutreach?.body || "",
    channel: normalizeWorkbookChannel(lead.primaryChannel || lead.latestOutreach?.channel || ""),
    status: lead.status,
    leadScore: lead.score,
    priority: lead.priority,
    priorityScore: lead.priorityScore,
    escalationLevel: lead.escalationLevel,
    flags: lead.flags.join(", "),
    dealStage: lead.dealStage,
    meetings: lead.meetingScheduledAt,
    followUps: lead.followUpCount,
    outboundCount: lead.outboundCount,
    lastContacted: lead.lastContactedAt,
    followUpDate: lead.followUpDueDate,
    followUpDueAt: lead.followUpDueAt,
    expectedValue: lead.expectedValue,
    winProbability: lead.winProbability,
    closedDate: lead.closedAt,
    nextAction: lead.nextAction,
    nextActionDueAt: lead.nextActionDueAt,
    recommendedNextStep: lead.recommendedNextStep,
    stuckReason: lead.stuckReason,
    dealNarrative: lead.dealNarrative,
    owner: lead.ownerId,
    dealValue: lead.pipelineValue,
    notes: [lead.founderNotes, lead.stuckReason, lead.flags.join(", ")].filter(Boolean).join(" | "),
  };

  if (mode === "add") {
    await addLeadRow(payload);
    return;
  }

  await updateLeadRow(lead.id, payload);
}

export function syncFollowUpTask(
  leadId: string,
  companyName: string,
  dueDate: string,
  notes: string,
  status: string
) {
  const db = getDatabase();
  const existing = db
    .prepare(
      "SELECT id FROM tasks WHERE linked_entity_type = 'lead' AND linked_entity_id = ? AND kind = 'follow-up'"
    )
    .get(leadId) as { id: string } | undefined;

  const taskStatus = status === "won" || status === "lost" ? "done" : dueDate ? "open" : "backlog";

  if (existing) {
    db.prepare(
      `
      UPDATE tasks
      SET title = @title,
          status = @status,
          due_date = @dueDate,
          notes = @notes,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
      `
    ).run({
      id: existing.id,
      title: `Follow up with ${companyName}`,
      status: taskStatus,
      dueDate: dueDate || null,
      notes,
    });
    return;
  }

  db.prepare(
    `
    INSERT INTO tasks (id, title, kind, status, priority, due_date, linked_entity_type, linked_entity_id, notes)
    VALUES (@id, @title, 'follow-up', @status, 'high', @dueDate, 'lead', @leadId, @notes)
    `
  ).run({
    id: randomUUID(),
    title: `Follow up with ${companyName}`,
    status: taskStatus,
    dueDate: dueDate || null,
    leadId,
    notes,
  });
}

async function ensureSheetReady() {
  if (!sheetReadyPromise) {
    sheetReadyPromise = initSheet();
  }
  await sheetReadyPromise;
}

function normalizeWorkbookChannel(channel: string) {
  if (channel === "email") {
    return "Email";
  }
  if (channel === "whatsapp") {
    return "WhatsApp";
  }
  return "";
}

function normalizeStatus(value?: string) {
  const normalized = (value ?? "new").trim().toLowerCase();
  const valid = new Set([
    "new",
    "contacted",
    "replied",
    "meeting-booked",
    "proposal-sent",
    "won",
    "lost",
    "follow-up-later",
  ]);

  return (valid.has(normalized) ? normalized : "new") as LeadInput["status"];
}

export function dealStageToStatus(dealStage: DealStage): LeadStatus {
  switch (dealStage) {
    case "meeting_scheduled":
      return "meeting-booked";
    case "proposal_sent":
    case "negotiation":
      return "proposal-sent";
    default:
      return dealStage;
  }
}

export function statusToDealStage(status: string): DealStage {
  switch (status) {
    case "meeting-booked":
      return "meeting_scheduled";
    case "proposal-sent":
      return "proposal_sent";
    case "contacted":
    case "replied":
    case "won":
    case "lost":
    case "new":
      return status;
    default:
      return "new";
  }
}

function normalizePriority(value?: string): LeadInput["priority"] {
  const normalized = (value ?? "LOW").trim().toUpperCase();
  return normalized === "HIGH" || normalized === "MEDIUM" || normalized === "LOW"
    ? normalized
    : "LOW";
}

function normalizeEscalationLevel(value?: string): LeadInput["escalationLevel"] {
  const normalized = (value ?? "normal").trim().toLowerCase();
  return normalized === "critical" || normalized === "high" || normalized === "attention" || normalized === "normal"
    ? normalized
    : "normal";
}

function normalizeFlags(value?: string): LeadFlag[] {
  if (!value) {
    return [];
  }

  return value
    .split(/[|,]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item): item is LeadFlag =>
      ["needs_followup", "stale_lead", "high_priority", "overdue", "stuck_in_stage", "at_risk"].includes(item)
    );
}

function normalizeDealStage(value?: string): DealStage {
  const normalized = (value ?? "new").trim().toLowerCase();
  if (
    normalized === "new" ||
    normalized === "contacted" ||
    normalized === "replied" ||
    normalized === "meeting_scheduled" ||
    normalized === "proposal_sent" ||
    normalized === "negotiation" ||
    normalized === "won" ||
    normalized === "lost"
  ) {
    return normalized;
  }

  return statusToDealStage(normalized);
}

function parseCsv(csvContent: string) {
  const lines = tokenizeCsv(csvContent.trim());

  if (lines.length === 0) {
    return [];
  }

  const [header, ...rows] = lines;
  const keys = header.map((column) => column.trim());

  return rows
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map<Record<string, string>>((row) => {
      const record: Record<string, string> = {};
      keys.forEach((key, index) => {
        record[key] = row[index]?.trim() ?? "";
      });
      return record;
    });
}

function tokenizeCsv(input: string) {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        currentCell += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentCell);
      currentCell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
      continue;
    }

    currentCell += char;
  }

  currentRow.push(currentCell);
  rows.push(currentRow);
  return rows;
}
