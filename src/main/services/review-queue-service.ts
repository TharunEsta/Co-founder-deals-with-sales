import type { ReviewQueueBuildInput, ReviewQueueItem } from "../../shared/models.js";
import { prepareGeneratedMessage } from "./communication-service.js";
import { evaluateLead } from "./enforcement-engine.js";
import { generateDailyLeads } from "./growth-engine/lead-source.js";
import { getLeadById } from "./lead-service.js";
import { listLeadRecords } from "./lead-records.js";
import { enrichLead } from "./intelligence-service.js";

export async function buildReviewQueue(
  input: ReviewQueueBuildInput = {}
): Promise<ReviewQueueItem[]> {
  const targetCount = clamp(input.targetCount ?? 20, 10, 50);
  let freshResult:
    | {
        fetched: number;
        inserted: number;
      }
    | undefined;

  if (input.fetchFreshLeads) {
    const result = await generateDailyLeads();
    freshResult = {
      fetched: result.fetched,
      inserted: result.inserted,
    };
  }

  const leads = listLeadRecords()
    .filter((lead) => !["won", "lost"].includes(lead.status))
    .sort(compareByOutreachReadiness)
    .slice(0, targetCount);

  if (leads.length === 0) {
    if (input.fetchFreshLeads && freshResult && freshResult.fetched === 0) {
      throw new Error(
        "Lead hunting returned no Google Maps results right now. Check your internet connection, then try again in a minute."
      );
    }

    if (input.fetchFreshLeads && freshResult && freshResult.fetched > 0 && freshResult.inserted === 0) {
      throw new Error(
        "Lead hunting ran, but every result was filtered out as duplicate or low-signal. Try again after expanding the search mix."
      );
    }

    return [];
  }

  const maxDealValue = Math.max(
    1,
    ...leads.map((lead) => Math.max(lead.dealValue, lead.expectedValue, lead.pipelineValue, 0))
  );

  const queue: ReviewQueueItem[] = [];

  for (const lead of leads) {
    const hydratedLead = lead.intelligence ? lead : await enrichLead(lead.id);
    const latest = getLeadById(hydratedLead.id);
    if (!latest.email.trim() && !latest.phone.trim()) {
      continue;
    }
    const evaluation = evaluateLead(latest, maxDealValue);
    const emailDraft = await prepareGeneratedMessage({
      leadId: latest.id,
      channel: "email",
      context: evaluation.recommendedNextStep,
    });
    const whatsappDraft = await prepareGeneratedMessage({
      leadId: latest.id,
      channel: "whatsapp",
      context: evaluation.recommendedNextStep,
    });

    queue.push({
      lead: latest,
      emailDraft,
      whatsappDraft,
      recommendedChannel: latest.phone ? "whatsapp" : "email",
      rationale: [
        `${latest.intelligence?.leadPotential ?? latest.priority} | ${latest.intelligence?.qualificationScore ?? latest.priorityScore}/100`,
        latest.intelligence?.opportunityType?.replaceAll("_", " ") || latest.intelligence?.mainProblem || latest.signalSummary,
        evaluation.recommendedNextStep,
      ]
        .filter(Boolean)
        .join(" | "),
      nextBestAction: latest.intelligence?.nextBestAction || evaluation.recommendedNextStep,
      opportunityType: latest.intelligence?.opportunityType ?? "",
    });
  }

  return queue.slice(0, targetCount);
}

function compareByOutreachReadiness(a: ReturnType<typeof listLeadRecords>[number], b: ReturnType<typeof listLeadRecords>[number]) {
  const scoreDelta = b.score - a.score;
  if (scoreDelta !== 0) {
    return scoreDelta;
  }

  const priorityDelta = b.priorityScore - a.priorityScore;
  if (priorityDelta !== 0) {
    return priorityDelta;
  }

  const contactabilityDelta = contactabilityRank(b) - contactabilityRank(a);
  if (contactabilityDelta !== 0) {
    return contactabilityDelta;
  }

  return b.pipelineValue - a.pipelineValue;
}

function contactabilityRank(lead: ReturnType<typeof listLeadRecords>[number]) {
  if (lead.phone && lead.email) return 3;
  if (lead.phone || lead.email) return 2;
  if (lead.website) return 1;
  return 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
