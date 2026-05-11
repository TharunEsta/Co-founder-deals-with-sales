import { randomUUID } from "node:crypto";
import { getDatabase } from "../db/client.js";
import type { FounderChatMessage, FounderChatResponse, WorkspaceSnapshot } from "../../shared/models.js";
import { OllamaProvider } from "./ai/ollama-provider.js";
import { getWorkspaceSnapshot } from "./workspace-service.js";

const CONVERSATION_ID = "founder-dashboard";

export async function askFounderQuestion(question: string): Promise<FounderChatResponse> {
  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    throw new Error("Enter a founder question first.");
  }

  ensureConversation();
  saveMessage("user", trimmedQuestion);

  const snapshot = getWorkspaceSnapshot();
  const groundedFacts = buildGroundedFacts(snapshot);
  const model = getFounderModel();

  try {
    const provider = new OllamaProvider();
    const response = await provider.completeChat({
      model,
      systemPrompt: buildSystemPrompt(snapshot, groundedFacts),
      userPrompt: trimmedQuestion,
    });

    const reply = response.content.trim() || buildFallbackReply(trimmedQuestion, snapshot, groundedFacts);
    saveMessage("assistant", reply);

    return {
      reply,
      groundedFacts,
      usedModel: model,
      usedFallback: false,
      generatedAt: new Date().toISOString(),
    };
  } catch {
    const reply = buildFallbackReply(trimmedQuestion, snapshot, groundedFacts);
    saveMessage("assistant", reply);

    return {
      reply,
      groundedFacts,
      usedModel: "grounded-local-fallback",
      usedFallback: true,
      generatedAt: new Date().toISOString(),
    };
  }
}

export function getFounderChatHistory(): FounderChatMessage[] {
  ensureConversation();
  const db = getDatabase();
  const rows = db
    .prepare(
      `
      SELECT id, role, content, created_at
      FROM messages
      WHERE conversation_id = ?
      ORDER BY datetime(created_at) ASC, rowid ASC
      LIMIT 24
      `
    )
    .all(CONVERSATION_ID) as Array<{
      id: string;
      role: "user" | "assistant";
      content: string;
      created_at: string;
    }>;

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  }));
}

function buildSystemPrompt(snapshot: WorkspaceSnapshot, groundedFacts: string[]) {
  const focusLeads = snapshot.topPriorityLeads
    .slice(0, 5)
    .map(
      (lead) =>
        `${lead.name}: ${lead.recommendedNextStep} | score ${lead.priorityScore} | escalation ${lead.escalationLevel}`
    )
    .join("\n");

  const serviceSummary = buildServiceSummary(snapshot)
    .slice(0, 6)
    .map(
      (item) =>
        `${item.service}: ${item.generated} leads, ${item.replies} replies, ${item.meetings} meetings, Rs ${item.pipelineValue.toLocaleString("en-IN")} pipeline`
    )
    .join("\n");

  return `
You are Vanta, a local founder operating advisor for a B2B services business.
Answer like a sharp CEO operator, not a generic chatbot.
Use only the provided workspace facts. Do not invent numbers or claim certainty you do not have.
Prefer concise, direct, decision-oriented answers.
When useful, recommend the next 2 to 4 revenue actions.

Business:
- Founder: ${snapshot.founderProfile.founderName}
- Company: ${snapshot.founderProfile.companyName}
- Services: ${snapshot.founderProfile.services.join(", ")}

Grounded workspace facts:
${groundedFacts.map((fact) => `- ${fact}`).join("\n")}

Top service summary:
${serviceSummary || "No service summary available."}

Top priority leads:
${focusLeads || "No top-priority leads available."}
  `.trim();
}

