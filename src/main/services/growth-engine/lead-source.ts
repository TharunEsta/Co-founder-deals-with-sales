import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import type {
  DailyLeadGenerationResult,
  GeneratedLeadCandidate,
  LeadInput,
  LeadRecord,
  LeadIntelligence,
  SupportedIndustry,
} from "../../../shared/models.js";
import { getDatabase } from "../../db/client.js";
import { enrichLead } from "../intelligence-service.js";
import { createLead, getLeadById } from "../lead-service.js";
import { analyzeLeadProfile } from "./analyzer.js";
import {
  applyQualificationToIntelligence,
  auditWebsite,
  qualifyOpportunity,
  type OpportunityQualification,
} from "./opportunity-engine.js";
import { buildSolutionRecommendation } from "./solution-engine.js";
import { persistLeadIntelligence } from "../intelligence-service.js";

const execFileAsync = promisify(execFile);

const defaultQueries = [
  "real estate agencies Hyderabad India",
  "multi speciality clinics Hyderabad India",
  "tax advisory firms Bengaluru India",
  "logistics companies Pune India",
  "digital marketing agencies Mumbai India",
  "dental clinics Bengaluru India",
  "property consultants Gurgaon India",
  "logistics services Chennai India",
  "immigration consultants Hyderabad India",
  "chartered accountants Mumbai India",
  "skin clinics Pune India",
  "marketing agencies Bengaluru India",
  "property management companies Dubai UAE",
  "dental clinics Dubai UAE",
  "logistics companies Singapore",
  "accounting firms Singapore",
  "real estate agencies London UK",
  "private medical clinics London UK",
  "digital agencies Toronto Canada",
  "logistics companies Toronto Canada",
  "property management companies Sydney Australia",
  "medical clinics Sydney Australia",
  "real estate agencies New York USA",
  "immigration consultants New York USA",
] as const;

type RawMapsLead = {
  company: string;
  website?: string;
  location?: string;
  category?: string;
  rating?: number;
  reviewCount?: number;
  phone?: string;
  isPermanentlyClosed?: boolean;
};

export async function generateDailyLeads(customQueries?: string[]): Promise<DailyLeadGenerationResult> {
  const queries = customQueries?.length ? customQueries : [...defaultQueries];
  const inserted: LeadRecord[] = [];

  let fetched = 0;
  let skipped = 0;

  for (const query of queries) {
    console.log("=================================");
    console.log("RUNNING QUERY:", query);

    const scraped = await scrapeGoogleMaps(query);

    console.log("SCRAPED RESULTS COUNT:", scraped.length);
    console.log("SCRAPED RESULTS:", scraped);

    fetched += scraped.length;

    for (const rawLead of scraped) {
      const normalized = normalizeGoogleMapsLead(rawLead);

      console.log("NORMALIZED LEAD:", normalized);

      if (!normalized) {
        skipped += 1;
        continue;
      }

      const websiteSignals = normalized.website
        ? await fetchWebsiteQualificationSignals(normalized.website)
        : emptyWebsiteSignals();

      const websiteAudit = normalized.website
        ? auditWebsite(normalized.website, websiteSignals.html, websiteSignals.text)
        : undefined;

      const candidate = {
        ...normalized,
        phone: normalized.phone || websiteSignals.phone,
        email: normalized.email || websiteSignals.email,
      };

      const qualification = qualifyOpportunity(candidate, websiteAudit);

      console.log("QUALIFICATION:", qualification);

      const rejected = await shouldRejectLead(candidate, qualification);

      console.log("REJECTED:", rejected);

      if (rejected) {
        skipped += 1;
        continue;
      }

      console.log("CREATING LEAD:", candidate.company);

      const created = await createLead(toLeadInput(candidate, qualification));

      console.log("LEAD CREATED:", created);

      console.log("PERSISTING QUALIFICATION");

      persistInitialQualification(created, qualification, websiteSignals.text);

      console.log("QUALIFICATION PERSISTED");

      console.log("ENRICHING LEAD:", created.id);

      const enriched = await enrichLead(created.id);

      console.log("ENRICHED:", enriched);

      inserted.push(getLeadById(enriched.id));

      await delay(900);
    }
  }

  return {
    fetched,
    inserted: inserted.length,
    skipped,
    leads: inserted,
    queries,
  };
}

