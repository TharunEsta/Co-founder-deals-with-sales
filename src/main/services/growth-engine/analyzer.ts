import type { LeadIntelligence, LeadRecord, MainProblem, SupportedIndustry } from "../../../shared/models.js";

const industryKeywords: Array<{ industry: SupportedIndustry; matches: string[] }> = [
  { industry: "real_estate", matches: ["real estate", "property", "realtor", "realty", "builder"] },
  { industry: "clinic", matches: ["clinic", "hospital", "dental", "patient", "doctor", "medical"] },
  { industry: "logistics", matches: ["logistics", "transport", "fleet", "shipping", "delivery"] },
  { industry: "agency", matches: ["agency", "marketing", "creative", "studio", "consulting"] },
  { industry: "saas", matches: ["saas", "software", "platform", "product", "crm", "app"] },
];

export function analyzeLeadProfile(lead: LeadRecord, pageText: string): LeadIntelligence {
  const content = `${lead.companyName} ${lead.niche} ${lead.website} ${lead.whyRelevant} ${lead.signalSummary} ${pageText}`.toLowerCase();
  const industry = detectIndustry(content, lead.niche);
  const mainProblem = detectMainProblem(industry, content);
  const needs = detectNeeds(industry, mainProblem);
  const growthSignals = detectGrowthSignals(industry, content);
  const techPainIndicators = detectPainIndicators(mainProblem, content);
  const score = computeWebsiteQualityScore(content);

  return {
    industry,
    companySummary:
      lead.whyRelevant ||
      `${lead.companyName} looks like a ${industry.replace("_", " ")} account where revenue growth depends on tighter lead handling and stronger conversion systems.`,
    mainProblem,
    needs,
    growthSignals,
    techPainIndicators,
    pitchRecommendation: "",
    proposalRecommendation: "",
    websiteQualityScore: score,
    budgetFit: score > 80 ? "high" : score > 65 ? "medium" : "emerging",
    nextBestAction: `Lead with ${mainProblem} and show a concrete Revanta system that shortens response time and improves conversion.`,
    source: pageText ? "website-analysis" : "fallback",
    analyzedAt: new Date().toISOString(),
    hasWebsite: Boolean(lead.website),
    websiteUrl: lead.website,
    hasPhone: Boolean(lead.phone),
    hasEmail: Boolean(lead.email),
    reviewCount: parseReviewCount(lead.founderNotes),
    rating: parseRating(lead.founderNotes),
    businessCategory: lead.whyRelevant.replace(/^Google Maps category:\s*/i, "") || lead.niche,
    location: lead.location,
    leadPotential: "LOW PRIORITY",
    opportunityType: "crm_follow_up_opportunity",
    qualificationScore: 0,
    recommendedPitch: "",
    websiteFlags: [],
    websiteFindings: [],
    opportunitySignals: [],
    buyingSignals: [],
    operationalSignals: [],
    recommendedActions: [],
  };
}

function detectIndustry(content: string, fallback: string): SupportedIndustry {
  const winner = industryKeywords
    .map((entry) => ({
      industry: entry.industry,
      score: entry.matches.reduce((sum, item) => sum + (content.includes(item) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score)[0];

  if (winner && winner.score > 0) {
    return winner.industry;
  }

  const normalizedFallback = fallback.trim().toLowerCase();
  if (normalizedFallback.includes("clinic") || normalizedFallback.includes("health")) {
    return "clinic";
  }
  if (normalizedFallback.includes("estate") || normalizedFallback.includes("realty")) {
    return "real_estate";
  }
  if (normalizedFallback.includes("agency") || normalizedFallback.includes("marketing")) {
    return "agency";
  }
  if (normalizedFallback.includes("logistics") || normalizedFallback.includes("transport")) {
    return "logistics";
  }
  return "saas";
}

function detectMainProblem(industry: SupportedIndustry, content: string): MainProblem {
  if (
    content.includes("call") ||
    content.includes("phone") ||
    content.includes("booking") ||
    industry === "clinic"
  ) {
    return "missed calls";
  }

  if (
    content.includes("manual") ||
    content.includes("spreadsheet") ||
    content.includes("ops") ||
    industry === "agency" ||
    industry === "logistics"
  ) {
    return "no automation";
  }

  if (
    content.includes("landing") ||
    content.includes("lead") ||
    content.includes("conversion") ||
    industry === "real_estate"
  ) {
    return "poor conversion";
  }

  return "no follow-up system";
}

function detectNeeds(industry: SupportedIndustry, mainProblem: MainProblem) {
  const baseNeeds = {
    real_estate: ["faster lead response", "CRM follow-up automation", "WhatsApp sequence control"],
    clinic: ["call capture", "appointment booking flow", "patient follow-up reminders"],
    logistics: ["ops automation", "lead qualification workflow", "centralized CRM visibility"],
    agency: ["internal workflow automation", "proposal follow-up system", "lead handoff clarity"],
    saas: ["demo follow-up automation", "pipeline hygiene", "conversion reporting"],
  } satisfies Record<SupportedIndustry, string[]>;

  const extras: Record<MainProblem, string[]> = {
    "no follow-up system": ["automatic reminder system", "next-step tracking"],
    "missed calls": ["voice capture workflow", "instant callback process"],
    "no automation": ["workflow automation", "reduced admin effort"],
    "poor conversion": ["clear CTA funnel", "faster follow-up after inquiry"],
  };

  return [...baseNeeds[industry], ...extras[mainProblem]];
}

function detectGrowthSignals(industry: SupportedIndustry, content: string) {
  const signals = [`Active ${industry.replace("_", " ")} web presence`];

  if (content.includes("locations") || content.includes("branches") || content.includes("cities")) {
    signals.push("Multi-location growth potential");
  }
  if (content.includes("book") || content.includes("contact") || content.includes("demo")) {
    signals.push("Inbound intent already exists");
  }
  if (content.includes("service") || content.includes("solutions")) {
    signals.push("Established offer stack that can convert better");
  }

  return signals;
}

function detectPainIndicators(mainProblem: MainProblem, content: string) {
  const indicators: string[] = [mainProblem];

  if (!content.includes("crm")) {
    indicators.push("No visible CRM system");
  }
  if (!content.includes("whatsapp") && !content.includes("booking")) {
    indicators.push("Weak follow-up channel orchestration");
  }
  if (content.length < 500) {
    indicators.push("Thin website content suggests weak conversion infrastructure");
  }

  return indicators;
}

function computeWebsiteQualityScore(content: string) {
  let score = 62;
  if (content.includes("contact")) score += 8;
  if (content.includes("testimonial") || content.includes("case study")) score += 8;
  if (content.includes("book") || content.includes("demo")) score += 7;
  if (content.includes("automation") || content.includes("crm")) score += 4;
  if (content.length > 2500) score += 7;
  if (content.length < 500) score -= 10;
  return Math.max(45, Math.min(96, score));
}

function parseReviewCount(value: string) {
  const match = value.match(/reviews?:\s*(\d[\d,]*)/i);
  return match ? Number(match[1].replace(/,/g, "")) || 0 : 0;
}

function parseRating(value: string) {
  const match = value.match(/rating:\s*(\d(?:\.\d)?)/i);
  return match ? Number(match[1]) || 0 : 0;
}
