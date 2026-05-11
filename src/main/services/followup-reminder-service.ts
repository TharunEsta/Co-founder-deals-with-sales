import type { BrowserWindow } from "electron";
import { Notification } from "electron";
import { listLeadRecords } from "./lead-records.js";

const REMINDER_COOLDOWN_MS = 30 * 60 * 1000;
const remindedAtByLeadId = new Map<string, number>();

export function publishFollowUpReminders(mainWindow: BrowserWindow | null) {
  const now = Date.now();
  const dueLeads = listLeadRecords()
    .filter((lead) => {
      if (lead.dealStage === "won" || lead.dealStage === "lost") {
        return false;
      }

      const dueByFollowUp = lead.followUpDueAt && new Date(lead.followUpDueAt).getTime() <= now;
      const dueByNextAction = lead.nextActionDueAt && new Date(lead.nextActionDueAt).getTime() <= now;
      const needsFollowUp = lead.flags.includes("needs_followup") || lead.flags.includes("overdue");

      return Boolean(dueByFollowUp || dueByNextAction || needsFollowUp);
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const freshLeads = dueLeads.filter((lead) => {
    const lastRemindedAt = remindedAtByLeadId.get(lead.id) ?? 0;
    return now - lastRemindedAt >= REMINDER_COOLDOWN_MS;
  });

  if (freshLeads.length === 0 || !Notification.isSupported()) {
    return;
  }

  for (const lead of freshLeads) {
    remindedAtByLeadId.set(lead.id, now);
  }

  const topLeads = freshLeads.slice(0, 3);
  const title =
    freshLeads.length === 1
      ? `Follow-up due: ${topLeads[0].companyName}`
      : `${freshLeads.length} follow-ups need your approval`;
  const body =
    freshLeads.length === 1
      ? `${topLeads[0].nextAction || topLeads[0].recommendedNextStep || "Review the lead and send the follow-up."}`
      : topLeads
          .map((lead) => `${lead.companyName}: ${lead.nextAction || "Send the follow-up now"}`)
          .join("\n");

  const notification = new Notification({
    title,
    body,
    urgency: "critical",
    silent: false,
  });

  notification.on("click", () => {
    if (!mainWindow) {
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  });

  notification.show();
}
