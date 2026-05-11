import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  BrainCircuit,
  CheckCheck,
  FileText,
  Globe2,
  HandCoins,
  Medal,
  Mail,
  MessageCircle,
  Plus,
  RefreshCcw,
  Send,
  Trash2,
  Upload,
  Trophy,
  XCircle,
} from "lucide-react";
import type { DealStage, EscalationLevel, LeadInput, LeadRecord, LeadStatus, OutreachDraft, WorkspaceSnapshot } from "../../../shared/models";
import { LeadCommunicationActions } from "../communication/lead-communication-actions";
import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

interface CrmViewProps {
  snapshot: WorkspaceSnapshot;
  selectedLead: LeadRecord | null;
  setSelectedLeadId: (leadId: string | null) => void;
  refreshWorkspace: (preferredLeadId?: string) => Promise<void>;
  mode: "crm" | "outreach";
  onToast?: (message: string) => void;
}

const statusOptions: LeadStatus[] = [
  "new",
  "contacted",
  "replied",
  "meeting-booked",
  "proposal-sent",
  "won",
  "lost",
  "follow-up-later",
];

const blankLeadInput: LeadInput = {
  ownerId: "tharun",
  companyName: "",
  source: "manual",
  contactName: "",
  role: "",
  email: "",
  phone: "",
  niche: "",
  website: "",
  city: "",
  country: "",
  contactPath: "",
  status: "new",
  score: 70,
  priority: "LOW",
  priorityScore: 0,
  escalationLevel: "normal",
  dealNarrative: "",
  flags: [],
  dealStage: "new",
  expectedValue: 0,
  dealValue: 0,
  winProbability: 0.15,
  pipelineValue: 0,
  followUpDueDate: "",
  followUpDueAt: "",
  nextAction: "",
  nextActionDueAt: "",
  founderNotes: "",
  pitchAngle: "",
  pitchText: "",
  whyRelevant: "",
  signalSummary: "",
  stageEnteredAt: "",
  meetingScheduledAt: "",
  proposalSentAt: "",
  closedAt: "",
  followUpCount: 0,
  outboundCount: 0,
  stuckReason: "",
  recommendedNextStep: "",
};

