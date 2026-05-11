import { getDatabase } from "../db/client.js";
import { generateDailyLeads } from "./growth-engine/lead-source.js";
import { getLeadById, syncLeadWorkbook } from "./lead-service.js";
import { listLeadRecords } from "./lead-records.js";
import { enrichLead } from "./intelligence-service.js";
import { generateLeadPitch } from "./outreach-service.js";

const demoCompanies = ["UrbanNest Realty", "Zenith Clinics", "PrimeTax Advisory"] as const;

export async function hydrateWorkspaceOnStartup() {
  purgeKnownDemoLeads();
  const existingLeads = listLeadRecords();

  if (existingLeads.length === 0) {
    return;
  }

  for (const lead of existingLeads) {
    await ensureLeadDrafts(lead.id);
  }
}

function purgeKnownDemoLeads() {
  const db = getDatabase();
  const placeholders = demoCompanies.map(() => "?").join(", ");
  const companyRows = db
    .prepare(`SELECT id FROM companies WHERE name IN (${placeholders})`)
    .all(...demoCompanies) as Array<{ id: string }>;

  if (companyRows.length === 0) {
    return;
  }

  const deleteTransaction = db.transaction(() => {
    for (const row of companyRows) {
      const leads = db
        .prepare("SELECT id FROM leads WHERE company_id = ?")
        .all(row.id) as Array<{ id: string }>;

      for (const lead of leads) {
        db.prepare("DELETE FROM tasks WHERE linked_entity_type = 'lead' AND linked_entity_id = ?").run(lead.id);
        db.prepare("DELETE FROM outreach_messages WHERE lead_id = ?").run(lead.id);
        db.prepare("DELETE FROM lead_research WHERE lead_id = ?").run(lead.id);
        db.prepare("DELETE FROM leads WHERE id = ?").run(lead.id);
      }

      db.prepare("DELETE FROM companies WHERE id = ?").run(row.id);
    }
  });

  deleteTransaction();
}

async function ensureLeadDrafts(leadId: string) {
  let lead = getLeadById(leadId);

  if (!lead.intelligence) {
    lead = await enrichLead(leadId);
  }

  if (!lead.outreachHistory.some((item) => item.channel === "email")) {
    await generateLeadPitch(lead.id, "email");
    lead = getLeadById(lead.id);
  }

  if (!lead.outreachHistory.some((item) => item.channel === "whatsapp")) {
    await generateLeadPitch(lead.id, "whatsapp");
    lead = getLeadById(lead.id);
  }

  await syncLeadWorkbook("update", lead);
}
