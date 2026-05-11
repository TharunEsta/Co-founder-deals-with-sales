import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { founderProfileSeed } from "../seeds/founder-profile.js";
import { runMigrations } from "./migrations.js";

let db: Database.Database | null = null;

export function initializeDatabase(userDataPath: string) {
  if (db) {
    return db;
  }

  const dataDir = path.join(userDataPath, "data");
  fs.mkdirSync(dataDir, { recursive: true });

  db = new Database(path.join(dataDir, "vanta.sqlite"));
  runMigrations(db);
  seedFounderProfile(db);
  seedSettings(db);

  return db;
}

export function getDatabase() {
  if (!db) {
    throw new Error("Database not initialized");
  }

  return db;
}

function seedFounderProfile(database: Database.Database) {
  const existing = database
    .prepare("SELECT id FROM founder_profile WHERE id = 1")
    .get() as { id: number } | undefined;

  if (existing) {
    return;
  }

  database
    .prepare(
      `
      INSERT INTO founder_profile (
        id,
        founder_name,
        company_name,
        website,
        emails_json,
        phone,
        services_json
      ) VALUES (
        1,
        @founderName,
        @companyName,
        @website,
        @emailsJson,
        @phone,
        @servicesJson
      )
      `
    )
    .run({
      founderName: founderProfileSeed.founderName,
      companyName: founderProfileSeed.companyName,
      website: founderProfileSeed.website,
      emailsJson: JSON.stringify(founderProfileSeed.emails),
      phone: founderProfileSeed.phone,
      servicesJson: JSON.stringify(founderProfileSeed.services),
    });
}

function seedSettings(database: Database.Database) {
  const defaults = [
    { key: "theme", value: "dark" },
    { key: "ai.provider", value: "ollama" },
    { key: "ai.model.chat", value: "llama3:8b" },
    { key: "ai.model.founder", value: "mistral:7b" },
    { key: "ai.model.research", value: "mistral:7b" },
  ];

  const insert = database.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value) VALUES (@key, @value)"
  );

  const transaction = database.transaction(() => {
    for (const item of defaults) {
      insert.run(item);
    }
  });

  transaction();
}