export function CrmView({
  snapshot,
  selectedLead,
  setSelectedLeadId,
  refreshWorkspace,
  mode,
  onToast,
}: CrmViewProps) {
  const [manualLead, setManualLead] = useState<LeadInput>(blankLeadInput);
  const [editingLead, setEditingLead] = useState<LeadInput>(blankLeadInput);
  const [csvText, setCsvText] = useState(
    "companyName,contactName,role,email,phone,niche,website,city,country,contactPath,status,dealStage,score,priority,expectedValue,pipelineValue,followUpDueDate,nextAction,founderNotes,pitchAngle,pitchText,whyRelevant,signalSummary"
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<string>("");

  useEffect(() => {
    if (selectedLead) {
      setEditingLead(toLeadInput(selectedLead));
    }
  }, [selectedLead]);

  const filteredLeads = useMemo(() => {
    const leads = mode === "outreach"
      ? snapshot.leads.filter((lead) => !["won", "lost"].includes(lead.status))
      : snapshot.leads;
    return [...leads].sort(compareLeadsForFocus);
  }, [mode, snapshot.leads]);

  async function handleCreateLead() {
    setBusy("create");
    try {
      const created = await window.vanta.createLead(manualLead);
      setManualLead(blankLeadInput);
      const message = `Added ${created.companyName}. Excel synced to ${snapshot.workbook.path}.`;
      setFlash(message);
      onToast?.(message);
      setSelectedLeadId(created.id);
      await refreshWorkspace(created.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Failed to create lead.");
    } finally {
      setBusy(null);
    }
  }

  async function handleUpdateLead() {
    if (!selectedLead) {
      return;
    }

    setBusy("update");
    try {
      await window.vanta.updateLead({
        id: selectedLead.id,
        companyId: selectedLead.companyId,
        ...editingLead,
      });
      const message = `Updated ${editingLead.companyName} and synced the workbook.`;
      setFlash(message);
      onToast?.(message);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Failed to update lead.");
    } finally {
      setBusy(null);
    }
  }

  async function handleDeleteLead() {
    if (!selectedLead) {
      return;
    }

    setBusy("delete");
    try {
      await window.vanta.deleteLead(selectedLead.id);
      const message = `Deleted ${selectedLead.companyName} from the CRM.`;
      setFlash(message);
      onToast?.(message);
      await refreshWorkspace();
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Failed to delete lead.");
    } finally {
      setBusy(null);
    }
  }

  async function handleImportCsv() {
    setBusy("import");
    try {
      const result = await window.vanta.importLeadsCsv(csvText);
      const message = `Imported ${result.imported} leads. Skipped ${result.skipped}.`;
      setFlash(message);
      onToast?.(message);
      await refreshWorkspace();
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "CSV import failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateLeads() {
    setBusy("generate-leads");
    try {
      const result = await window.vanta.generateDailyLeads();
      const message = `Fetched ${result.inserted} new leads from ${result.fetched} scraped results.`;
      setFlash(message);
      onToast?.(message);
      if (result.leads[0]) {
        setSelectedLeadId(result.leads[0].id);
      }
      await refreshWorkspace(result.leads[0]?.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Lead generation failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleAnalyzeLead() {
    if (!selectedLead) {
      return;
    }

    setBusy("analyze");
    try {
      await window.vanta.enrichLead({ leadId: selectedLead.id });
      const message = `Analyzed ${selectedLead.companyName} and updated industry, problem, needs, and solution.`;
      setFlash(message);
      onToast?.(message);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Lead analysis failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleGeneratePitch(channel: "email" | "whatsapp") {
    if (!selectedLead) {
      return;
    }

    setBusy(`pitch-${channel}`);
    try {
      await window.vanta.generateLeadPitch({ leadId: selectedLead.id, channel });
      const message = `Generated ${channel} pitch for ${selectedLead.companyName}.`;
      setFlash(message);
      onToast?.(message);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Pitch generation failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSend(channel: "email" | "whatsapp", outreachId?: string) {
    if (!selectedLead) {
      return;
    }

    setBusy(`send-${channel}`);
    try {
      await window.vanta.sendLeadMessage({ leadId: selectedLead.id, channel, outreachId });
      setFlash(`Opened ${channel === "email" ? "Gmail" : "WhatsApp"} draft for ${selectedLead.companyName}. Final send stays with you.`);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Execution failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateFollowUp() {
    if (!selectedLead) {
      return;
    }

    setBusy("followup");
    try {
      await window.vanta.generateLeadFollowUp({ leadId: selectedLead.id });
      setFlash(`Prepared follow-up for ${selectedLead.companyName}.`);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Follow-up generation failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleMarkReplied() {
    if (!selectedLead) {
      return;
    }

    setBusy("replied");
    try {
      await window.vanta.markLeadReplied({ leadId: selectedLead.id });
      setFlash(`Marked ${selectedLead.companyName} as replied.`);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Failed to mark as replied.");
    } finally {
      setBusy(null);
    }
  }

  async function handleStageUpdate(dealStage: DealStage) {
    if (!selectedLead) {
      return;
    }

    setBusy(`stage-${dealStage}`);
    try {
      await window.vanta.updateLeadStage({ leadId: selectedLead.id, dealStage });
      setFlash(`Moved ${selectedLead.companyName} to ${dealStage}.`);
      await refreshWorkspace(selectedLead.id);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Failed to update deal stage.");
    } finally {
      setBusy(null);
    }
  }

  async function handleCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    setCsvText(text);
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow={mode === "crm" ? "Revenue CRM" : "Outreach Desk"}
        title="Operate the pipeline like a real sales system"
        description="Every lead action updates SQLite and the live Excel workbook, so Tharun can manage the pipeline inside Vanta or directly from the synced sheet."
      />

      {flash ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-sm text-primary">
          {flash}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-6">
        {snapshot.metrics.map((metric) => (
          <Card key={metric.label} className="p-5">
            <div className="text-sm text-slate-400">{metric.label}</div>
            <div className="mt-3 text-2xl font-semibold text-white">{metric.value}</div>
            <div className="mt-2 text-sm text-primary">{metric.hint}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium uppercase tracking-[0.2em] text-primary">Workbook Sync</div>
            <div className="mt-2 text-sm text-slate-300">{snapshot.workbook.path}</div>
          </div>
          <div className="text-sm text-slate-400">
            {snapshot.workbook.initialized ? "Initialized" : "Pending"}{" "}
            {snapshot.workbook.lastSyncedAt ? `| Last sync ${new Date(snapshot.workbook.lastSyncedAt).toLocaleString()}` : ""}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.45fr_1.35fr]">
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex items-center gap-2 text-primary">
              <Plus className="h-4 w-4" />
              <div className="text-sm font-medium uppercase tracking-[0.2em]">Add Lead</div>
            </div>
            <div className="mt-4 grid gap-3">
              <LeadField label="Company" value={manualLead.companyName} onChange={(value) => setManualLead({ ...manualLead, companyName: value })} />
              <LeadField label="Website" value={manualLead.website} onChange={(value) => setManualLead({ ...manualLead, website: value })} />
              <LeadField label="Contact Name" value={manualLead.contactName} onChange={(value) => setManualLead({ ...manualLead, contactName: value })} />
              <LeadField label="Email" value={manualLead.email} onChange={(value) => setManualLead({ ...manualLead, email: value })} />
              <LeadField label="Phone" value={manualLead.phone} onChange={(value) => setManualLead({ ...manualLead, phone: value })} />
              <LeadField label="Industry" value={manualLead.niche} onChange={(value) => setManualLead({ ...manualLead, niche: value })} />
              <LeadField label="City" value={manualLead.city} onChange={(value) => setManualLead({ ...manualLead, city: value })} />
              <LeadField label="Country" value={manualLead.country} onChange={(value) => setManualLead({ ...manualLead, country: value })} />
              <LeadField label="Expected Value (USD)" type="number" value={String(manualLead.expectedValue)} onChange={(value) => setManualLead({ ...manualLead, expectedValue: Number(value) || 0, pipelineValue: Number(value) || 0 })} />
              <LeadField label="Follow-Up Date" type="date" value={manualLead.followUpDueDate} onChange={(value) => setManualLead({ ...manualLead, followUpDueDate: value })} />
              <textarea
                value={manualLead.signalSummary}
                onChange={(event) => setManualLead({ ...manualLead, signalSummary: event.target.value })}
                placeholder="Visible pain or sales signal"
                className={textareaClass}
              />
              <button type="button" onClick={() => void handleCreateLead()} className={primaryButtonClass} disabled={busy === "create"}>
                {busy === "create" ? "Adding..." : "Add Lead"}
              </button>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 text-primary">
              <Upload className="h-4 w-4" />
              <div className="text-sm font-medium uppercase tracking-[0.2em]">CSV Intake</div>
            </div>
            <div className="mt-4 space-y-3">
              <input type="file" accept=".csv,text/csv" onChange={(event) => void handleCsvFile(event)} className="text-sm text-slate-300" />
              <textarea value={csvText} onChange={(event) => setCsvText(event.target.value)} className={`${textareaClass} min-h-[220px]`} />
              <button type="button" onClick={() => void handleImportCsv()} className={secondaryButtonClass} disabled={busy === "import"}>
                {busy === "import" ? "Importing..." : "Import Leads"}
              </button>
            </div>
          </Card>
        </div>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium uppercase tracking-[0.2em] text-primary">CRM Table</div>
              <div className="mt-2 text-xl font-semibold text-white">{filteredLeads.length} tracked accounts</div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void handleGenerateLeads()} className={secondaryButtonClass} disabled={busy === "generate-leads"}>
                <Globe2 className="h-4 w-4" />
                {busy === "generate-leads" ? "Generating..." : "Generate Leads"}
              </button>
              <button type="button" onClick={() => void refreshWorkspace(selectedLead?.id)} className="rounded-2xl border border-white/8 bg-white/[0.03] p-3 text-slate-300">
                <RefreshCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-white/8">
              <div className="grid grid-cols-[1.05fr_0.45fr_0.5fr_0.65fr_0.8fr_0.85fr_1fr_0.8fr_0.9fr_1fr] gap-3 bg-white/[0.04] px-4 py-3 text-xs uppercase tracking-[0.18em] text-slate-500">
              <div>Company</div>
              <div>Heat</div>
              <div>Focus</div>
              <div>Priority</div>
              <div>Stage</div>
              <div>Escalation</div>
              <div>Narrative</div>
              <div>Next Action</div>
              <div>Last Contact</div>
              <div>Actions</div>
            </div>
            <div className="max-h-[820px] overflow-y-auto">
              {filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedLeadId(lead.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedLeadId(lead.id);
                    }
                  }}
                  className={`grid w-full grid-cols-[1.05fr_0.45fr_0.5fr_0.65fr_0.8fr_0.85fr_1fr_0.8fr_0.9fr_1fr] gap-3 border-t border-white/6 px-4 py-4 text-left transition ${
                    selectedLead?.id === lead.id ? "bg-primary/10" : "bg-transparent hover:bg-white/[0.03]"
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium text-white">{lead.companyName}</div>
                    <div className="mt-1 text-xs text-slate-400">{lead.contactName || "No contact"}</div>
                  </div>
                  <div><TemperatureBadge temperature={lead.temperature} /></div>
                  <div className="text-sm font-medium text-white">{lead.priorityScore}</div>
                  <div><PriorityBadge priority={lead.priority} /></div>
                  <div className="text-sm text-primary">{lead.dealStage}</div>
                  <div><EscalationBadge level={lead.escalationLevel} /></div>
                  <div className="text-sm leading-6 text-slate-400">{lead.dealNarrative || lead.intelligence?.mainProblem || "Needs analysis"}</div>
                  <div className="text-sm leading-6 text-slate-400">{lead.nextAction || "Set next action"}</div>
                  <div className="text-sm text-slate-300">{lead.lastContactedAt || "Never"}</div>
                  <div>
                    <LeadCommunicationActions lead={lead} compact onToast={onToast} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5">
          {selectedLead ? (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm uppercase tracking-[0.2em] text-primary">Lead Detail</div>
                  <div className="mt-2 text-2xl font-semibold text-white">{selectedLead.companyName}</div>
                  <div className="mt-1 text-sm text-slate-400">
                    {selectedLead.contactName || "No contact"} | {selectedLead.email || "Email pending"} | {selectedLead.phone || "Phone pending"}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 text-sm text-white">{selectedLead.score}/100</span>
                    <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-1 text-sm text-sky-300">
                      Focus {selectedLead.priorityScore}
                    </span>
                    <TemperatureBadge temperature={selectedLead.temperature} />
                    <PriorityBadge priority={selectedLead.priority} />
                    <EscalationBadge level={selectedLead.escalationLevel} />
                    <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-sm text-primary">{selectedLead.dealStage}</span>
                    {selectedLead.flags.map((flag) => (
                      <span key={flag} className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-xs text-amber-300">
                        {flag}
                      </span>
                    ))}
                  </div>
                </div>
                <button type="button" onClick={() => void handleDeleteLead()} className="rounded-2xl border border-rose-400/20 bg-rose-400/10 p-3 text-rose-300" disabled={busy === "delete"}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => void handleAnalyzeLead()} className={secondaryButtonClass} disabled={busy === "analyze"}>
                  <BrainCircuit className="h-4 w-4" />
                  {busy === "analyze" ? "Analyzing..." : "Analyze"}
                </button>
                <button type="button" onClick={() => void handleGeneratePitch("email")} className={secondaryButtonClass} disabled={busy === "pitch-email"}>
                  <FileText className="h-4 w-4" />
                  Generate Pitch
                </button>
                <button type="button" onClick={() => void handleSend("email")} className={secondaryButtonClass} disabled={busy === "send-email"}>
                  <Mail className="h-4 w-4" />
                  Send Email
                </button>
                <button type="button" onClick={() => void handleSend("whatsapp")} className={secondaryButtonClass} disabled={busy === "send-whatsapp"}>
                  <MessageCircle className="h-4 w-4" />
                  Send WhatsApp
                </button>
                <LeadCommunicationActions lead={selectedLead} onToast={onToast} />
                <button type="button" onClick={() => void handleGenerateFollowUp()} className={secondaryButtonClass} disabled={busy === "followup"}>
                  <Send className="h-4 w-4" />
                  Send Follow-Up
                </button>
                <button type="button" onClick={() => void handleMarkReplied()} className={secondaryButtonClass} disabled={busy === "replied"}>
                  <CheckCheck className="h-4 w-4" />
                  Mark Replied
                </button>
                <button type="button" onClick={() => void handleStageUpdate("meeting_scheduled")} className={secondaryButtonClass} disabled={busy === "stage-meeting_scheduled"}>
                  <Medal className="h-4 w-4" />
                  Mark Meeting
                </button>
                <button type="button" onClick={() => void handleStageUpdate("proposal_sent")} className={secondaryButtonClass} disabled={busy === "stage-proposal_sent"}>
                  <HandCoins className="h-4 w-4" />
                  Proposal Sent
                </button>
                <button type="button" onClick={() => void handleStageUpdate("negotiation")} className={secondaryButtonClass} disabled={busy === "stage-negotiation"}>
                  <FileText className="h-4 w-4" />
                  Negotiation
                </button>
                <button type="button" onClick={() => void handleStageUpdate("won")} className={secondaryButtonClass} disabled={busy === "stage-won"}>
                  <Trophy className="h-4 w-4" />
                  Mark Won
                </button>
                <button type="button" onClick={() => void handleStageUpdate("lost")} className={secondaryButtonClass} disabled={busy === "stage-lost"}>
                  <XCircle className="h-4 w-4" />
                  Mark Lost
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <MetricTile label="Industry" value={selectedLead.intelligence?.industry || selectedLead.niche || "Pending"} />
                <MetricTile label="Main Problem" value={selectedLead.intelligence?.mainProblem || selectedLead.signalSummary || "Pending analysis"} />
                <MetricTile label="Suggested Solution" value={selectedLead.suggestedSolution ? `${selectedLead.suggestedSolution.systemName} | ${selectedLead.suggestedSolution.priceRange}` : "Pending analysis"} />
                <MetricTile label="Expected Value" value={`$${selectedLead.expectedValue.toLocaleString("en-US")}`} />
                <MetricTile label="Last Contact" value={selectedLead.lastContactedAt || "Never"} />
                <MetricTile label="Follow-Up Date" value={selectedLead.followUpDueDate || "Not scheduled"} />
                <MetricTile label="Meeting Scheduled" value={selectedLead.meetingScheduledAt || "Not booked"} />
                <MetricTile label="Proposal Sent" value={selectedLead.proposalSentAt || "Not sent"} />
                <MetricTile label="Follow-Ups Sent" value={String(selectedLead.followUpCount)} />
                <MetricTile label="Outbound Count" value={String(selectedLead.outboundCount)} />
                <MetricTile label="Closed Date" value={selectedLead.closedAt || "Open"} />
                <MetricTile label="Next Action Due" value={selectedLead.nextActionDueAt || "Not set"} />
                <MetricTile label="Follow-Up Due At" value={selectedLead.followUpDueAt || "Not set"} />
                <MetricTile label="Win Probability" value={`${Math.round(selectedLead.winProbability * 100)}%`} />
                <MetricTile label="Escalation" value={selectedLead.escalationLevel} />
              </div>

              <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="text-xs uppercase tracking-[0.2em] text-primary">Needs</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(selectedLead.intelligence?.needs ?? []).length > 0 ? (
                    selectedLead.intelligence?.needs.map((need) => (
                      <span key={need} className="rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 text-sm text-slate-300">
                        {need}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-slate-400">Run analysis to detect real business needs.</span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="text-xs uppercase tracking-[0.2em] text-primary">Deal Narrative</div>
                <div className="mt-3 text-sm leading-6 text-slate-300">
                  {selectedLead.dealNarrative || "Vanta will summarize the current deal state here after the enforcement cycle runs."}
                </div>
              </div>

              <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="text-xs uppercase tracking-[0.2em] text-primary">Recommended Next Step</div>
                <div className="mt-3 text-sm leading-6 text-slate-300">
                  {selectedLead.recommendedNextStep || "The system will recommend the next best step after enforcement runs."}
                </div>
                {selectedLead.stuckReason ? (
                  <div className="mt-3 text-sm text-amber-300">{selectedLead.stuckReason}</div>
                ) : null}
              </div>

              <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="text-xs uppercase tracking-[0.2em] text-primary">Recommended Message</div>
                <div className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                  {selectedLead.recommendedMessage || "Generate a message to preview the next best outreach."}
                </div>
              </div>

              <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="text-xs uppercase tracking-[0.2em] text-primary">Pitch</div>
                <div className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                  {selectedLead.pitchText || selectedLead.latestOutreach?.body || "Generate a pitch to see the founder-ready outreach copy."}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <LeadField label="Company" value={editingLead.companyName} onChange={(value) => setEditingLead({ ...editingLead, companyName: value })} />
                <LeadField label="Website" value={editingLead.website} onChange={(value) => setEditingLead({ ...editingLead, website: value })} />
                <LeadField label="Contact" value={editingLead.contactName} onChange={(value) => setEditingLead({ ...editingLead, contactName: value })} />
                <LeadField label="Role" value={editingLead.role} onChange={(value) => setEditingLead({ ...editingLead, role: value })} />
                <LeadField label="Email" value={editingLead.email} onChange={(value) => setEditingLead({ ...editingLead, email: value })} />
                <LeadField label="Phone" value={editingLead.phone} onChange={(value) => setEditingLead({ ...editingLead, phone: value })} />
                <LeadField label="Industry" value={editingLead.niche} onChange={(value) => setEditingLead({ ...editingLead, niche: value })} />
                <LeadField label="Expected Value (USD)" type="number" value={String(editingLead.expectedValue)} onChange={(value) => setEditingLead({ ...editingLead, expectedValue: Number(value) || 0, pipelineValue: Number(value) || 0 })} />
                <LeadField label="Follow-Up" type="date" value={editingLead.followUpDueDate} onChange={(value) => setEditingLead({ ...editingLead, followUpDueDate: value })} />
                <LeadField label="Next Action" value={editingLead.nextAction} onChange={(value) => setEditingLead({ ...editingLead, nextAction: value })} />
                <LeadField label="Pitch Angle" value={editingLead.pitchAngle} onChange={(value) => setEditingLead({ ...editingLead, pitchAngle: value })} />
                <LeadField label="Score" type="number" value={String(editingLead.score)} onChange={(value) => setEditingLead({ ...editingLead, score: Number(value) || 0 })} />
                <label className="space-y-2">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Status</div>
                  <select value={editingLead.status} onChange={(event) => setEditingLead({ ...editingLead, status: event.target.value as LeadStatus })} className={inputClass}>
                    {statusOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Deal Stage</div>
                  <select value={editingLead.dealStage} onChange={(event) => setEditingLead({ ...editingLead, dealStage: event.target.value as DealStage })} className={inputClass}>
                    {["new", "contacted", "replied", "meeting_scheduled", "proposal_sent", "negotiation", "won", "lost"].map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <textarea value={editingLead.founderNotes} onChange={(event) => setEditingLead({ ...editingLead, founderNotes: event.target.value })} placeholder="Founder notes" className={`${textareaClass} min-h-[90px]`} />
              <textarea value={editingLead.signalSummary} onChange={(event) => setEditingLead({ ...editingLead, signalSummary: event.target.value })} placeholder="Observed pain" className={`${textareaClass} min-h-[90px]`} />

              <button type="button" onClick={() => void handleUpdateLead()} className={primaryButtonClass} disabled={busy === "update"}>
                {busy === "update" ? "Saving..." : "Save Lead"}
              </button>

              <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="text-xs uppercase tracking-[0.2em] text-primary">Outreach History</div>
                <div className="mt-4 space-y-3">
                  {selectedLead.outreachHistory.length > 0 ? (
                    selectedLead.outreachHistory.map((outreach) => (
                      <OutreachCard
                        key={outreach.id}
                        outreach={outreach}
                        onSendEmail={() => void handleSend("email", outreach.id)}
                        onSendWhatsApp={() => void handleSend("whatsapp", outreach.id)}
                      />
                    ))
                  ) : (
                    <div className="text-sm text-slate-400">No outreach yet. Analyze the account, generate a pitch, then send it through Gmail or WhatsApp.</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-5 text-sm text-slate-400">
              Select a lead to inspect company intelligence, suggested solution, pitch text, and send actions.
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function OutreachCard({
  outreach,
  onSendEmail,
  onSendWhatsApp,
}: {
  outreach: OutreachDraft;
  onSendEmail: () => void;
  onSendWhatsApp: () => void;
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-black/10 p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-medium text-white">
            {outreach.channel.toUpperCase()} | {outreach.subject || "No subject"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {outreach.status} | {new Date(outreach.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="flex gap-2">
          {outreach.channel === "email" ? (
            <button type="button" onClick={onSendEmail} className={miniButtonClass}>
              Send Email
            </button>
          ) : outreach.channel === "whatsapp" ? (
            <button type="button" onClick={onSendWhatsApp} className={miniButtonClass}>
              Send WhatsApp
            </button>
          ) : null}
        </div>
      </div>
      {outreach.personalizationSummary ? (
        <div className="mt-3 text-sm text-primary">{outreach.personalizationSummary}</div>
      ) : null}
      <div className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{outreach.body}</div>
      {outreach.sentAt ? <div className="mt-3 text-xs text-emerald-300">Sent at {new Date(outreach.sentAt).toLocaleString()}</div> : null}
    </div>
  );
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <div className="mt-3 text-sm leading-6 text-white">{value}</div>
    </div>
  );
}

function PriorityBadge({ priority }: { priority: LeadRecord["priority"] }) {
  const tone =
    priority === "HIGH"
      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
      : priority === "MEDIUM"
        ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
        : "border-slate-400/20 bg-slate-400/10 text-slate-300";

  return <span className={`rounded-full border px-3 py-1 text-xs font-medium ${tone}`}>{priority}</span>;
}

function TemperatureBadge({ temperature }: { temperature: LeadRecord["temperature"] }) {
  const tone =
    temperature === "HOT"
      ? "border-rose-400/20 bg-rose-400/10 text-rose-300"
      : temperature === "WARM"
        ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
        : "border-sky-400/20 bg-sky-400/10 text-sky-300";

  return <span className={`rounded-full border px-3 py-1 text-xs font-medium ${tone}`}>{temperature}</span>;
}

function EscalationBadge({ level }: { level: EscalationLevel }) {
  const tone =
    level === "critical"
      ? "border-rose-400/20 bg-rose-400/10 text-rose-300"
      : level === "high"
        ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
        : level === "attention"
          ? "border-sky-400/20 bg-sky-400/10 text-sky-300"
          : "border-slate-400/20 bg-slate-400/10 text-slate-300";

  return <span className={`rounded-full border px-3 py-1 text-xs font-medium ${tone}`}>{level}</span>;
}

function compareLeadsForFocus(a: LeadRecord, b: LeadRecord) {
  const escalationDelta = escalationRank(b.escalationLevel) - escalationRank(a.escalationLevel);
  if (escalationDelta !== 0) {
    return escalationDelta;
  }

  const focusDelta = b.priorityScore - a.priorityScore;
  if (focusDelta !== 0) {
    return focusDelta;
  }

  return b.dealValue - a.dealValue;
}

function escalationRank(level: EscalationLevel) {
  switch (level) {
    case "critical":
      return 4;
    case "high":
      return 3;
    case "attention":
      return 2;
    case "normal":
      return 1;
  }
}

function toLeadInput(lead: LeadRecord): LeadInput {
  const [city = "", country = ""] = lead.location.split(",").map((item) => item.trim());

  return {
    ownerId: lead.ownerId,
    companyName: lead.companyName,
    source: lead.source,
    contactName: lead.contactName,
    role: lead.role,
    email: lead.email,
    phone: lead.phone,
    niche: lead.niche,
    website: lead.website,
    city,
    country,
    contactPath: lead.contactPath,
    status: lead.status,
    score: lead.score,
    priority: lead.priority,
    priorityScore: lead.priorityScore,
    escalationLevel: lead.escalationLevel,
    dealNarrative: lead.dealNarrative,
    flags: lead.flags,
    dealStage: lead.dealStage,
    expectedValue: lead.expectedValue,
    dealValue: lead.dealValue,
    winProbability: lead.winProbability,
    pipelineValue: lead.pipelineValue,
    followUpDueDate: lead.followUpDueDate,
    followUpDueAt: lead.followUpDueAt,
    nextAction: lead.nextAction,
    nextActionDueAt: lead.nextActionDueAt,
    founderNotes: lead.founderNotes,
    pitchAngle: lead.pitchAngle,
    pitchText: lead.pitchText,
    whyRelevant: lead.whyRelevant,
    signalSummary: lead.signalSummary,
    stageEnteredAt: lead.stageEnteredAt,
    meetingScheduledAt: lead.meetingScheduledAt,
    proposalSentAt: lead.proposalSentAt,
    closedAt: lead.closedAt,
    followUpCount: lead.followUpCount,
    outboundCount: lead.outboundCount,
    stuckReason: lead.stuckReason,
    recommendedNextStep: lead.recommendedNextStep,
  };
}

function LeadField({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "number" | "date";
}) {
  return (
    <label className="space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} />
    </label>
  );
}

const inputClass =
  "w-full rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-primary/35";

const textareaClass =
  "w-full rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-primary/35";

const primaryButtonClass =
  "inline-flex items-center justify-center rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";

const secondaryButtonClass =
  "inline-flex items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm font-medium text-white transition hover:border-primary/30 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60";

const miniButtonClass =
  "inline-flex items-center gap-1 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-xs font-medium text-white transition hover:border-primary/30 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60";
