import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import type { WorkbookSyncStatus } from "../../shared/models.js";

const execFileAsync = promisify(execFile);

const LEAD_COLUMNS = [
  "Date Added",
  "Company",
  "Name",
  "Email",
  "Phone",
  "Website",
  "Industry",
  "Main Problem",
  "Needs",
  "Suggested Solution",
  "Pitch Sent",
  "Channel (Email/WhatsApp)",
  "Status",
  "Lead Score",
  "Priority",
  "Priority Score",
  "Escalation",
  "Flags",
  "Deal Stage",
  "Meetings",
  "Follow-ups",
  "Outbound Count",
  "Last Contacted",
  "Follow-up Date",
  "Follow-up Due At",
  "Expected Value",
  "Win Probability",
  "Closed Date",
  "Next Action",
  "Next Action Due At",
  "Recommended Next Step",
  "Stuck Reason",
  "Deal Narrative",
  "Owner",
  "Deal Value",
  "Notes",
] as const;

const workbookPath = path.join(os.homedir(), "Documents", "Vanta", "vanta-leads.xlsx");

let initialized = false;
let lastSyncedAt = "";
let resolvedPythonCommand: string[] | null = null;

type SheetAction = "init" | "add" | "update";

type SheetLeadPayload = {
  leadId: string;
  company: string;
  name: string;
  email: string;
  phone: string;
  website: string;
  industry: string;
  mainProblem: string;
  needs: string;
  suggestedSolution: string;
  pitchSent: string;
  channel: string;
  status: string;
  leadScore: number;
  priority: string;
  priorityScore: number;
  escalationLevel: string;
  flags: string;
  dealStage: string;
  meetings: string;
  followUps: number;
  outboundCount: number;
  lastContacted: string;
  followUpDate: string;
  followUpDueAt: string;
  expectedValue: number;
  winProbability: number;
  closedDate: string;
  nextAction: string;
  nextActionDueAt: string;
  recommendedNextStep: string;
  stuckReason: string;
  dealNarrative: string;
  owner: string;
  dealValue: number;
  notes: string;
  dateAdded?: string;
};

type SheetUpdatePayload = Partial<SheetLeadPayload> & {
  leadId?: string;
  company?: string;
};

export async function initSheet() {
  await runWorkbookScript("init", {});
  initialized = true;
  lastSyncedAt = new Date().toISOString();
  return getSheetStatus();
}

export async function addLeadRow(lead: SheetLeadPayload) {
  await runWorkbookScript("add", lead);
  initialized = true;
  lastSyncedAt = new Date().toISOString();
}

export async function updateLeadRow(leadId: string, updates: SheetUpdatePayload) {
  await runWorkbookScript("update", { leadId, ...updates });
  initialized = true;
  lastSyncedAt = new Date().toISOString();
}

export function getSheetStatus(): WorkbookSyncStatus {
  return {
    path: workbookPath,
    initialized: initialized || fs.existsSync(workbookPath),
    lastSyncedAt: lastSyncedAt || undefined,
  };
}