function buildGroundedFacts(snapshot: WorkspaceSnapshot) {
  const sourceSummary = buildSourceSummary(snapshot)
    .slice(0, 4)
    .map(
      (item) =>
        `${item.source}: ${item.generated} generated, ${item.sent} sent, ${item.replies} replies, ${item.meetings} meetings`
    );

  return [
    `${snapshot.summary.totalLeads} total leads are in the local workspace.`,
    `${snapshot.salesPerformance.outboundSent} outreach messages have been sent.`,
    `${snapshot.summary.replied} leads have replied.`,
    `${snapshot.salesPerformance.followUpsSent} follow-ups have been recorded.`,
    `${snapshot.salesPerformance.meetingsBooked} meetings have been booked.`,
    `${snapshot.salesPerformance.proposalsSent} proposals have been sent.`,
    `${snapshot.salesPerformance.dealsWon} deals are closed-won right now.`,
    `${snapshot.summary.overdueFollowUps} follow-ups are overdue.`,
    ...sourceSummary,
  ];
}

function buildFallbackReply(question: string, snapshot: WorkspaceSnapshot, groundedFacts: string[]) {
  const lower = question.toLowerCase();
  const bestSource = buildSourceSummary(snapshot)[0];
  const bestService = buildServiceSummary(snapshot)[0];

  if (lower.includes("source")) {
    return [
      bestSource
        ? `${bestSource.source} is the strongest source in the current local data with ${bestSource.generated} generated leads, ${bestSource.replies} replies, and ${bestSource.meetings} meetings.`
        : "No source pattern is visible yet in the local data.",
      "Next move:",
      "Double down on the best source, clear overdue follow-ups there first, and compare reply rate before adding new channels.",
    ].join("\n");
  }

  if (lower.includes("service") || lower.includes("requirements")) {
    return [
      bestService
        ? `${bestService.service} is the strongest service wedge right now with ${bestService.generated} aligned leads and Rs ${bestService.pipelineValue.toLocaleString("en-IN")} open pipeline.`
        : "No service wedge is dominant yet in the local data.",
      `Requirements showing up most often: ${collectTopRequirements(snapshot).join(", ") || "not enough enriched requirements yet"}.`,
      "Next move:",
      "Lead with one primary service wedge and one backup wedge instead of selling the full catalog on every conversation.",
    ].join("\n");
  }

  return [
    `Right now you have ${snapshot.summary.totalLeads} leads, ${snapshot.salesPerformance.outboundSent} sent messages, ${snapshot.summary.replied} replies, ${snapshot.salesPerformance.meetingsBooked} meetings, and ${snapshot.salesPerformance.dealsWon} closed deals in the live local workspace.`,
    groundedFacts.slice(0, 3).join(" "),
    "Next move:",
    `${snapshot.summary.overdueFollowUps} overdue follow-ups should be cleared before chasing brand-new cold leads.`,
    `${snapshot.topPriorityLeads[0]?.name || "Top-ranked leads"} should be pushed toward a meeting or proposal immediately.`,
  ].join("\n");
}

function buildSourceSummary(snapshot: WorkspaceSnapshot) {
  const map = new Map<string, { source: string; generated: number; sent: number; replies: number; meetings: number }>();
  for (const lead of snapshot.leads) {
    const source = normalizeLabel(lead.source || "manual");
    const current = map.get(source) ?? { source, generated: 0, sent: 0, replies: 0, meetings: 0 };
    current.generated += 1;
    if (lead.status !== "new") {
      current.sent += 1;
    }
    if (["replied", "meeting_scheduled", "proposal_sent", "negotiation", "won"].includes(lead.dealStage)) {
      current.replies += 1;
    }
    if (lead.dealStage === "meeting_scheduled") {
      current.meetings += 1;
    }
    map.set(source, current);
  }
  return [...map.values()].sort((a, b) => b.generated - a.generated || b.meetings - a.meetings);
}

