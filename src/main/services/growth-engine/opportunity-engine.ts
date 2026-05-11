import type {
  GeneratedLeadCandidate,
  LeadIntelligence,
  LeadPotential,
  OpportunityFlag,
  OpportunityType,
  SupportedIndustry,
} from "../../../shared/models.js";

export interface WebsiteAuditResult {
  websiteQualityScore: number;
  flags: OpportunityFlag[];
  findings: string[];
  hasLeadCapture: boolean;
  hasStrongCta: boolean;
  mobileResponsive: boolean;
  trustSignals: string[];
}

export interface OpportunityQualification {
  hasWebsite: boolean;
  websiteUrl: string;
  hasPhone: boolean;
  hasEmail: boolean;
  reviewCount: number;
  rating: number;
  businessCategory: string;
  location: string;
  leadPotential: LeadPotential;
  opportunityType: OpportunityType;
  qualificationScore: number;
  recommendedPitch: string;
  websiteQualityScore: number;
  websiteFlags: OpportunityFlag[];
  websiteFindings: string[];
  opportunitySignals: string[];
  buyingSignals: string[];
  growthSignals: string[];
  operationalSignals: string[];
  recommendedActions: string[];
  nextBestAction: string;
  shouldReject: boolean;
  rejectionReason: string;
  industry: SupportedIndustry;
}

const relevantCategoryPatterns = [
  /real estate|property|realtor|builder|consultant/i,
  /clinic|medical|doctor|dental|hospital|health/i,
  /logistics|transport|shipping|delivery|freight/i,
  /agency|marketing|creative|branding|studio/i,
  /accounting|chartered accountant|tax|advisory|consulting/i,
  /software|saas|technology|it services|automation/i,
  /immigration|visa/i,
];

const spamCategoryPatterns = [
  /freelancer|artist|barber|salon|plumber|electrician|personal trainer|astrologer/i,
];

export function qualifyOpportunity(
  lead: GeneratedLeadCandidate,
  websiteAudit?: WebsiteAuditResult
): OpportunityQualification {
  const businessCategory = lead.category?.trim() || "Unknown";
  const reviewCount = lead.reviewCount ?? 0;
  const rating = lead.rating ?? 0;
  const hasWebsite = Boolean(lead.website);
  const hasPhone = Boolean(lead.phone?.trim());
  const hasEmail = Boolean(lead.email?.trim());
  const industry = detectIndustryFromText(`${businessCategory} ${lead.company}`);
  const activitySignals = buildActivitySignals(lead, websiteAudit);
  const buyingSignals = buildBuyingSignals(lead, websiteAudit);
  const websiteFlags = hasWebsite
    ? websiteAudit?.flags ?? []
    : (["no_website_opportunity"] as OpportunityFlag[]);
  const websiteFindings = hasWebsite
    ? websiteAudit?.findings ?? ["Website exists but was not fully analyzed."]
    : ["No dedicated website detected."];
  const opportunityType = detectOpportunityType(lead, websiteAudit, buyingSignals, activitySignals);
  const recommendedPitch = buildRecommendedPitch(opportunityType, lead, websiteAudit);
  const qualificationScore = computeQualificationScore({
    lead,
    websiteAudit,
    opportunityType,
    hasPhone,
    hasEmail,
  });
  const leadPotential = toLeadPotential(qualificationScore);
  const shouldReject = shouldRejectLead(lead, hasPhone, hasEmail);

  return {
    hasWebsite,
    websiteUrl: lead.website || "",
    hasPhone,
    hasEmail,
    reviewCount,
    rating,
    businessCategory,
    location: lead.location || "",
    leadPotential,
    opportunityType,
    qualificationScore,
    recommendedPitch,
    websiteQualityScore: hasWebsite ? websiteAudit?.websiteQualityScore ?? 55 : 0,
    websiteFlags,
    websiteFindings,
    opportunitySignals: buildOpportunitySignals(opportunityType, lead, websiteAudit, activitySignals),
    buyingSignals,
    growthSignals: activitySignals,
    operationalSignals: buildOperationalSignals(lead, websiteAudit),
    recommendedActions: recommendedActionsForType(opportunityType, hasPhone, hasEmail),
    nextBestAction: nextBestActionForType(opportunityType, hasPhone, hasEmail),
    shouldReject,
    rejectionReason: rejectionReasonForLead(lead, hasPhone, hasEmail),
    industry,
  };
}