async function runWorkbookScript(action: SheetAction, payload: Record<string, unknown>) {
  fs.mkdirSync(path.dirname(workbookPath), { recursive: true });

  const script = buildPythonScript();
  const encodedPayload = Buffer.from(
    JSON.stringify({
      action,
      workbook_path: workbookPath,
      columns: [...LEAD_COLUMNS],
      payload,
    }),
    "utf-8"
  ).toString("base64");

  const command = await resolvePythonCommand();
  const [executable, ...prefixArgs] = command;

  try {
    const { stdout } = await execFileAsync(
      executable,
      [...prefixArgs, "-c", script, encodedPayload],
      {
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 1024 * 1024,
      }
    );

    const result = JSON.parse(stdout.trim() || "{}") as { ok?: boolean; error?: string };
    if (!result.ok) {
      throw new Error(result.error || "Workbook sync failed.");
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Workbook sync failed unexpectedly.";
    throw new Error(`Excel sync failed at ${workbookPath}. ${detail}`);
  }
}

async function resolvePythonCommand() {
  if (resolvedPythonCommand) {
    return resolvedPythonCommand;
  }

  const candidates: string[][] = [];
  if (process.env.VANTA_PYTHON_PATH) {
    candidates.push([process.env.VANTA_PYTHON_PATH]);
  }
  candidates.push(
    ["python"],
    ["py", "-3"],
    ["python3"],
    [path.join(os.homedir(), ".cache", "codex-runtimes", "codex-primary-runtime", "dependencies", "python", "python.exe")]
  );

  for (const candidate of candidates) {
    try {
      const [executable, ...args] = candidate;
      await execFileAsync(executable, [...args, "-c", "import openpyxl; print(openpyxl.__version__)"], {
        windowsHide: true,
        timeout: 8000,
      });
      resolvedPythonCommand = candidate;
      return candidate;
    } catch {
      continue;
    }
  }

  throw new Error(
    "Python with openpyxl was not found. Install Python + openpyxl or set VANTA_PYTHON_PATH."
  );
}

function buildPythonScript() {
  return `
import base64
import json
import os
import sys
from openpyxl import Workbook, load_workbook

META_SHEET = "_vanta_meta"
LEAD_SHEET = "Leads"

request = json.loads(base64.b64decode(sys.argv[1]).decode("utf-8"))
workbook_path = request["workbook_path"]
columns = request["columns"]
payload = request["payload"]

def ensure_workbook():
    os.makedirs(os.path.dirname(workbook_path), exist_ok=True)
    if os.path.exists(workbook_path):
        workbook = load_workbook(workbook_path)
    else:
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = LEAD_SHEET
        sheet.append(columns)
        meta = workbook.create_sheet(META_SHEET)
        meta.sheet_state = "hidden"
        meta.append(["lead_id", "company", "row_number"])
        workbook.save(workbook_path)
    if LEAD_SHEET not in workbook.sheetnames:
        sheet = workbook.create_sheet(LEAD_SHEET, 0)
        sheet.append(columns)
    sheet = workbook[LEAD_SHEET]
    for index, column in enumerate(columns, start=1):
        sheet.cell(row=1, column=index, value=column)
    if META_SHEET not in workbook.sheetnames:
        meta = workbook.create_sheet(META_SHEET)
        meta.sheet_state = "hidden"
        meta.append(["lead_id", "company", "row_number"])
    workbook[META_SHEET].sheet_state = "hidden"
    return workbook

def locate_row(meta_sheet, lead_id, company):
    for row in meta_sheet.iter_rows(min_row=2, values_only=False):
        meta_lead = row[0].value
        meta_company = row[1].value
        meta_row = row[2].value
        if lead_id and meta_lead == lead_id:
            return row, int(meta_row)
        if company and meta_company == company:
            return row, int(meta_row)
    return None, None

def main():
    workbook = ensure_workbook()
    sheet = workbook[LEAD_SHEET]
    meta = workbook[META_SHEET]
    action = request["action"]

    if action == "init":
        workbook.save(workbook_path)
        print(json.dumps({"ok": True}))
        return

    ordered = [
        payload.get("dateAdded", ""),
        payload.get("company", ""),
        payload.get("name", ""),
        payload.get("email", ""),
        payload.get("phone", ""),
        payload.get("website", ""),
        payload.get("industry", ""),
        payload.get("mainProblem", ""),
        payload.get("needs", ""),
        payload.get("suggestedSolution", ""),
        payload.get("pitchSent", ""),
        payload.get("channel", ""),
        payload.get("status", ""),
        payload.get("leadScore", 0),
        payload.get("priority", ""),
        payload.get("priorityScore", 0),
        payload.get("escalationLevel", ""),
        payload.get("flags", ""),
        payload.get("dealStage", ""),
        payload.get("meetings", ""),
        payload.get("followUps", 0),
        payload.get("outboundCount", 0),
        payload.get("lastContacted", ""),
        payload.get("followUpDate", ""),
        payload.get("followUpDueAt", ""),
        payload.get("expectedValue", 0),
        payload.get("winProbability", 0),
        payload.get("closedDate", ""),
        payload.get("nextAction", ""),
        payload.get("nextActionDueAt", ""),
        payload.get("recommendedNextStep", ""),
        payload.get("stuckReason", ""),
        payload.get("dealNarrative", ""),
        payload.get("owner", ""),
        payload.get("dealValue", 0),
        payload.get("notes", ""),
    ]

    if action == "add":
        sheet.append(ordered)
        row_number = sheet.max_row
        meta.append([payload.get("leadId", ""), payload.get("company", ""), row_number])
    elif action == "update":
        meta_row, row_number = locate_row(meta, payload.get("leadId"), payload.get("company"))
        if row_number is None:
            sheet.append(ordered)
            row_number = sheet.max_row
            meta.append([payload.get("leadId", ""), payload.get("company", ""), row_number])
        else:
            for index, value in enumerate(ordered, start=1):
              if value not in (None, ""):
                sheet.cell(row=row_number, column=index, value=value)
            if meta_row is not None:
                if payload.get("leadId"):
                    meta_row[0].value = payload.get("leadId")
                if payload.get("company"):
                    meta_row[1].value = payload.get("company")
    else:
        raise Exception(f"Unsupported action: {action}")

    workbook.save(workbook_path)
    print(json.dumps({"ok": True}))

try:
    main()
except Exception as exc:
    print(json.dumps({"ok": False, "error": str(exc)}))
    sys.exit(1)
  `.trim();
}