export async function scrapeGoogleMaps(query: string): Promise<GeneratedLeadCandidate[]> {
  const command = await resolvePlaywrightCommand();
  const [executable, ...prefixArgs] = command;
  const script = buildPlaywrightScript();

  try {
    const { stdout } = await execFileAsync(
      executable,
      [...prefixArgs, "-e", script, query],
      {
        windowsHide: true,
        timeout: 120000,
        maxBuffer: 1024 * 1024 * 4,
        env: {
          ...process.env,
          NODE_PATH: resolveNodeModulesPath(),
        },
      }
    );

    return parseScrapedLeads(stdout);
  } catch (error) {
    const stdout = typeof error === "object" && error && "stdout" in error ? String((error as { stdout?: string }).stdout ?? "") : "";
    const parsed = parseScrapedLeads(stdout);

    if (parsed.length > 0) {
      return parsed;
    }

    console.warn(`Lead scrape failed for query "${query}". Continuing with no results.`, summarizeScrapeError(error));
    return [];
  }
}

function parseScrapedLeads(stdout: string) {
  const parsed = JSON.parse(stdout.trim() || "[]") as RawMapsLead[];
  return parsed
    .map(normalizeGoogleMapsLead)
    .filter((lead): lead is GeneratedLeadCandidate => Boolean(lead));
}

function summarizeScrapeError(error: unknown) {
  if (!(error instanceof Error)) {
    return "Unknown scrape failure";
  }

  const signal =
    typeof error === "object" && error && "signal" in error
      ? String((error as { signal?: string | null }).signal ?? "")
      : "";

  return signal ? `${error.message} (${signal})` : error.message;
}

function normalizeGoogleMapsLead(rawLead: RawMapsLead): GeneratedLeadCandidate | null {
  const company = rawLead.company?.trim();
  const website = normalizeWebsite(rawLead.website ?? "");
  const location = rawLead.location?.trim() ?? "";

  if (!company) {
    return null;
  }

  return {
    company,
    website,
    location,
    source: "google_maps",
    category: rawLead.category?.trim(),
    rating: rawLead.rating ?? 0,
    reviewCount: rawLead.reviewCount ?? 0,
    phone: normalizePhone(rawLead.phone ?? ""),
    email: "",
    isPermanentlyClosed: rawLead.isPermanentlyClosed ?? false,
  };
}

async function shouldRejectLead(lead: GeneratedLeadCandidate, qualification: OpportunityQualification) {
  if (qualification.shouldReject || looksLowSignal(lead)) {
    return true;
  }

  const db = getDatabase();
  const existing = db
    .prepare(
      `
      SELECT l.id
      FROM leads l
      INNER JOIN companies c ON c.id = l.company_id
      WHERE lower(c.name) = lower(@company) OR (@website <> '' AND lower(IFNULL(c.website, '')) = lower(@website))
      LIMIT 1
      `
    )
    .get({
      company: lead.company,
      website: lead.website,
    }) as { id: string } | undefined;

  return Boolean(existing);
}

function looksLowSignal(lead: GeneratedLeadCandidate) {
  const company = lead.company.toLowerCase();
  const category = (lead.category ?? "").toLowerCase();
  return (
    /freelancer|individual|personal|artist|photographer|plumber|electrician|barber|salon/.test(company) ||
    /freelancer|sole|artist|barber/.test(category)
  );
}

function toLeadInput(lead: GeneratedLeadCandidate, qualification: OpportunityQualification): LeadInput {
  const { city, country } = splitLocation(lead.location);
  const industry = qualification.industry;
  const expectedValue = estimateExpectedValue(industry);
  const priority =
    qualification.leadPotential === "HOT" ? "HIGH" : qualification.leadPotential === "WARM" ? "MEDIUM" : "LOW";

  return {
    ownerId: "tharun",
    companyName: lead.company,
    source: lead.source,
    contactName: "",
    role: "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    niche: industry,
    website: lead.website,
    city,
    country,
    contactPath: `Google Maps | ${lead.location || "Location pending"}`,
    status: "new",
    score: qualification.qualificationScore,
    priority,
    priorityScore: qualification.qualificationScore,
    escalationLevel: qualification.leadPotential === "HOT" ? "high" : qualification.leadPotential === "WARM" ? "attention" : "normal",
    dealNarrative: `${qualification.opportunityType.replaceAll("_", " ")} | ${qualification.websiteFindings[0] ?? qualification.buyingSignals[0] ?? "Opportunity detected from Google Maps"}`,
    flags: [],
    dealStage: "new",
    expectedValue: qualification.opportunityType === "high_value_lead" ? expectedValue + 2000 : expectedValue,
    dealValue: qualification.opportunityType === "high_value_lead" ? expectedValue + 2000 : expectedValue,
    winProbability: qualification.qualificationScore >= 80 ? 0.22 : qualification.qualificationScore >= 60 ? 0.16 : 0.1,
    pipelineValue: qualification.opportunityType === "high_value_lead" ? expectedValue + 2000 : expectedValue,
    followUpDueDate: "",
    followUpDueAt: "",
    nextAction: qualification.nextBestAction,
    nextActionDueAt: "",
    founderNotes: [
      lead.rating ? `Google Maps rating: ${lead.rating}` : "",
      qualification.reviewCount ? `Reviews: ${qualification.reviewCount}` : "",
      qualification.websiteFindings[0] ?? "",
    ].filter(Boolean).join(" | "),
    pitchAngle: qualification.opportunityType.replaceAll("_", " "),
    pitchText: "",
    whyRelevant: qualification.recommendedPitch,
    signalSummary: qualification.opportunitySignals.join(" | ") || "Google Maps opportunity detected",
    stageEnteredAt: new Date().toISOString(),
    meetingScheduledAt: "",
    proposalSentAt: "",
    closedAt: "",
    followUpCount: 0,
    outboundCount: 0,
    stuckReason: "",
    recommendedNextStep: qualification.nextBestAction,
  };
}

