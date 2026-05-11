import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export function runMigrations(db: Database.Database) {
  const schemaPath = path.resolve(process.cwd(), "src", "main", "db", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf-8");
  db.exec(schemaSql);

  ensureColumn(db, "leads", "phone", "TEXT");
  ensureColumn(db, "leads", "owner_id", "TEXT NOT NULL DEFAULT 'tharun'");
  ensureColumn(db, "leads", "pipeline_value", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "priority", "TEXT NOT NULL DEFAULT 'LOW'");
  ensureColumn(db, "leads", "priority_score", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "escalation_level", "TEXT NOT NULL DEFAULT 'normal'");
  ensureColumn(db, "leads", "deal_narrative", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "leads", "flags_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "leads", "deal_stage", "TEXT NOT NULL DEFAULT 'new'");
  ensureColumn(db, "leads", "expected_value", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "deal_value", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "win_probability", "REAL NOT NULL DEFAULT 0.15");
  ensureColumn(db, "leads", "follow_up_due_date", "TEXT");
  ensureColumn(db, "leads", "follow_up_due_at", "TEXT");
  ensureColumn(db, "leads", "last_contacted_at", "TEXT");
  ensureColumn(db, "leads", "stage_entered_at", "TEXT");
  ensureColumn(db, "leads", "meeting_scheduled_at", "TEXT");
  ensureColumn(db, "leads", "proposal_sent_at", "TEXT");
  ensureColumn(db, "leads", "closed_at", "TEXT");
  ensureColumn(db, "leads", "follow_up_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "outbound_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "stuck_reason", "TEXT");
  ensureColumn(db, "leads", "recommended_next_step", "TEXT");
  ensureColumn(db, "leads", "primary_channel", "TEXT");
  ensureColumn(db, "leads", "next_action", "TEXT");
  ensureColumn(db, "leads", "next_action_due_at", "TEXT");
  ensureColumn(db, "leads", "founder_notes", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "leads", "pitch_text", "TEXT");
  ensureColumn(db, "leads", "signal_summary", "TEXT");
  ensureColumn(db, "lead_research", "industry", "TEXT");
  ensureColumn(db, "lead_research", "company_summary", "TEXT");
  ensureColumn(db, "lead_research", "main_problem", "TEXT");
  ensureColumn(db, "lead_research", "business_needs_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "pitch_recommendation", "TEXT");
  ensureColumn(db, "lead_research", "proposal_recommendation", "TEXT");
  ensureColumn(db, "lead_research", "solution_name", "TEXT");
  ensureColumn(db, "lead_research", "solution_features_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "solution_price_range", "TEXT");
  ensureColumn(db, "lead_research", "solution_service_line", "TEXT");
  ensureColumn(db, "lead_research", "next_best_action", "TEXT");
  ensureColumn(db, "lead_research", "extraction_source", "TEXT");
  ensureColumn(db, "lead_research", "has_website", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "lead_research", "website_url", "TEXT");
  ensureColumn(db, "lead_research", "has_phone", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "lead_research", "has_email", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "lead_research", "review_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "lead_research", "rating", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "lead_research", "business_category", "TEXT");
  ensureColumn(db, "lead_research", "business_location", "TEXT");
  ensureColumn(db, "lead_research", "lead_potential", "TEXT");
  ensureColumn(db, "lead_research", "opportunity_type", "TEXT");
  ensureColumn(db, "lead_research", "qualification_score", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "lead_research", "recommended_pitch", "TEXT");
  ensureColumn(db, "lead_research", "website_flags_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "website_findings_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "opportunity_signals_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "buying_signals_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "operational_signals_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "lead_research", "recommended_actions_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "outreach_messages", "personalization_summary", "TEXT");
  ensureColumn(db, "outreach_messages", "sent_at", "TEXT");
}

function ensureColumn(
  db: Database.Database,
  tableName: string,
  columnName: string,
  columnDefinition: string
) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  const exists = columns.some((column) => column.name === columnName);

  if (!exists) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
  }
}