function buildServiceSummary(snapshot: WorkspaceSnapshot) {
  const services = snapshot.founderProfile.services.map((service) => ({
    service,
    generated: 0,
    replies: 0,
    meetings: 0,
    pipelineValue: 0,
  }));

  for (const lead of snapshot.leads) {
    const service = classifyLeadService(lead);
    const row = services.find((item) => item.service === service);
    if (!row) {
      continue;
    }
    row.generated += 1;
    if (["replied", "meeting_scheduled", "proposal_sent", "negotiation", "won"].includes(lead.dealStage)) {
      row.replies += 1;
    }
    if (lead.dealStage === "meeting_scheduled") {
      row.meetings += 1;
    }
    if (lead.dealStage !== "lost") {
      row.pipelineValue += lead.pipelineValue;
    }
  }

  return services.sort((a, b) => b.pipelineValue - a.pipelineValue || b.generated - a.generated);
}

function classifyLeadService(lead: WorkspaceSnapshot["leads"][number]) {
  const haystack = [
    lead.suggestedSolution?.serviceLine,
    lead.suggestedSolution?.systemName,
    lead.intelligence?.mainProblem,
    lead.intelligence?.companySummary,
    lead.signalSummary,
    lead.pitchAngle,
    lead.niche,
    lead.whyRelevant,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (matchesAny(haystack, ["voice", "call bot", "phone", "ivr"])) {
    return "Voice AI System";
  }
  if (matchesAny(haystack, ["call intelligence", "call tracking", "call analysis", "missed call"])) {
    return "Call Intelligence Platform";
  }
  if (matchesAny(haystack, ["rag", "knowledge base", "knowledge", "docs search"])) {
    return "Knowledge Base AI (RAG System)";
  }
  if (matchesAny(haystack, ["document", "qa system", "pdf", "invoice", "forms"])) {
    return "Document AI System (QA System)";
  }
  if (matchesAny(haystack, ["chat", "support", "assistant", "customer support"])) {
    return "Custom AI System (Chat + Support)";
  }
  if (matchesAny(haystack, ["crm", "erp", "internal", "workflow", "operations"])) {
    return "Internal Software Systems / ERP / CRM";
  }
  if (matchesAny(haystack, ["saas", "product"])) {
    return "SaaS Product Development";
  }
  if (matchesAny(haystack, ["mobile", "android", "ios", "app"])) {
    return "Mobile Applications";
  }
  if (matchesAny(haystack, ["3d", "interactive", "three.js", "immersive"])) {
    return "3D / Interactive Web";
  }
  if (matchesAny(haystack, ["website", "web app", "portal", "dashboard"])) {
    return "Custom Web Applications";
  }
  return "AI Automation System";
}

function collectTopRequirements(snapshot: WorkspaceSnapshot) {
  const counts = new Map<string, number>();
  for (const lead of snapshot.leads) {
    for (const need of lead.intelligence?.needs ?? []) {
      counts.set(need, (counts.get(need) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([need]) => need);
}

function ensureConversation() {
  const db = getDatabase();
  db.prepare(
    `
    INSERT INTO conversations (id, title, tone, summary)
    VALUES (@id, @title, @tone, @summary)
    ON CONFLICT(id) DO NOTHING
    `
  ).run({
    id: CONVERSATION_ID,
    title: "Founder Dashboard Chat",
    tone: "sales-killer",
    summary: "Grounded founder chat for the dashboard.",
  });
}

function saveMessage(role: "user" | "assistant", content: string) {
  const db = getDatabase();
  db.prepare(
    `
    INSERT INTO messages (id, conversation_id, role, content, metadata_json)
    VALUES (@id, @conversationId, @role, @content, '{}')
    `
  ).run({
    id: randomUUID(),
    conversationId: CONVERSATION_ID,
    role,
    content,
  });

  db.prepare(
    `
    UPDATE conversations
    SET updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
    `
  ).run(CONVERSATION_ID);
}

function getFounderModel() {
  const db = getDatabase();
  return (
    (
      db.prepare("SELECT value FROM app_settings WHERE key = 'ai.model.founder'").get() as
        | { value: string }
        | undefined
    )?.value ?? "mistral:7b"
  );
}

function normalizeLabel(value: string) {
  return value
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || "Manual";
}

function matchesAny(text: string, needles: string[]) {
  return needles.some((needle) => text.includes(needle));
}