function detectIndustryFromText(value: string): SupportedIndustry {
  const text = value.toLowerCase();
  if (/real estate|property|realty/.test(text)) return "real_estate";
  if (/clinic|doctor|medical|hospital|dental/.test(text)) return "clinic";
  if (/logistics|transport|shipping|delivery|freight/.test(text)) return "logistics";
  if (/agency|marketing|creative|studio/.test(text)) return "agency";
  return "saas";
}

function estimateExpectedValue(industry: SupportedIndustry) {
  switch (industry) {
    case "real_estate":
    case "logistics":
      return 4500;
    case "clinic":
      return 3500;
    case "agency":
      return 3000;
    case "saas":
    default:
      return 5000;
  }
}

function normalizeWebsite(website: string) {
  const trimmed = website.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function normalizePhone(value: string) {
  if (!value) return "";
  const digits = value.replace(/[^\d+]/g, "");
  return digits.length >= 8 ? digits : "";
}

function emptyWebsiteSignals() {
  return { html: "", text: "", email: "", phone: "" };
}

async function fetchWebsiteQualificationSignals(url: string) {
  try {
    const response = await fetch(normalizeWebsite(url), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 Vanta/1.0",
      },
    });

    if (!response.ok) {
      return emptyWebsiteSignals();
    }

    const html = await response.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<\/(p|div|section|article|h1|h2|h3|li|br)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return {
      html,
      text,
      email: extractEmail(html) || extractEmail(text),
      phone: normalizePhone(extractPhone(html) || extractPhone(text)),
    };
  } catch {
    return emptyWebsiteSignals();
  }
}

function extractEmail(value: string) {
  const match = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match?.[0] ?? "";
}

function extractPhone(value: string) {
  const match = value.match(/(?:\+?\d[\d\s().-]{7,}\d)/);
  return match?.[0] ?? "";
}

function persistInitialQualification(lead: LeadRecord, qualification: OpportunityQualification, pageText: string) {
  const base = analyzeLeadProfile(lead, pageText);
  const intelligence = applyQualificationToIntelligence(base, qualification) as LeadIntelligence;
  const solution = buildSolutionRecommendation(intelligence);
  persistLeadIntelligence(lead.id, intelligence, solution);
}

