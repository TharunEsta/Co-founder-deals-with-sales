import type { FounderProfile, LeadRecord, OutreachChannel, OutreachDraft } from "../../../shared/models.js";

const openers = [
  "I came across your business",
  "I was reviewing your website",
  "I noticed something interesting",
  "I had a quick look at your system",
] as const;

const closers = [
  "Would you be open to a quick call?",
  "Happy to share a quick idea if you're open.",
  "Let me know if you'd like a quick breakdown.",
  "Open to a short discussion?",
] as const;

const subjects = [
  "Idea for",
  "Suggestion for",
  "Improvement opportunity for",
  "About",
] as const;

export function generateSubject(lead: LeadRecord) {
  const index = seedIndex(lead.id, subjects.length);
  const selected = subjects[index];

  if (selected === "About") {
    return `About ${lead.companyName}`;
  }

  return `${selected} ${lead.companyName}`;
}

export function buildHumanPitch(
  founder: FounderProfile,
  lead: LeadRecord,
  channel: Extract<OutreachChannel, "email" | "whatsapp">,
  isFollowUp = false
) {
  const greetingTarget = lead.contactName?.trim() || lead.companyName;
  const problem = lead.intelligence?.mainProblem || lead.signalSummary || "a lead-conversion issue";
  const solution = lead.suggestedSolution
    ? `${lead.suggestedSolution.systemName}`
    : lead.intelligence?.pitchRecommendation || lead.pitchAngle || "a conversion-focused CRM and automation system";
  const revantaSite = founder.website.startsWith("http") ? founder.website : `https://${founder.website}`;
  const companyReference = lead.companyName;
  const leadSiteLine = lead.website ? `I reviewed ${lead.website} while looking into ${companyReference}.` : "";
  const benefitLine = conciseBenefit(problem, solution, companyReference);

  const body = [
    `Hi ${greetingTarget},`,
    "",
    isFollowUp
      ? `Following up because ${problem} still looks like a solvable bottleneck for ${companyReference}.`
      : `I came across ${companyReference} and noticed a likely gap around ${problem}.`,
    "",
    `The opportunity here is simple: ${benefitLine}`,
    "",
    `We usually solve this with ${solution}, tailored to the company’s workflow and follow-up process.`,
    "",
    leadSiteLine,
    leadSiteLine ? "" : null,
    channel === "email"
      ? `If this is relevant, I can share a short outline of how we would approach it for ${companyReference}.`
      : `If useful, I can send a short outline here for how we would approach it for ${companyReference}.`,
    "",
    `- ${founder.founderName}`,
    `Founder, ${founder.companyName}`,
    revantaSite,
    founder.emails[0] || "",
    founder.phone,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    subject: generateSubject(lead),
    body,
    personalizationSummary: `Professional outreach draft for ${lead.companyName}, focused on ${problem.toLowerCase()}.`,
  } satisfies Pick<OutreachDraft, "subject" | "body" | "personalizationSummary">;
}

function pick<T extends readonly string[]>(items: T, seed: string, offset: number) {
  return items[seedIndex(seed, items.length, offset)];
}

function seedIndex(value: string, length: number, offset = 0) {
  return Math.abs(hashCode(`${value}-${offset}`)) % length;
}

function hashCode(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return hash;
}

function conciseBenefit(problem: string, solution: string, companyName: string) {
  if (/follow-up|response/i.test(problem)) {
    return `improving follow-up speed and response discipline so ${companyName} converts more conversations into meetings`;
  }
  if (/call/i.test(problem)) {
    return `capturing more inbound intent and making sure serious calls do not get missed`;
  }
  if (/automation/i.test(problem)) {
    return `reducing manual work and making the sales or support process more consistent`;
  }
  return `removing friction in the workflow so ${companyName} can convert demand more consistently`;
}
