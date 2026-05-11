import { getDatabase } from "../db/client.js";
import type {
  EscalationLevel,
  LeadIntelligence,
  LeadFlag,
  LeadPotential,
  LeadRecord,
  LeadTemperature,
  OpportunityType,
  OutreachDraft,
  SolutionRecommendation,
} from "../../shared/models.js";

type LeadRow = {
  id: string;
  company_id: string;
  owner_id: string;
  company_name: string;
  niche: string | null;
  website: string | null;
  city: string | null;
  country: string | null;
  source: string | null;
  name: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  contact_path: string;
  score: number;
  priority: string;
  priority_score: number;
  escalation_level: string;
  deal_narrative: string | null;
  flags_json: string | null;
  status: string;
  deal_stage: string;
  expected_value: number;
  deal_value: number;
  win_probability: number;
  pipeline_value: number;
  follow_up_due_date: string | null;
  follow_up_due_at: string | null;
  last_contacted_at: string | null;
  stage_entered_at: string | null;
  meeting_scheduled_at: string | null;
  proposal_sent_at: string | null;
  closed_at: string | null;
  follow_up_count: number;
  outbound_count: number;
  stuck_reason: string | null;
  recommended_next_step: string | null;
  primary_channel: string | null;
  next_action: string | null;
  next_action_due_at: string | null;
  founder_notes: string | null;
  pitch_angle: string | null;
  pitch_text: string | null;
  why_relevant: string | null;
  signal_summary: string | null;
  created_at: string;
  updated_at: string;
};

type ResearchRow = {
  lead_id: string;
  industry: string | null;
  company_summary: string | null;
  main_problem: string | null;
  business_needs_json: string;
  website_quality_score: number | null;
  growth_signals_json: string;
  tech_pain_indicators_json: string;
  budget_fit: string | null;
  pitch_recommendation: string | null;
  proposal_recommendation: string | null;
  solution_name: string | null;
  solution_features_json: string;
  solution_price_range: string | null;
  solution_service_line: string | null;
  next_best_action: string | null;
  extraction_source: LeadIntelligence["source"] | null;
  has_website: number | null;
  website_url: string | null;
  has_phone: number | null;
  has_email: number | null;
  review_count: number | null;
  rating: number | null;
  business_category: string | null;
  business_location: string | null;
  lead_potential: string | null;
  opportunity_type: string | null;
  qualification_score: number | null;
  recommended_pitch: string | null;
  website_flags_json: string | null;
  website_findings_json: string | null;
  opportunity_signals_json: string | null;
  buying_signals_json: string | null;
  operational_signals_json: string | null;
  recommended_actions_json: string | null;
  created_at: string;
};

type OutreachRow = {
  id: string;
  lead_id: string;
  channel: OutreachDraft["channel"];
  subject: string | null;
  body: string;
  status: OutreachDraft["status"];
  personalization_summary: string | null;
  sent_at: string | null;
  created_at: string;
};

type OutreachEventRow = {
  entity_id: string;
  generated_by: OutreachDraft["generatedBy"] | null;
};