function splitLocation(location: string) {
  const parts = location.split(",").map((item) => item.trim()).filter(Boolean);
  return {
    city: parts[0] ?? "",
    country: parts[parts.length - 1] ?? "",
  };
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolvePlaywrightCommand() {
  const bundledNode = path.join(
    os.homedir(),
    ".cache",
    "codex-runtimes",
    "codex-primary-runtime",
    "dependencies",
    "node",
    "bin",
    "node.exe"
  );

  return [bundledNode];
}
 
export type OutreachDraft = {
  leadId: string;
  channel: "email" | "whatsapp";
  subject?: string;
  message: string;
  nextAction: string;
  followUpAt: string;
};

export async function executeLeadActivation(lead: LeadRecord) {
  const drafts = generateOutreachDrafts(lead);

  persistOutreachDrafts(lead.id, drafts);

  createExecutionTasks(lead, drafts);

  updateLeadExecutionState(lead.id, drafts);

  return drafts;
}

function generateOutreachDrafts(lead: LeadRecord): OutreachDraft[] {
  const company = lead.companyName || "your company";
  const niche = lead.niche || "business";
  const website = lead.website || "";

  const problemLine = buildProblemLine(lead);

  const emailDraft: OutreachDraft = {
    leadId: lead.id,
    channel: "email",
    subject: `${company} — quick idea to improve lead conversion`,
    message:
      `Hi,\n\n` +
      `I came across ${company} while reviewing ${niche} businesses.\n\n` +
      `${problemLine}\n\n` +
      `We help companies build structured systems for lead handling, follow-ups, pipeline visibility, and conversion workflows so high-intent opportunities don't get lost.\n\n` +
      `I recorded a few observations specific to ${company} and can walk you through them in 10 minutes.\n\n` +
      `Would you be open to a quick discussion this week?\n\n` +
      `— Tharun\nRevanta AI\n${website}`,
    nextAction: "Send personalized email",
    followUpAt: buildFollowupDate(2),
  };

  const whatsappDraft: OutreachDraft = {
    leadId: lead.id,
    channel: "whatsapp",
    message:
      `Hey — I was reviewing ${company} and noticed a few areas where lead handling and follow-ups could likely be improved.\n\n` +
      `We build AI-driven systems that help businesses respond faster, track opportunities properly, and reduce missed conversions.\n\n` +
      `Happy to share a few ideas specific to your workflow if useful.`,
    nextAction: "Send WhatsApp introduction",
    followUpAt: buildFollowupDate(1),
  };

  return [emailDraft, whatsappDraft];
}

function persistOutreachDrafts(leadId: string, drafts: OutreachDraft[]) {
  const db = getDatabase();

  const insert = db.prepare(`
    INSERT INTO outreach_messages (
      id,
      lead_id,
      channel,
      subject,
      body,
      created_at,
      approval_status
    )
    VALUES (
      @id,
      @leadId,
      @channel,
      @subject,
      @body,
      @createdAt,
      @approvalStatus
    )
  `);

  for (const draft of drafts) {
    insert.run({
      id: crypto.randomUUID(),
      leadId,
      channel: draft.channel,
      subject: draft.subject || "",
      body: draft.message,
      createdAt: new Date().toISOString(),
      approvalStatus: "pending",
    });
  }
}

function createExecutionTasks(
  lead: LeadRecord,
  drafts: OutreachDraft[]
) {
  const db = getDatabase();

  const insert = db.prepare(`
    INSERT INTO activity_events (
      id,
      lead_id,
      type,
      description,
      created_at
    )
    VALUES (
      @id,
      @leadId,
      @type,
      @description,
      @createdAt
    )
  `);

  for (const draft of drafts) {
    insert.run({
      id: crypto.randomUUID(),
      leadId: lead.id,
      type: "execution_task",
      description: draft.nextAction,
      createdAt: new Date().toISOString(),
    });
  }
}

function updateLeadExecutionState(
  leadId: string,
  drafts: OutreachDraft[]
) {
  const db = getDatabase();

  const nextFollowup =
    drafts
      .map((draft) => draft.followUpAt)
      .sort()[0] || "";

  db.prepare(`
    UPDATE leads
    SET
      next_action = @nextAction,
      follow_up_due_at = @followUpAt,
      recommended_next_step = @recommendedNextStep
    WHERE id = @leadId
  `).run({
    leadId,
    nextAction: drafts[0]?.nextAction || "",
    followUpAt: nextFollowup,
    recommendedNextStep: drafts[0]?.nextAction || "",
  });
}

function buildProblemLine(lead: LeadRecord) {
  const niche = (lead.niche || "").toLowerCase();

  if (niche.includes("clinic")) {
    return "Many clinics lose potential appointments because inquiries and follow-ups aren't handled consistently.";
  }

  if (niche.includes("real_estate")) {
    return "A lot of real estate teams lose high-intent buyers because response speed and follow-up tracking break down.";
  }

  if (niche.includes("agency")) {
    return "Most agencies already generate interest, but operational follow-up gaps reduce conversions.";
  }

  return "Many businesses lose revenue not because of lack of demand, but because operational follow-up systems are fragmented.";
}

function buildFollowupDate(days: number) {
  const date = new Date();

  date.setDate(date.getDate() + days);

  return date.toISOString();
}
function resolveEdgeExecutablePath() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];

  return candidates.find((candidate) => fs.existsSync(candidate)) ?? "";
}

function resolveNodeModulesPath() {
  return path.join(
    os.homedir(),
    ".cache",
    "codex-runtimes",
    "codex-primary-runtime",
    "dependencies",
    "node",
    "node_modules"
  );
}

