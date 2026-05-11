import type { LeadIntelligence, LeadPriority, LeadRecord, LeadScoreResult, SupportedIndustry } from "../../../shared/models.js";

const highTicketIndustries = new Set<SupportedIndustry>([
  "real_estate",
  "clinic",
  "logistics",
  "saas",
  "agency",
]);

export function scoreLead(
  lead: Pick<LeadRecord, "website" | "companyName" | "signalSummary" | "whyRelevant">,
  analysis: Pick<
    LeadIntelligence,
    | "industry"
    | "mainProblem"
    | "growthSignals"
    | "techPainIndicators"
    | "needs"
    | "websiteQualityScore"
    | "budgetFit"
    | "reviewCount"
    | "rating"
    | "qualificationScore"
    | "opportunityType"
    | "hasPhone"
    | "hasEmail"
  >
): LeadScoreResult {
  const intentScore = computeIntentScore(lead, analysis);
  const relevanceScore = computeRelevanceScore(lead, analysis);
  const responsivenessScore = computeResponsivenessScore(lead, analysis);
  const weighted = Math.round(intentScore * 0.34 + relevanceScore * 0.31 + responsivenessScore * 0.2 + analysis.qualificationScore * 0.15);
  const normalizedScore = Math.min(100, Math.max(35, weighted));

  return {
    score: normalizedScore,
    priority: toPriority(normalizedScore),
    priorityScore: normalizedScore,
    intentScore,
    relevanceScore,
    responsivenessScore,
  };
}

function computeIntentScore(
  lead: Pick<LeadRecord, "companyName" | "signalSummary" | "whyRelevant" | "website">,
  analysis: Pick<LeadIntelligence, "growthSignals" | "techPainIndicators" | "mainProblem" | "websiteQualityScore" | "reviewCount" | "opportunityType">
) {
  const text = `${lead.companyName} ${lead.signalSummary} ${lead.whyRelevant} ${lead.website}`.toLowerCase();
  let score = 35;

  if (analysis.growthSignals.length >= 2) score += 18;
  if (analysis.techPainIndicators.length >= 2) score += 14;
  if (/book|appointment|demo|consultation|quote|contact|inquiry|enquiry|schedule/.test(text)) score += 16;
  if (/multiple branches|multi-location|locations|branches/.test(text)) score += 8;
  if (analysis.mainProblem && analysis.mainProblem !== "no follow-up system") score += 8;
  if (analysis.websiteQualityScore >= 75) score += 6;
  if (analysis.reviewCount >= 25) score += 10;
  if (analysis.opportunityType === "high_value_lead") score += 10;

  return Math.min(100, score);
}

function computeRelevanceScore(
  lead: Pick<LeadRecord, "companyName" | "signalSummary" | "whyRelevant" | "website">,
  analysis: Pick<LeadIntelligence, "industry" | "needs" | "budgetFit" | "opportunityType">
) {
  const text = `${lead.companyName} ${lead.signalSummary} ${lead.whyRelevant} ${lead.website}`.toLowerCase();
  let score = 30;

  if (analysis.industry) score += 14;
  if (highTicketIndustries.has(analysis.industry as SupportedIndustry)) score += 18;
  if (analysis.needs.length >= 3) score += 12;
  if (/crm|automation|whatsapp|lead|booking|proposal|patient|intake|follow-up/.test(text)) score += 16;
  if (analysis.budgetFit === "high") score += 10;
  if (analysis.budgetFit === "medium") score += 5;
  if (analysis.opportunityType === "website_opportunity" || analysis.opportunityType === "crm_follow_up_opportunity") score += 8;

  return Math.min(100, score);
}

function computeResponsivenessScore(
  lead: Pick<LeadRecord, "companyName" | "signalSummary" | "whyRelevant" | "website">,
  analysis: Pick<LeadIntelligence, "growthSignals" | "websiteQualityScore" | "needs" | "hasPhone" | "hasEmail" | "rating">
) {
  const text = `${lead.companyName} ${lead.signalSummary} ${lead.whyRelevant} ${lead.website}`.toLowerCase();
  let score = 28;

  if (analysis.websiteQualityScore >= 78) score += 14;
  if (/contact|book|demo|call|whatsapp|form|appointment/.test(text)) score += 18;
  if (/team|clients|testimonials|branches|locations/.test(text)) score += 10;
  if (analysis.growthSignals.some((signal) => /Inbound intent|offer stack|growth/i.test(signal))) score += 14;
  if (analysis.needs.some((need) => /follow-up|response|booking|lead/i.test(need))) score += 10;
  if (analysis.hasPhone) score += 10;
  if (analysis.hasEmail) score += 6;
  if (analysis.rating >= 4.5) score += 8;

  return Math.min(100, score);
}

function toPriority(score: number): LeadPriority {
  if (score >= 85) {
    return "HIGH";
  }
  if (score >= 70) {
    return "MEDIUM";
  }
  return "LOW";
}