export function listLeadRecords(): LeadRecord[] {
  const db = getDatabase();

  const leads = db
    .prepare(
      `
      SELECT
        l.id,
        l.company_id,
        l.owner_id,
        c.name AS company_name,
        c.niche,
        c.website,
        c.city,
        c.country,
        c.source,
        l.name,
        l.role,
        l.email,
        l.phone,
        l.contact_path,
        l.score,
        l.priority,
        l.priority_score,
        l.escalation_level,
        l.deal_narrative,
        l.flags_json,
        l.status,
        l.deal_stage,
        l.expected_value,
        l.deal_value,
        l.win_probability,
        l.pipeline_value,
        l.follow_up_due_date,
        l.follow_up_due_at,
        l.last_contacted_at,
        l.stage_entered_at,
        l.meeting_scheduled_at,
        l.proposal_sent_at,
        l.closed_at,
        l.follow_up_count,
        l.outbound_count,
        l.stuck_reason,
        l.recommended_next_step,
        l.primary_channel,
        l.next_action,
        l.next_action_due_at,
        l.founder_notes,
        l.pitch_angle,
        l.pitch_text,
        l.why_relevant,
        l.signal_summary,
        l.created_at,
        l.updated_at
      FROM leads l
      INNER JOIN companies c ON c.id = l.company_id
      ORDER BY datetime(l.updated_at) DESC, l.score DESC
      `
    )
    .all() as LeadRow[];

  const researchRows = db
    .prepare(
      `
      SELECT lr.*
      FROM lead_research lr
      INNER JOIN (
        SELECT lead_id, MAX(datetime(created_at)) AS created_at
        FROM lead_research
        GROUP BY lead_id
      ) latest
      ON latest.lead_id = lr.lead_id AND latest.created_at = datetime(lr.created_at)
      `
    )
    .all() as ResearchRow[];
  const researchByLeadId = new Map(researchRows.map((row) => [row.lead_id, toLeadIntelligence(row)]));

  const outreachRows = db
    .prepare(
      `
      SELECT id, lead_id, channel, subject, body, status, personalization_summary, sent_at, created_at
      FROM outreach_messages
      ORDER BY datetime(created_at) DESC
      `
    )
    .all() as OutreachRow[];
  const outreachEvents = db
    .prepare(
      `
      SELECT entity_id, json_extract(payload_json, '$.generator') AS generated_by
      FROM activity_events
      WHERE entity_type = 'outreach'
      `
    )
    .all() as OutreachEventRow[];
  const generatorByOutreachId = new Map(
    outreachEvents.map((row) => [row.entity_id, row.generated_by ?? "fallback"])
  );

  const outreachHistoryByLeadId = new Map<string, OutreachDraft[]>();
  for (const row of outreachRows) {
    const list = outreachHistoryByLeadId.get(row.lead_id) ?? [];
    list.push({
      id: row.id,
      leadId: row.lead_id,
      channel: row.channel,
      subject: row.subject ?? "",
      body: row.body,
      status: row.status,
      createdAt: row.created_at,
      generatedBy: generatorByOutreachId.get(row.id) ?? "fallback",
      sentAt: row.sent_at ?? undefined,
      personalizationSummary: row.personalization_summary ?? undefined,
    });
    outreachHistoryByLeadId.set(row.lead_id, list);
  }

  return leads.map((row) => {
    const outreachHistory = outreachHistoryByLeadId.get(row.id) ?? [];
    return {
      id: row.id,
      companyId: row.company_id,
      ownerId: row.owner_id || "tharun",
      companyName: row.company_name,
      source: row.source ?? "manual",
      contactName: row.name ?? "",
      role: row.role ?? "",
      email: row.email ?? "",
      phone: row.phone ?? "",
      niche: row.niche ?? "",
      website: row.website ?? "",
      location: [row.city, row.country].filter(Boolean).join(", "),
      contactPath: row.contact_path,
      status: row.status as LeadRecord["status"],
      score: row.score ?? 0,
      priority: (row.priority as LeadRecord["priority"]) ?? "LOW",
      temperature: toTemperature(Math.round(row.priority_score ?? 0), normalizeEscalationLevel(row.escalation_level)),
      priorityScore: Math.round(row.priority_score ?? 0),
      escalationLevel: normalizeEscalationLevel(row.escalation_level),
      dealNarrative: row.deal_narrative ?? "",
      flags: parseFlags(row.flags_json),
      dealStage: (row.deal_stage as LeadRecord["dealStage"]) ?? "new",
      expectedValue: row.expected_value ?? row.pipeline_value ?? 0,
      dealValue: row.deal_value ?? row.expected_value ?? row.pipeline_value ?? 0,
      winProbability: row.win_probability ?? 0.15,
      pipelineValue: row.pipeline_value ?? 0,
      followUpDueDate: row.follow_up_due_date ?? "",
      followUpDueAt: row.follow_up_due_at ?? "",
      lastContactedAt: row.last_contacted_at ?? "",
      createdAt: row.created_at,
      stageEnteredAt: row.stage_entered_at ?? row.updated_at,
      meetingScheduledAt: row.meeting_scheduled_at ?? "",
      proposalSentAt: row.proposal_sent_at ?? "",
      closedAt: row.closed_at ?? "",
      followUpCount: row.follow_up_count ?? 0,
      outboundCount: row.outbound_count ?? 0,
      stuckReason: row.stuck_reason ?? "",
      recommendedNextStep: row.recommended_next_step ?? "",
      recommendedMessage: "",
      primaryChannel: (row.primary_channel as LeadRecord["primaryChannel"]) ?? "",
      nextAction: row.next_action ?? "",
      nextActionDueAt: row.next_action_due_at ?? "",
      founderNotes: row.founder_notes ?? "",
      pitchAngle: row.pitch_angle ?? "",
      pitchText: row.pitch_text ?? "",
      whyRelevant: row.why_relevant ?? "",
      signalSummary: row.signal_summary ?? "",
      suggestedSolution:
        toSolutionRecommendation(researchRows.find((research) => research.lead_id === row.id) ?? null) ?? null,
      updatedAt: row.updated_at,
      latestOutreach: outreachHistory[0] ?? null,
      outreachHistory,
      intelligence: researchByLeadId.get(row.id) ?? null,
    };
  });
}

