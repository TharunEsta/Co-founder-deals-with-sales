import type { FounderProfile, LeadRecord, OutreachChannel } from "../../../shared/models.js";

const followUpDelays = [2, 3, 7] as const;

export function buildFollowUpCopy(
  founder: FounderProfile,
  lead: LeadRecord,
  channel: Extract<OutreachChannel, "email" | "whatsapp">
) {
  const sentCount = lead.outreachHistory.filter((item) => item.status === "sent").length;
  const stage = Math.min(sentCount, followUpDelays.length - 1);
  const days = followUpDelays[stage];
  const problem = lead.intelligence?.mainProblem || lead.signalSummary || "conversion leakage";
  const solution = lead.suggestedSolution?.systemName || "the Revanta system I mentioned";
  const firstName = lead.contactName || lead.companyName;

  return {
    daysUntilNextFollowUp: followUpDelays[Math.min(stage + 1, followUpDelays.length - 1)],
    subject: sentCount >= 2 ? `Closing the loop on ${lead.companyName}` : `Following up on ${lead.companyName}`,
    body: [
      `Hi ${firstName},`,
      "",
      sentCount >= 2
        ? `Closing the loop from my side. I still believe ${problem} is creating unnecessary friction for ${lead.companyName}.`
        : `Following up because ${problem} still looks like a meaningful bottleneck for ${lead.companyName}.`,
      "",
      sentCount >= 2
        ? `If helpful, I can still show you the simplest way we would approach solving it.`
        : `The approach I had in mind is ${solution}, which usually helps teams respond faster and convert more consistently.`,
      "",
      channel === "email"
        ? `If this is relevant, I can send a short breakdown or coordinate a quick call.`
        : `If this is relevant, I can send a short breakdown here or coordinate a quick call.`,
      "",
      `- ${founder.founderName}`,
      `Founder, ${founder.companyName}`,
    ].join("\n"),
    followUpDate: addDays(baseContactDate(lead), days),
  };
}

function baseContactDate(lead: LeadRecord) {
  return lead.lastContactedAt || new Date().toISOString().slice(0, 10);
}

function addDays(dateValue: string, days: number) {
  const base = new Date(`${dateValue}T00:00:00`);
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}
