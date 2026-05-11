import { randomUUID } from "node:crypto";
import { getDatabase } from "../db/client.js";
import type { LeadIntelligence, LeadRecord, OutreachChannel } from "../../shared/models.js";
import { OllamaProvider } from "./ai/ollama-provider.js";
import { analyzeLeadProfile } from "./growth-engine/analyzer.js";
import { applyQualificationToIntelligence } from "./growth-engine/opportunity-engine.js";
import { scoreLead } from "./growth-engine/lead-scoring.js";
import { buildSolutionRecommendation } from "./growth-engine/solution-engine.js";
import { getLeadById, syncLeadWorkbook, updateLead } from "./lead-service.js";

export async function enrichLead(leadId: string): Promise<LeadRecord> {
  const lead = getLeadById(leadId);
  const websiteSignals = lead.website ? await fetchWebsiteSignalsSafe(lead.website) : { text: "", email: "", phone: "" };
  const pageText = websiteSignals.text;
  const baseIntelligence = analyzeLeadProfile(lead, pageText);
  const qualifiedBase = lead.intelligence ? applyQualificationToIntelligence(baseIntelligence, lead.intelligence) : baseIntelligence;
  const intelligence = await enhanceWithOllama(lead, pageText, qualifiedBase);
  const solution = buildSolutionRecommendation(intelligence);
  const leadScore = scoreLead(lead, intelligence);

  persistLeadIntelligence(leadId, intelligence, solution);

  const refreshedLead = await updateLead({
    id: lead.id,
    companyId: lead.companyId,
    ownerId: lead.ownerId,
    companyName: lead.companyName,
    contactName: lead.contactName,
    role: lead.role,
    email: lead.email || websiteSignals.email,
    phone: lead.phone || websiteSignals.phone,
    niche: intelligence.industry || lead.niche,
    website: lead.website,
    city: splitLocation(lead.location).city,
    country: splitLocation(lead.location).country,
    contactPath: lead.contactPath,
      status: lead.status,
      score: leadScore.score,
      priority: leadScore.priority,
      priorityScore: leadScore.priorityScore,
      escalationLevel: lead.escalationLevel,
    dealNarrative: lead.dealNarrative,
    flags: lead.flags,
    dealStage: lead.dealStage,
    expectedValue: lead.expectedValue,
    dealValue: lead.dealValue,
    winProbability: lead.winProbability,
    pipelineValue: lead.pipelineValue,
    followUpDueDate: lead.followUpDueDate,
    followUpDueAt: lead.followUpDueAt,
    nextAction: intelligence.nextBestAction || lead.nextAction,
    nextActionDueAt: lead.nextActionDueAt,
    founderNotes: lead.founderNotes,
    pitchAngle: `${solution.systemName} | ${solution.priceRange}`,
    pitchText: lead.pitchText,
    whyRelevant: intelligence.companySummary || lead.whyRelevant,
    signalSummary: intelligence.mainProblem || lead.signalSummary,
    stageEnteredAt: lead.stageEnteredAt,
    meetingScheduledAt: lead.meetingScheduledAt,
    proposalSentAt: lead.proposalSentAt,
    closedAt: lead.closedAt,
    followUpCount: lead.followUpCount,
    outboundCount: lead.outboundCount,
    stuckReason: lead.stuckReason,
    recommendedNextStep: lead.recommendedNextStep,
  });

  await syncLeadWorkbook("update", refreshedLead);
  return refreshedLead;
}

export async function generateLeadMessage(
  leadId: string,
  channel: Extract<OutreachChannel, "email" | "whatsapp">,
  context = ""
) {
  const lead = getLeadById(leadId);
  const firstName = lead.contactName?.split(" ")[0] || lead.companyName;
  const company = lead.companyName;
  const painPoint =
    lead.intelligence?.recommendedPitch ||
    lead.intelligence?.mainProblem ||
    lead.signalSummary ||
    "lead follow-up and response speed";
  const summary =
    lead.intelligence?.recommendedPitch ||
    lead.intelligence?.companySummary ||
    lead.whyRelevant ||
    lead.signalSummary ||
    "";
  const shortProblem = painPoint.replace(/\.$/, "");
  const extraContext = context.trim();
  const subject = subjectForLead(lead);
  const lines = messageLinesForLead({
    lead,
    firstName,
    company,
    shortProblem,
    summary,
    extraContext,
  });
  const body = channel === "whatsapp" ? lines.join("\n") : `${lines.join("\n")}\n\n- Tharun`;

  return {
    subject,
    message: body,
  };
}