export function getLeadRecordById(leadId: string) {
  const lead = listLeadRecords().find((item) => item.id === leadId);

  if (!lead) {
    throw new Error("Lead not found.");
  }

  return lead;
}

function toLeadIntelligence(row: ResearchRow): LeadIntelligence {
  return {
    industry: row.industry ?? "",
    companySummary: row.company_summary ?? "",
    mainProblem: row.main_problem ?? "",
    needs: parseJsonArray(row.business_needs_json),
    growthSignals: parseJsonArray(row.growth_signals_json),
    techPainIndicators: parseJsonArray(row.tech_pain_indicators_json),
    pitchRecommendation: row.pitch_recommendation ?? "",
    proposalRecommendation: row.proposal_recommendation ?? "",
    websiteQualityScore: row.website_quality_score ?? 0,
    budgetFit: row.budget_fit ?? "",
    nextBestAction: row.next_best_action ?? "",
    source: row.extraction_source ?? "fallback",
    analyzedAt: row.created_at,
    hasWebsite: Boolean(row.has_website),
    websiteUrl: row.website_url ?? "",
    hasPhone: Boolean(row.has_phone),
    hasEmail: Boolean(row.has_email),
    reviewCount: row.review_count ?? 0,
    rating: row.rating ?? 0,
    businessCategory: row.business_category ?? "",
    location: row.business_location ?? "",
    leadPotential: normalizeLeadPotential(row.lead_potential),
    opportunityType: normalizeOpportunityType(row.opportunity_type),
    qualificationScore: row.qualification_score ?? 0,
    recommendedPitch: row.recommended_pitch ?? "",
    websiteFlags: parseOpportunityFlags(row.website_flags_json),
    websiteFindings: parseJsonArray(row.website_findings_json),
    opportunitySignals: parseJsonArray(row.opportunity_signals_json),
    buyingSignals: parseJsonArray(row.buying_signals_json),
    operationalSignals: parseJsonArray(row.operational_signals_json),
    recommendedActions: parseJsonArray(row.recommended_actions_json),
  };
}

function toSolutionRecommendation(row: ResearchRow | null): SolutionRecommendation | null {
  if (!row?.solution_name) {
    return null;
  }

  return {
    systemName: row.solution_name,
    features: parseJsonArray(row.solution_features_json),
    priceRange: row.solution_price_range ?? "",
    serviceLine: row.solution_service_line ?? "",
  };
}

function parseJsonArray(value: string | null) {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseFlags(value: string | null): LeadFlag[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is LeadFlag => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function normalizeEscalationLevel(value: string | null): EscalationLevel {
  return value === "critical" || value === "high" || value === "attention" ? value : "normal";
}

function normalizeLeadPotential(value: string | null): LeadPotential {
  return value === "HOT" || value === "WARM" || value === "LOW PRIORITY" ? value : "LOW PRIORITY";
}

function normalizeOpportunityType(value: string | null): OpportunityType {
  return value === "website_opportunity" ||
    value === "crm_follow_up_opportunity" ||
    value === "automation_opportunity" ||
    value === "high_value_lead"
    ? value
    : "crm_follow_up_opportunity";
}

function parseOpportunityFlags(value: string | null): LeadIntelligence["websiteFlags"] {
  return parseJsonArray(value).filter(
    (item): item is LeadIntelligence["websiteFlags"][number] =>
      item === "outdated_website" ||
      item === "no_cta" ||
      item === "weak_conversion_flow" ||
      item === "low_trust_design" ||
      item === "no_website_opportunity"
  );
}

function toTemperature(priorityScore: number, escalationLevel: EscalationLevel): LeadTemperature {
  if (escalationLevel === "critical" || escalationLevel === "high" || priorityScore >= 78) {
    return "HOT";
  }
  if (priorityScore >= 52) {
    return "WARM";
  }
  return "COLD";
}