export function auditWebsite(url: string, html: string, text: string): WebsiteAuditResult {
  const source = `${html} ${text}`.toLowerCase();
  const findings: string[] = [];
  const flags: OpportunityFlag[] = [];
  const trustSignals: string[] = [];

  let score = 78;
  const mobileResponsive = /<meta[^>]+name=["']viewport["']/i.test(html) || /max-width|min-width|@media/i.test(html);
  const hasStrongCta = /(book|schedule|contact us|get quote|request quote|call now|appointment|demo)/i.test(text);
  const hasLeadCapture = /<form[\s>]|mailto:|tel:|whatsapp|type=["']submit["']/i.test(html);
  const outdatedDesign = /<font[\s>]|<table[\s>]|marquee|frameset/i.test(html) || !mobileResponsive;
  const weakBranding = !/(about us|our team|why choose|clients|experience|trusted|years)/i.test(text);
  const lowTrustDesign = !/(testimonial|google reviews|case stud|partner|certified|award)/i.test(text);
  const slowUxIndicators =
    (html.match(/<script/gi)?.length ?? 0) > 25 ||
    ((html.match(/<img/gi)?.length ?? 0) > 60 && !/loading=["']lazy["']/i.test(html));

  if (!mobileResponsive) {
    score -= 18;
    findings.push("Missing strong mobile responsiveness signals.");
  } else {
    trustSignals.push("Mobile-friendly structure detected");
  }

  if (outdatedDesign) {
    score -= 18;
    flags.push("outdated_website");
    findings.push("Website experience looks dated or brittle.");
  }

  if (!hasStrongCta) {
    score -= 16;
    flags.push("no_cta");
    findings.push("Primary call to action is weak or missing.");
  } else {
    trustSignals.push("Clear CTA present");
  }

  if (!hasLeadCapture) {
    score -= 14;
    flags.push("weak_conversion_flow");
    findings.push("No clear lead capture or inquiry flow found.");
  } else {
    trustSignals.push("Lead capture path detected");
  }

  if (weakBranding || lowTrustDesign) {
    score -= 12;
    flags.push("low_trust_design");
    findings.push("Trust and brand proof are not prominent.");
  } else {
    trustSignals.push("Trust-building content present");
  }

  if (slowUxIndicators) {
    score -= 10;
    findings.push("Page shows potential slow UX indicators.");
  }

  if ((source.match(/\b(service|solution|location|branch|team)\b/gi)?.length ?? 0) >= 6) {
    score += 4;
  }

  return {
    websiteQualityScore: clamp(Math.round(score), 0, 100),
    flags: dedupeFlags(flags),
    findings,
    hasLeadCapture,
    hasStrongCta,
    mobileResponsive,
    trustSignals,
  };
}

export function applyQualificationToIntelligence(
  base: LeadIntelligence,
  qualification: Pick<
    OpportunityQualification,
    | "hasWebsite"
    | "websiteUrl"
    | "hasPhone"
    | "hasEmail"
    | "reviewCount"
    | "rating"
    | "businessCategory"
    | "location"
    | "leadPotential"
    | "opportunityType"
    | "qualificationScore"
    | "recommendedPitch"
    | "websiteFlags"
    | "websiteFindings"
    | "opportunitySignals"
    | "buyingSignals"
    | "operationalSignals"
    | "recommendedActions"
    | "growthSignals"
    | "nextBestAction"
    | "websiteQualityScore"
  >
): LeadIntelligence {
  return {
    ...base,
    websiteQualityScore: qualification.websiteQualityScore || base.websiteQualityScore,
    growthSignals: dedupeStrings([...qualification.growthSignals, ...base.growthSignals]),
    techPainIndicators: dedupeStrings([
      ...qualification.websiteFlags.map(humanizeFlag),
      ...qualification.websiteFindings,
      ...base.techPainIndicators,
    ]),
    nextBestAction: qualification.nextBestAction || base.nextBestAction,
    hasWebsite: qualification.hasWebsite,
    websiteUrl: qualification.websiteUrl,
    hasPhone: qualification.hasPhone,
    hasEmail: qualification.hasEmail,
    reviewCount: qualification.reviewCount,
    rating: qualification.rating,
    businessCategory: qualification.businessCategory,
    location: qualification.location,
    leadPotential: qualification.leadPotential,
    opportunityType: qualification.opportunityType,
    qualificationScore: qualification.qualificationScore,
    recommendedPitch: qualification.recommendedPitch,
    websiteFlags: qualification.websiteFlags,
    websiteFindings: qualification.websiteFindings,
    opportunitySignals: qualification.opportunitySignals,
    buyingSignals: qualification.buyingSignals,
    operationalSignals: qualification.operationalSignals,
    recommendedActions: qualification.recommendedActions,
  };
}

function detectOpportunityType(
  lead: GeneratedLeadCandidate,
  websiteAudit: WebsiteAuditResult | undefined,
  buyingSignals: string[],
  activitySignals: string[]
): OpportunityType {
  if (!lead.website || websiteAudit?.flags.includes("outdated_website") || !websiteAudit?.mobileResponsive) {
    return "website_opportunity";
  }

  if ((lead.reviewCount ?? 0) >= 40 && (!websiteAudit?.hasLeadCapture || !websiteAudit?.hasStrongCta)) {
    return "crm_follow_up_opportunity";
  }

  if (activitySignals.some((item) => /multi-location|operational complexity/i.test(item))) {
    return "automation_opportunity";
  }

  if ((lead.rating ?? 0) >= 4.4 && (lead.reviewCount ?? 0) >= 20 && buyingSignals.length >= 2) {
    return "high_value_lead";
  }

  return "crm_follow_up_opportunity";
}

function computeQualificationScore(input: {
  lead: GeneratedLeadCandidate;
  websiteAudit?: WebsiteAuditResult;
  opportunityType: OpportunityType;
  hasPhone: boolean;
  hasEmail: boolean;
}) {
  const { lead, websiteAudit, opportunityType, hasPhone, hasEmail } = input;
  let score = 18;

  score += Math.min(20, Math.round((lead.reviewCount ?? 0) / 4));
  score += Math.max(0, Math.min(12, Math.round(((lead.rating ?? 0) / 5) * 12)));
  score += relevantCategoryScore(lead.category ?? "");
  score += hasPhone ? 10 : 0;
  score += hasEmail ? 6 : 0;
  score += lead.website ? Math.max(0, Math.round((100 - (websiteAudit?.websiteQualityScore ?? 55)) / 6)) : 18;
  score += opportunityType === "high_value_lead" ? 14 : 0;
  score += opportunityType === "automation_opportunity" ? 10 : 0;
  score += opportunityType === "crm_follow_up_opportunity" ? 8 : 0;
  score += activitySignalBonus(lead, websiteAudit);

  return clamp(score, 0, 100);
}

function relevantCategoryScore(category: string) {
  if (relevantCategoryPatterns.some((pattern) => pattern.test(category))) {
    return 12;
  }
  return 0;
}

function activitySignalBonus(lead: GeneratedLeadCandidate, websiteAudit?: WebsiteAuditResult) {
  let bonus = 0;
  const content = `${lead.company} ${lead.category ?? ""} ${lead.location ?? ""}`.toLowerCase();
  if ((lead.reviewCount ?? 0) >= 15) bonus += 4;
  if (/locations|branches|group|multi/i.test(content)) bonus += 8;
  if (websiteAudit?.trustSignals.length) bonus += 4;
  return bonus;
}

function buildRecommendedPitch(
  type: OpportunityType,
  lead: GeneratedLeadCandidate,
  websiteAudit?: WebsiteAuditResult
) {
  switch (type) {
    case "website_opportunity":
      return lead.website
        ? "Quick observation: your business already has local demand, but the current website experience may be limiting conversions on mobile."
        : "Noticed your business has strong local visibility but no dedicated website experience yet. Is improving online lead conversion on your roadmap?";
    case "crm_follow_up_opportunity":
      return "Looks like the business is already generating demand. Curious how inquiries are being followed up once they come in.";
    case "automation_opportunity":
      return "You look active enough that manual follow-up and ops coordination can quietly slow growth. Worth comparing that against a tighter automation flow?";
    case "high_value_lead":
      return `You already have strong market proof${lead.rating ? ` with a ${lead.rating.toFixed(1)} rating` : ""}. Curious if improving conversion and response speed is a priority this quarter?`;
    default:
      return websiteAudit?.hasLeadCapture
        ? "There may be a strong fit to improve speed-to-lead and conversion performance."
        : "There looks to be demand, but the conversion path could likely be tighter.";
  }
}

function buildOpportunitySignals(
  type: OpportunityType,
  lead: GeneratedLeadCandidate,
  websiteAudit: WebsiteAuditResult | undefined,
  activitySignals: string[]
) {
  const signals = [...activitySignals];
  if ((lead.reviewCount ?? 0) >= 25) {
    signals.push("Real review velocity suggests live buyer demand");
  }
  if ((lead.rating ?? 0) >= 4.5) {
    signals.push("Strong customer satisfaction signal");
  }
  if (type === "website_opportunity" && !lead.website) {
    signals.push("No website means clear website build opportunity");
  }
  if (type === "crm_follow_up_opportunity" && !websiteAudit?.hasLeadCapture) {
    signals.push("Demand exists without strong lead-routing structure");
  }
  return dedupeStrings(signals);
}

function buildBuyingSignals(lead: GeneratedLeadCandidate, websiteAudit?: WebsiteAuditResult) {
  const signals: string[] = [];
  if ((lead.reviewCount ?? 0) >= 10) signals.push("Visible market demand");
  if ((lead.rating ?? 0) >= 4.3) signals.push("Healthy reputation");
  if (lead.phone) signals.push("Direct contact path available");
  if (websiteAudit?.hasLeadCapture) signals.push("Already investing in lead capture");
  if (websiteAudit?.hasStrongCta) signals.push("Commercial intent visible on site");
  return dedupeStrings(signals);
}

function buildActivitySignals(lead: GeneratedLeadCandidate, websiteAudit?: WebsiteAuditResult) {
  const source = `${lead.company} ${lead.category ?? ""} ${lead.location ?? ""}`.toLowerCase();
  const signals = ["Business is active on Google Maps"];
  if ((lead.reviewCount ?? 0) >= 20) signals.push("High review activity");
  if (/group|locations|branches|tower|park|phase/i.test(source)) signals.push("Multi-location or operational complexity potential");
  if (websiteAudit?.trustSignals.length) signals.push("Already spending on visibility and trust assets");
  return dedupeStrings(signals);
}

function buildOperationalSignals(lead: GeneratedLeadCandidate, websiteAudit?: WebsiteAuditResult) {
  const signals: string[] = [];
  if ((lead.reviewCount ?? 0) >= 40) signals.push("High inbound volume likely");
  if (/locations|branches|group/i.test(`${lead.company} ${lead.category ?? ""}`.toLowerCase())) {
    signals.push("Multi-location coordination likely");
  }
  if (websiteAudit && !websiteAudit.hasLeadCapture) {
    signals.push("Manual inquiry handling likely");
  }
  return dedupeStrings(signals);
}

function recommendedActionsForType(type: OpportunityType, hasPhone: boolean, hasEmail: boolean) {
  const actions = [
    type === "website_opportunity"
      ? "Generate Website Pitch"
      : type === "crm_follow_up_opportunity"
        ? "Generate CRM Pitch"
        : "Generate Automation Pitch",
    hasPhone ? "Send WhatsApp" : "",
    hasEmail ? "Send Email" : "",
    "Add to Focus Queue",
    "Mark Interested",
    "Schedule Follow-up",
  ].filter(Boolean);

  return actions;
}

function nextBestActionForType(type: OpportunityType, hasPhone: boolean, hasEmail: boolean) {
  if (hasPhone) {
    return type === "website_opportunity"
      ? "Open with the website gap, then send a WhatsApp note while the signal is fresh."
      : "Use WhatsApp first, qualify current lead handling, and move qualified accounts into Focus Queue.";
  }

  if (hasEmail) {
    return "Use a short email anchored to the detected opportunity, then schedule a follow-up within 48 hours.";
  }

  return "Enrich contact coverage before outreach.";
}

function shouldRejectLead(lead: GeneratedLeadCandidate, hasPhone: boolean, hasEmail: boolean) {
  return Boolean(rejectionReasonForLead(lead, hasPhone, hasEmail));
}

function rejectionReasonForLead(lead: GeneratedLeadCandidate, hasPhone: boolean, hasEmail: boolean) {
  const category = lead.category ?? "";
  if (lead.isPermanentlyClosed) return "permanently closed";
  if (!(hasPhone || hasEmail || lead.website)) return "missing usable contact path";
  if (spamCategoryPatterns.some((pattern) => pattern.test(`${lead.company} ${category}`))) {
    return "low-signal or spam business";
  }
  if (
    category &&
    !relevantCategoryPatterns.some((pattern) => pattern.test(category)) &&
    !relevantCategoryPatterns.some((pattern) => pattern.test(lead.company))
  ) {
    return "irrelevant business category";
  }
  return "";
}

function detectIndustryFromText(value: string): SupportedIndustry {
  const text = value.toLowerCase();
  if (/real estate|property|realty|builder/.test(text)) return "real_estate";
  if (/clinic|doctor|medical|hospital|dental|health/.test(text)) return "clinic";
  if (/logistics|transport|shipping|delivery|freight/.test(text)) return "logistics";
  if (/agency|marketing|creative|studio|branding/.test(text)) return "agency";
  return "saas";
}

function toLeadPotential(score: number): LeadPotential {
  if (score >= 80) return "HOT";
  if (score >= 60) return "WARM";
  return "LOW PRIORITY";
}

function humanizeFlag(flag: OpportunityFlag) {
  switch (flag) {
    case "outdated_website":
      return "Outdated website";
    case "no_cta":
      return "No clear CTA";
    case "weak_conversion_flow":
      return "Weak conversion flow";
    case "low_trust_design":
      return "Low-trust design";
    case "no_website_opportunity":
      return "No website opportunity";
  }
}

function dedupeStrings(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function dedupeFlags(values: OpportunityFlag[]) {
  return [...new Set(values)];
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