async function fetchWebsiteTextSafe(url: string) {
  try {
    return await fetchWebsiteText(url);
  } catch {
    return "";
  }
}

async function fetchWebsiteSignalsSafe(url: string) {
  try {
    return await fetchWebsiteSignals(url);
  } catch {
    return { text: "", email: "", phone: "" };
  }
}

async function fetchWebsiteText(url: string) {
  const response = await fetch(normalizeUrl(url), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 Vanta/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`Website fetch failed with status ${response.status}.`);
  }

  const html = await response.text();
  return extractUsefulText(html);
}

async function fetchWebsiteSignals(url: string) {
  const response = await fetch(normalizeUrl(url), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 Vanta/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`Website fetch failed with status ${response.status}.`);
  }

  const html = await response.text();
  const text = extractUsefulText(html);
  return {
    text,
    email: extractEmail(html) || extractEmail(text),
    phone: normalizePhone(extractPhone(html) || extractPhone(text)),
  };
}

async function enhanceWithOllama(
  lead: LeadRecord,
  pageText: string,
  fallback: LeadIntelligence
): Promise<LeadIntelligence> {
  if (!pageText && !lead.whyRelevant && !lead.signalSummary) {
    return fallback;
  }

  const db = getDatabase();
  const model = (
    db.prepare("SELECT value FROM app_settings WHERE key = 'ai.model.research'").get() as
      | { value: string }
      | undefined
  )?.value ?? "mistral:7b";

  try {
    const provider = new OllamaProvider();
    const response = await provider.completeChat({
      model,
      systemPrompt:
        "You are a founder sales analyst. Return strict JSON only. Choose one industry from real_estate, clinic, logistics, agency, saas. Choose one mainProblem from no follow-up system, missed calls, no automation, poor conversion.",
      userPrompt: `
Lead: ${lead.companyName}
Current intelligence: ${JSON.stringify(fallback)}
Website text:
${pageText.slice(0, 6000)}

Return JSON with exactly these keys:
industry, companySummary, mainProblem, needs, growthSignals, techPainIndicators, pitchRecommendation, proposalRecommendation, websiteQualityScore, budgetFit, nextBestAction, source
      `.trim(),
    });

    return normalizeIntelligence(parseJsonObject(response.content), fallback);
  } catch {
    return fallback;
  }
}

export function persistLeadIntelligence(
  leadId: string,
  intelligence: LeadIntelligence,
  solution: ReturnType<typeof buildSolutionRecommendation>
) {
  const db = getDatabase();
  db.prepare(
    `
    INSERT INTO lead_research (
      id, lead_id, industry, company_summary, main_problem, business_needs_json,
      website_quality_score, growth_signals_json, tech_pain_indicators_json, budget_fit,
      pitch_recommendation, proposal_recommendation, solution_name, solution_features_json,
      solution_price_range, solution_service_line, next_best_action, extraction_source, rationale,
      has_website, website_url, has_phone, has_email, review_count, rating, business_category,
      business_location, lead_potential, opportunity_type, qualification_score, recommended_pitch,
      website_flags_json, website_findings_json, opportunity_signals_json, buying_signals_json,
      operational_signals_json, recommended_actions_json
    ) VALUES (
      @id, @leadId, @industry, @companySummary, @mainProblem, @businessNeedsJson,
      @websiteQualityScore, @growthSignalsJson, @techPainIndicatorsJson, @budgetFit,
      @pitchRecommendation, @proposalRecommendation, @solutionName, @solutionFeaturesJson,
      @solutionPriceRange, @solutionServiceLine, @nextBestAction, @source, @rationale,
      @hasWebsite, @websiteUrl, @hasPhone, @hasEmail, @reviewCount, @rating, @businessCategory,
      @location, @leadPotential, @opportunityType, @qualificationScore, @recommendedPitch,
      @websiteFlagsJson, @websiteFindingsJson, @opportunitySignalsJson, @buyingSignalsJson,
      @operationalSignalsJson, @recommendedActionsJson
    )
    `
  ).run({
    id: randomUUID(),
    leadId,
    industry: intelligence.industry,
    companySummary: intelligence.companySummary,
    mainProblem: intelligence.mainProblem,
    businessNeedsJson: JSON.stringify(intelligence.needs),
    websiteQualityScore: intelligence.websiteQualityScore,
    growthSignalsJson: JSON.stringify(intelligence.growthSignals),
    techPainIndicatorsJson: JSON.stringify(intelligence.techPainIndicators),
    budgetFit: intelligence.budgetFit,
    pitchRecommendation: intelligence.pitchRecommendation,
    proposalRecommendation: intelligence.proposalRecommendation,
    solutionName: solution.systemName,
    solutionFeaturesJson: JSON.stringify(solution.features),
    solutionPriceRange: solution.priceRange,
    solutionServiceLine: solution.serviceLine,
    nextBestAction: intelligence.nextBestAction,
    source: intelligence.source,
    rationale: intelligence.mainProblem,
    hasWebsite: intelligence.hasWebsite ? 1 : 0,
    websiteUrl: intelligence.websiteUrl,
    hasPhone: intelligence.hasPhone ? 1 : 0,
    hasEmail: intelligence.hasEmail ? 1 : 0,
    reviewCount: intelligence.reviewCount,
    rating: intelligence.rating,
    businessCategory: intelligence.businessCategory,
    location: intelligence.location,
    leadPotential: intelligence.leadPotential,
    opportunityType: intelligence.opportunityType,
    qualificationScore: intelligence.qualificationScore,
    recommendedPitch: intelligence.recommendedPitch,
    websiteFlagsJson: JSON.stringify(intelligence.websiteFlags),
    websiteFindingsJson: JSON.stringify(intelligence.websiteFindings),
    opportunitySignalsJson: JSON.stringify(intelligence.opportunitySignals),
    buyingSignalsJson: JSON.stringify(intelligence.buyingSignals),
    operationalSignalsJson: JSON.stringify(intelligence.operationalSignals),
    recommendedActionsJson: JSON.stringify(intelligence.recommendedActions),
  });
}

