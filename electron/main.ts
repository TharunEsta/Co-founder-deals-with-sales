import { app, BrowserWindow, ipcMain, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initializeDatabase } from "../src/main/db/client.js";
import { prepareGeneratedMessage } from "../src/main/services/communication-service.js";
import { evaluateEnforcementRules } from "../src/main/services/enforcement-engine.js";
import { getFounderAiConfig, updateFounderAiModel } from "../src/main/services/founder-ai-settings-service.js";
import { askFounderQuestion, getFounderChatHistory } from "../src/main/services/founder-chat-service.js";
import { publishFollowUpReminders } from "../src/main/services/followup-reminder-service.js";
import { generateDailyLeads } from "../src/main/services/growth-engine/lead-source.js";
import { enrichLead } from "../src/main/services/intelligence-service.js";
import { createLead, deleteLead, importLeadsCsv, updateLead } from "../src/main/services/lead-service.js";
import { RealtimeMetricsService } from "../src/main/services/realtime-metrics-service.js";
import { buildReviewQueue } from "../src/main/services/review-queue-service.js";
import { initSheet } from "../src/main/services/sheet-service.js";
import { hydrateWorkspaceOnStartup } from "../src/main/services/startup-workspace-service.js";
import {
  executeLeadMessage,
  generateLeadFollowUp,
  generateLeadPitch,
  generateOutreach,
  markLeadReplied,
  updateLeadStage,
  updateOutreachStatus,
} from "../src/main/services/outreach-service.js";
import { getWorkspaceSnapshot } from "../src/main/services/workspace-service.js";
import { IPC_CHANNELS } from "../src/shared/ipc.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = !app.isPackaged;
const devtoolsEnabled = process.env.VANTA_OPEN_DEVTOOLS === "1";

const sessionDataPath = path.join(app.getPath("userData"), "session-data");
fs.mkdirSync(sessionDataPath, { recursive: true });
app.setPath("sessionData", sessionDataPath);
app.commandLine.appendSwitch("disable-gpu-shader-disk-cache");

let mainWindow: BrowserWindow | null = null;
let enforcementInterval: NodeJS.Timeout | null = null;
const realtimeMetrics = new RealtimeMetricsService();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1540,
    height: 980,
    minWidth: 1280,
    minHeight: 820,
    backgroundColor: "#0A0F1E",
    title: "Vanta",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    void mainWindow.loadURL("http://localhost:5173");
    if (devtoolsEnabled) {
      mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), "dist", "index.html"));
  }
}

app
  .whenReady()
  .then(async () => {
    initializeDatabase(app.getPath("userData"));
    await realtimeMetrics.start();
    void initSheet().catch((error) => {
      console.error("Failed to initialize workbook sync", error);
    });
    void evaluateEnforcementRules()
      .then(() => {
        publishFollowUpReminders(mainWindow);
        realtimeMetrics.publish();
      })
      .catch((error) => {
      console.error("Failed to evaluate enforcement rules", error);
    });
    enforcementInterval = setInterval(() => {
      void evaluateEnforcementRules()
        .then(() => {
          publishFollowUpReminders(mainWindow);
          realtimeMetrics.publish();
        })
        .catch((error) => {
          console.error("Failed to evaluate enforcement rules", error);
        });
    }, 60_000);

    ipcMain.handle(IPC_CHANNELS.workspaceSnapshot, async () => {
      await evaluateEnforcementRules();
      publishFollowUpReminders(mainWindow);
      realtimeMetrics.publish();
      return getWorkspaceSnapshot();
    });
    ipcMain.handle(IPC_CHANNELS.createLead, withRealtimePublish(async (_event, input) => {
      return createLead(input);
    }));
    ipcMain.handle(IPC_CHANNELS.updateLead, withRealtimePublish(async (_event, input) => {
      return updateLead(input);
    }));
    ipcMain.handle(IPC_CHANNELS.deleteLead, withRealtimePublish(async (_event, leadId) => {
      deleteLead(leadId);
    }));
    ipcMain.handle(IPC_CHANNELS.importLeadsCsv, withRealtimePublish(async (_event, csvContent) => {
      return importLeadsCsv(csvContent);
    }));
    ipcMain.handle(IPC_CHANNELS.generateDailyLeads, withRealtimePublish(async (_event, input) => {
      return generateDailyLeads(input?.queries);
    }));
    ipcMain.handle(IPC_CHANNELS.enrichLead, withRealtimePublish(async (_event, input) => {
      return enrichLead(input.leadId);
    }));
    ipcMain.handle(IPC_CHANNELS.generateLeadPitch, withRealtimePublish(async (_event, input) => {
      return generateLeadPitch(input.leadId, input.channel);
    }));
    ipcMain.handle(IPC_CHANNELS.sendLeadMessage, withRealtimePublish(async (_event, input) => {
      return executeLeadMessage(input);
    }));
    ipcMain.handle(IPC_CHANNELS.generateLeadFollowUp, withRealtimePublish(async (_event, input) => {
      return generateLeadFollowUp(input);
    }));
    ipcMain.handle(IPC_CHANNELS.markLeadReplied, withRealtimePublish(async (_event, input) => {
      return markLeadReplied(input);
    }));
    ipcMain.handle(IPC_CHANNELS.updateLeadStage, withRealtimePublish(async (_event, input) => {
      return updateLeadStage(input);
    }));
    ipcMain.handle(IPC_CHANNELS.generateOutreach, withRealtimePublish(async (_event, input) => {
      return generateOutreach(input);
    }));
    ipcMain.handle(IPC_CHANNELS.updateOutreachStatus, withRealtimePublish(async (_event, input) => {
      return updateOutreachStatus(input);
    }));
    ipcMain.handle(IPC_CHANNELS.realtimeConnection, async () => realtimeMetrics.getConnectionInfo());
    ipcMain.handle(IPC_CHANNELS.generateMessage, async (_event, input) => prepareGeneratedMessage(input));
    ipcMain.handle(IPC_CHANNELS.founderChatAsk, async (_event, input) => askFounderQuestion(input.question));
    ipcMain.handle(IPC_CHANNELS.founderChatHistory, async () => getFounderChatHistory());
    ipcMain.handle(IPC_CHANNELS.founderAiConfig, async () => getFounderAiConfig());
    ipcMain.handle(IPC_CHANNELS.founderAiModelUpdate, async (_event, model) => updateFounderAiModel(model));
    ipcMain.handle(IPC_CHANNELS.openExternalUrl, async (_event, url) => {
      await shell.openExternal(url);
    });
    ipcMain.handle(IPC_CHANNELS.buildReviewQueue, async (_event, input) => buildReviewQueue(input));

    createWindow();
    realtimeMetrics.publish();
    void hydrateWorkspaceOnStartup()
      .then(() => {
        publishFollowUpReminders(mainWindow);
        realtimeMetrics.publish();
      })
      .catch((error) => {
        console.error("Failed to hydrate startup workspace", error);
      });

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  })
  .catch((error) => {
    console.error("Failed to start Vanta", error);
    app.quit();
  });

app.on("window-all-closed", () => {
  if (enforcementInterval) {
    clearInterval(enforcementInterval);
    enforcementInterval = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  void realtimeMetrics.stop();
});

function withRealtimePublish<TArgs extends unknown[], TResult>(
  handler: (...args: TArgs) => Promise<TResult> | TResult
) {
  return async (...args: TArgs) => {
    const result = await handler(...args);
    realtimeMetrics.publish();
    return result;
  };
}