function buildPlaywrightScript() {
return String.raw`
const { chromium } = require("playwright");

const fs = require("node:fs");

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const edgeExecutablePath = ${JSON.stringify(resolveEdgeExecutablePath())};

(async () => {
  const query = process.argv[1];
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });

  try {
    const searchUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
    await page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await dismissConsent(page);
    await ensureSearchState(page, query);
    await page.waitForTimeout(5000);

    const resultsPanel = page.locator('div[role="feed"]').first();
    if (await resultsPanel.count()) {
      for (let index = 0; index < 8; index += 1) {
        await resultsPanel.evaluate((node) => node.scrollBy(0, 1800));
        await delay(1200);
      }
    }
    await page.waitForLoadState("domcontentloaded");

await page.waitForTimeout(10000);

console.log("CURRENT URL:", page.url());

const bodyText = await page.evaluate(() => {
  return document.body.innerText.slice(0, 1500);
});

console.log("BODY TEXT:", bodyText);

const items = await page.evaluate(() => {
  const links = Array.from(document.querySelectorAll("a"));

  const placeLinks = links.filter((a) => {
    const href = a.href || "";
    return href.includes("/place/");
  });

  return placeLinks.slice(0, 40).map((a) => {
    const href = a.href || "";

    const container =
      a.closest("div") ||
      a.parentElement;

    const text = container?.textContent || "";

    const lines = text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const reviewMatch = text.match(/(\d[\d,]*)\s*reviews?/i);

    const ratingMatch = text.match(/\b\d\.\d\b/);

    return {
      company: lines[0] || "",
      rating: ratingMatch ? Number(ratingMatch[0]) : 0,
      reviewCount: reviewMatch
        ? Number(reviewMatch[1].replace(/,/g, ""))
        : 0,
      category: lines[1] || "",
      location: lines.slice(-2).join(", "),
      placeUrl: href,
    };
  }).filter((item) => item.placeUrl);
});

console.log("EXTRACTED ITEMS:", items.length);

    const output = [];
    for (const item of items) {
      if (!item.company) continue;
      try {
        await page.goto(item.placeUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(1800);
        const website = await page.locator('a[data-item-id="authority"], a[href^="http"]').evaluateAll((nodes) => {
          const match = nodes.find((node) => {
            const href = node.getAttribute("href") || "";
            return href.startsWith("http") && !href.includes("google.");
          });
          return match ? match.getAttribute("href") || "" : "";
        });
        const phone = await page.locator('button[data-item-id^="phone:"], a[href^="tel:"]').evaluateAll((nodes) => {
          const match = nodes.find(Boolean);
          const text = match ? (match.textContent || match.getAttribute("href") || "") : "";
          return text.trim();
        });
        const permanentlyClosed = await page.locator('span:has-text("Permanently closed"), div:has-text("Permanently closed")').count().catch(() => 0);

        output.push({
          company: item.company,
          rating: item.rating,
          reviewCount: item.reviewCount,
          category: item.category,
          location: item.location,
          website,
          phone,
          isPermanentlyClosed: permanentlyClosed > 0,
        });
      } catch {}
      await delay(1200);
    }

    console.log(JSON.stringify(output));
  } catch (error) {
    console.log(JSON.stringify([]));
  } finally {
    await browser.close();
  }
})();

async function launchBrowser() {
  try {
    if (edgeExecutablePath && fs.existsSync(edgeExecutablePath)) {
      return await chromium.launch({
        executablePath: edgeExecutablePath,
        headless: false,
      });
    }
    return await chromium.launch({ channel: "msedge", headless: false });
  } catch {
    return await chromium.launch({ headless: false });
  }
}

async function dismissConsent(page) {
  const buttons = [
    'button:has-text("Accept all")',
    'button:has-text("I agree")',
    'button:has-text("Accept")'
  ];

  for (const selector of buttons) {
    try {
      const button = page.locator(selector).first();
      if (await button.isVisible({ timeout: 2000 })) {
        await button.click();
        await page.waitForTimeout(1200);
        return;
      }
    } catch {}
  }
}

async function ensureSearchState(page, query) {
  const candidates = [
    'input[aria-label*="Search Google Maps"]',
    'input[aria-label*="Google Maps"]',
    'input#searchboxinput',
    'input[placeholder*="Search Google Maps"]',
  ];

  for (const selector of candidates) {
    try {
      const input = page.locator(selector).first();

      await input.waitFor({
        state: "visible",
        timeout: 6000,
      });

      const currentValue = await input.inputValue().catch(() => "");

      if (
        !currentValue ||
        currentValue.trim().toLowerCase() !== query.trim().toLowerCase()
      ) {
        await input.click({ timeout: 2000 });
        await input.fill(query, { timeout: 3000 });
        await page.keyboard.press("Enter");
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(6000);
      }

      return;
    } catch {}
  }
throw new Error("Google Maps search box was not found.");
}
`;
}