function parseJsonObject(raw: string) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model did not return JSON.");
  }

  return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
}

function normalizeIntelligence(data: Record<string, unknown>, fallback: LeadIntelligence): LeadIntelligence {
  return {
    industry: String(data.industry ?? fallback.industry),
    companySummary: String(data.companySummary ?? fallback.companySummary),
    mainProblem: String(data.mainProblem ?? fallback.mainProblem),
    needs: toStringArray(data.needs, fallback.needs),
    growthSignals: toStringArray(data.growthSignals, fallback.growthSignals),
    techPainIndicators: toStringArray(data.techPainIndicators, fallback.techPainIndicators),
    pitchRecommendation: String(data.pitchRecommendation ?? fallback.pitchRecommendation),
    proposalRecommendation: String(data.proposalRecommendation ?? fallback.proposalRecommendation),
    websiteQualityScore: clampScore(Number(data.websiteQualityScore ?? fallback.websiteQualityScore)),
    budgetFit: String(data.budgetFit ?? fallback.budgetFit),
    nextBestAction: String(data.nextBestAction ?? fallback.nextBestAction),
    source: (data.source === "website-analysis" ? "website-analysis" : fallback.source) as LeadIntelligence["source"],
    analyzedAt: new Date().toISOString(),
    hasWebsite: Boolean(data.hasWebsite ?? fallback.hasWebsite),
    websiteUrl: String(data.websiteUrl ?? fallback.websiteUrl),
    hasPhone: Boolean(data.hasPhone ?? fallback.hasPhone),
    hasEmail: Boolean(data.hasEmail ?? fallback.hasEmail),
    reviewCount: Number(data.reviewCount ?? fallback.reviewCount) || fallback.reviewCount,
    rating: Number(data.rating ?? fallback.rating) || fallback.rating,
    businessCategory: String(data.businessCategory ?? fallback.businessCategory),
    location: String(data.location ?? fallback.location),
    leadPotential:
      data.leadPotential === "HOT" || data.leadPotential === "WARM" || data.leadPotential === "LOW PRIORITY"
        ? data.leadPotential
        : fallback.leadPotential,
    opportunityType:
      data.opportunityType === "website_opportunity" ||
      data.opportunityType === "crm_follow_up_opportunity" ||
      data.opportunityType === "automation_opportunity" ||
      data.opportunityType === "high_value_lead"
        ? data.opportunityType
        : fallback.opportunityType,
    qualificationScore: clampScore(Number(data.qualificationScore ?? fallback.qualificationScore)),
    recommendedPitch: String(data.recommendedPitch ?? fallback.recommendedPitch),
    websiteFlags: toOpportunityFlagArray(data.websiteFlags, fallback.websiteFlags),
    websiteFindings: toStringArray(data.websiteFindings, fallback.websiteFindings),
    opportunitySignals: toStringArray(data.opportunitySignals, fallback.opportunitySignals),
    buyingSignals: toStringArray(data.buyingSignals, fallback.buyingSignals),
    operationalSignals: toStringArray(data.operationalSignals, fallback.operationalSignals),
    recommendedActions: toStringArray(data.recommendedActions, fallback.recommendedActions),
  };
}

