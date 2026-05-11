import { getDatabase } from "../db/client.js";
import type { FounderAiConfig } from "../../shared/models.js";

export async function getFounderAiConfig(): Promise<FounderAiConfig> {
  const db = getDatabase();
  const provider = readSetting("ai.provider") ?? "ollama";
  const founderModel = readSetting("ai.model.founder") ?? readSetting("ai.model.chat") ?? "mistral:7b";
  const researchModel = readSetting("ai.model.research") ?? "mistral:7b";
  const ollama = await getOllamaStatus();

  return {
    provider,
    founderModel,
    researchModel,
    availableModels: ollama.availableModels,
    ollamaRunning: ollama.running,
  };

  function readSetting(key: string) {
    return (
      (
        db.prepare("SELECT value FROM app_settings WHERE key = ?").get(key) as
          | { value: string }
          | undefined
      )?.value ?? null
    );
  }
}

export async function updateFounderAiModel(model: string): Promise<FounderAiConfig> {
  const trimmed = model.trim();
  if (!trimmed) {
    throw new Error("Founder model cannot be empty.");
  }

  const db = getDatabase();
  db.prepare(
    `
    INSERT INTO app_settings (key, value, updated_at)
    VALUES ('ai.model.founder', @value, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `
  ).run({ value: trimmed });

  return getFounderAiConfig();
}

async function getOllamaStatus() {
  try {
    const response = await fetch("http://127.0.0.1:11434/api/tags");
    if (!response.ok) {
      throw new Error("Ollama is unavailable.");
    }

    const payload = (await response.json()) as {
      models?: Array<{ name?: string }>;
    };

    return {
      running: true,
      availableModels: (payload.models ?? [])
        .map((model) => model.name?.trim() || "")
        .filter(Boolean),
    };
  } catch {
    return {
      running: false,
      availableModels: [],
    };
  }
}