function toStringArray(value: unknown, fallback: string[]) {
  return Array.isArray(value) ? value.map((item) => String(item)) : fallback;
}

function toOpportunityFlagArray(value: unknown, fallback: LeadIntelligence["websiteFlags"]) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  return value.filter(
    (item): item is LeadIntelligence["websiteFlags"][number] =>
      item === "outdated_website" ||
      item === "no_cta" ||
      item === "weak_conversion_flow" ||
      item === "low_trust_design" ||
      item === "no_website_opportunity"
  );
}

function clampScore(score: number) {
  if (Number.isNaN(score)) {
    return 70;
  }

  return Math.max(1, Math.min(100, Math.round(score)));
}

function normalizeUrl(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function extractUsefulText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|section|article|h1|h2|h3|li|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractEmail(value: string) {
  const match = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match?.[0] ?? "";
}

function extractPhone(value: string) {
  const match = value.match(/(?:\+?\d[\d\s().-]{7,}\d)/);
  return match?.[0] ?? "";
}

function normalizePhone(value: string) {
  if (!value) {
    return "";
  }

  const digits = value.replace(/[^\d+]/g, "");
  return digits.length >= 8 ? digits : "";
}

function splitLocation(location: string) {
  const [city = "", country = ""] = location.split(",").map((item) => item.trim());
  return { city, country };
}

function messageLinesForLead(input: {
  lead: LeadRecord;
  firstName: string;
  company: string;
  shortProblem: string;
  summary: string;
  extraContext: string;
}) {
  const { lead, firstName, company, shortProblem, summary, extraContext } = input;
  const contextLine = extraContext ? ` ${extraContext}` : "";
  const recommendedPitch = lead.intelligence?.recommendedPitch || "";

  switch (lead.dealStage) {
    case "new":
      return [
        `Hi ${firstName},`,
        "",
        recommendedPitch
          ? `${recommendedPitch}${contextLine}`.trim()
          : `Quick question — how are you currently handling leads after they come in at ${company}?${contextLine}`.trim(),
        lead.intelligence?.opportunityType === "crm_follow_up_opportunity"
          ? "Curious how you currently handle follow-up once inquiries start coming in."
          : summary
            ? `${summary}.`.trim()
            : `I’m asking because ${shortProblem} is usually where revenue starts leaking.`,
      ];
    case "contacted":
      if (lead.followUpCount >= 2) {
        return [
          `Hi ${firstName},`,
          "",
          `Closing the loop from my side — is improving ${shortProblem} still a priority, or should I circle back later?${contextLine}`,
        ];
      }
      return [
        `Hi ${firstName},`,
        "",
        `Wanted to follow up in case my last note got buried.`,
        `Is ${shortProblem} something you're actively trying to fix right now?${contextLine}`,
      ];
    case "replied":
      return [
        `Hi ${firstName},`,
        "",
        `Makes sense.`,
        `Want to do a quick 15-minute call this week so I can show you how we'd tighten ${shortProblem} at ${company}?${contextLine}`,
      ];
    case "meeting_scheduled":
      return [
        `Hi ${firstName},`,
        "",
        `Looking forward to the call.`,
        `I'll keep it focused on where ${company} is losing momentum around ${shortProblem}.${contextLine}`,
      ];
    case "proposal_sent":
      return [
        `Hi ${firstName},`,
        "",
        `Wanted to check in on the proposal.`,
        `What would you need to feel comfortable moving this forward?${contextLine}`,
      ];
    case "negotiation":
      return [
        `Hi ${firstName},`,
        "",
        `Wanted to keep this moving.`,
        `Is there any open question or objection I should clear up from your side?${contextLine}`,
      ];
    default:
      return [
        `Hi ${firstName},`,
        "",
        `Quick note on ${company} — I think there's a real opportunity to improve ${shortProblem}.${contextLine}`.trim(),
      ];
  }
}

function subjectForLead(lead: LeadRecord) {
  switch (lead.dealStage) {
    case "new":
      return `Quick question for ${lead.companyName}`;
    case "contacted":
      return lead.followUpCount >= 2 ? `Should I close the loop on ${lead.companyName}?` : `Following up on ${lead.companyName}`;
    case "replied":
      return `Next step for ${lead.companyName}`;
    case "meeting_scheduled":
      return `Ahead of our call`;
    case "proposal_sent":
      return `Checking in on the proposal`;
    case "negotiation":
      return `Open questions on next steps`;
    default:
      return `Quick note for ${lead.companyName}`;
  }
}
