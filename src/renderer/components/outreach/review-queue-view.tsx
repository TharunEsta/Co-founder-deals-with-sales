import { useEffect, useMemo, useState } from "react";
import { CheckCheck, Copy, Mail, MessageCircle, RefreshCcw, Send, ShieldCheck, SkipForward, Sparkles } from "lucide-react";
import type { ReviewQueueItem, WorkspaceSnapshot } from "../../../shared/models";
import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

interface ReviewQueueViewProps {
  snapshot: WorkspaceSnapshot;
  onToast?: (message: string) => void;
}

type DraftState = {
  subject: string;
  emailMessage: string;
  whatsappMessage: string;
  skipped: boolean;
  approved: boolean;
};

export function ReviewQueueView({ snapshot, onToast }: ReviewQueueViewProps) {
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [statusMessage, setStatusMessage] = useState(
    snapshot.leads.length > 0
      ? "Loading your hottest workspace leads into the review queue."
      : "No leads are loaded yet. Start with a fresh lead fetch to build your first review batch."
  );

  useEffect(() => {
    if (snapshot.leads.length > 0) {
      void buildQueue({ targetCount: 20 });
    }
  }, [snapshot.leads.length]);

  const visibleQueue = useMemo(
    () => queue.filter((item) => !drafts[item.lead.id]?.skipped),
    [drafts, queue]
  );
  const approvedQueue = useMemo(
    () => visibleQueue.filter((item) => drafts[item.lead.id]?.approved),
    [drafts, visibleQueue]
  );

  async function buildQueue(input: { targetCount: number; fetchFreshLeads?: boolean }) {
    setBusy(true);
    setStatusMessage(
      input.fetchFreshLeads
        ? "Finding fresh leads, ranking intent, and preparing drafts. This can take a minute."
        : "Refreshing the hottest leads already in your workspace."
    );
    try {
      const items = await withTimeout(window.vanta.buildReviewQueue(input), 15000);
      setQueue(items);
      setDrafts(
        Object.fromEntries(
          items.map((item) => [
            item.lead.id,
            {
              subject: item.emailDraft.subject,
              emailMessage: item.emailDraft.message,
              whatsappMessage: item.whatsappDraft.message,
              skipped: false,
              approved: false,
            },
          ])
        )
      );
      setStatusMessage(
        items.length > 0
          ? `Prepared ${items.length} review-ready leads for this session.`
          : input.fetchFreshLeads
            ? "Lead fetch finished, but nothing high-signal was added yet. Try again or broaden the workspace first."
            : "No review-ready leads are in the workspace yet. Fetch a fresh batch to start outreach."
      );
      onToast?.(
        items.length > 0
          ? `Prepared ${items.length} review-ready leads.`
          : "No review-ready leads are available yet."
      );
    } catch (error) {
      setStatusMessage("Lead building hit an error. Review the toast and try again.");
      onToast?.(error instanceof Error ? error.message : "Failed to build review queue.");
    } finally {
      setBusy(false);
    }
  }

  async function openMessage(item: ReviewQueueItem, channel: "email" | "whatsapp") {
    if (channel === "email" && !item.lead.email.trim()) {
      onToast?.(`No email was found for ${item.lead.companyName}.`);
      return;
    }

    if (channel === "whatsapp" && !item.lead.phone.trim()) {
      onToast?.(`No WhatsApp number was found for ${item.lead.companyName}.`);
      return;
    }

    const draft = drafts[item.lead.id];
    await window.vanta.openExternalUrl(
      channel === "email"
        ? `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(
            item.lead.email
          )}&su=${encodeURIComponent(draft?.subject || item.emailDraft.subject)}&body=${encodeURIComponent(
            draft?.emailMessage || item.emailDraft.message
          )}`
        : `https://wa.me/${item.lead.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
            draft?.whatsappMessage || item.whatsappDraft.message
          )}`
    );
    onToast?.(`${channel === "email" ? "Email" : "WhatsApp"} opened for ${item.lead.companyName}.`);
  }

  async function copyMessage(item: ReviewQueueItem, channel: "email" | "whatsapp") {
    const draft = drafts[item.lead.id];
    const message =
      channel === "email"
        ? draft?.emailMessage || item.emailDraft.message
        : draft?.whatsappMessage || item.whatsappDraft.message;
    await navigator.clipboard.writeText(message);
    onToast?.("Message copied to clipboard.");
  }

  function skipLead(leadId: string) {
    setDrafts((current) => ({
      ...current,
      [leadId]: {
        ...current[leadId],
        skipped: true,
        approved: false,
      },
    }));
  }

  function updateDraft(leadId: string, updates: Partial<DraftState>) {
    setDrafts((current) => ({
      ...current,
      [leadId]: {
        ...current[leadId],
        ...updates,
        approved:
          "subject" in updates || "emailMessage" in updates || "whatsappMessage" in updates
            ? false
            : (updates.approved ?? current[leadId]?.approved ?? false),
      },
    }));
  }

  function approveLead(leadId: string) {
    setDrafts((current) => ({
      ...current,
      [leadId]: {
        ...current[leadId],
        approved: true,
      },
    }));
  }

  function approveAllVisible() {
    setDrafts((current) =>
      Object.fromEntries(
        Object.entries(current).map(([leadId, draft]) => [
          leadId,
          draft.skipped ? draft : { ...draft, approved: true },
        ])
      )
    );
    onToast?.("Marked all visible drafts as approved.");
  }

  async function sendApprovedToday() {
    setBusy(true);
    try {
      for (const item of approvedQueue.slice(0, 20)) {
        await openMessage(item, item.recommendedChannel);
      }
      onToast?.(`Opened ${Math.min(approvedQueue.length, 20)} approved drafts for sending.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <SectionHeading
          eyebrow="Review Queue"
          title="Process high-quality outreach in one focused session"
          description="Vanta ranks the hottest real leads, prepares personalized drafts, and lets you review, edit, and open WhatsApp or Gmail quickly without auto-sending."
        />
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => void buildQueue({ targetCount: 20, fetchFreshLeads: true })} className={primaryButtonClass} disabled={busy}>
            <Sparkles className="h-4 w-4" />
            {busy ? "Building..." : "Find 20 Fresh Leads"}
          </button>
          <button type="button" onClick={() => void buildQueue({ targetCount: 20 })} className={secondaryButtonClass} disabled={busy}>
            <RefreshCcw className="h-4 w-4" />
            {busy ? "Refreshing..." : "Build from Workspace"}
          </button>
          <button type="button" onClick={() => void buildQueue({ targetCount: 50, fetchFreshLeads: true })} className={secondaryButtonClass} disabled={busy}>
            <RefreshCcw className="h-4 w-4" />
            Expand to 50
          </button>
          <button type="button" onClick={() => approveAllVisible()} className={secondaryButtonClass} disabled={busy || visibleQueue.length === 0}>
            <CheckCheck className="h-4 w-4" />
            Approve Visible 20
          </button>
          <button type="button" onClick={() => void sendApprovedToday()} className={secondaryButtonClass} disabled={busy || approvedQueue.length === 0}>
            <Send className="h-4 w-4" />
            Send Approved
          </button>
        </div>
        <div className="mt-4 text-sm text-slate-400">{statusMessage}</div>
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          <MetricCard label="Queued Leads" value={String(visibleQueue.length)} />
          <MetricCard label="Approved" value={String(approvedQueue.length)} />
          <MetricCard label="Hot Leads" value={String(snapshot.hotLeads.length)} />
          <MetricCard label="Ready to Send" value={String(visibleQueue.filter((item) => item.lead.email || item.lead.phone).length)} />
        </div>
      </Card>

      <div className="space-y-4">
        {visibleQueue.map((item, index) => {
          const draft = drafts[item.lead.id];
          return (
            <Card key={item.lead.id} className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-primary">Queue #{index + 1}</div>
                  <div className="mt-2 text-2xl font-semibold text-white">{item.lead.companyName}</div>
                  <div className="mt-1 text-sm text-slate-400">
                    {item.lead.contactName || "No contact"} | {item.lead.location || "Location pending"} | score {item.lead.score}/100
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs text-primary">
                      {item.opportunityType ? item.opportunityType.replaceAll("_", " ") : "opportunity pending"}
                    </span>
                    <span className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-xs text-slate-300">
                      {item.lead.intelligence?.leadPotential ?? item.lead.priority}
                    </span>
                  </div>
                  <div className="mt-3 text-sm leading-6 text-slate-300">{item.rationale}</div>
                  <div className="mt-2 text-sm leading-6 text-slate-400">
                    {item.lead.intelligence?.recommendedPitch || item.nextBestAction}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
                    Recommended: <span className="text-primary">{item.recommendedChannel}</span>
                  </div>
                  <div
                    className={`rounded-2xl border px-4 py-3 text-sm ${
                      draft.approved
                        ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
                        : "border-amber-400/20 bg-amber-400/10 text-amber-200"
                    }`}
                  >
                    {draft.approved ? "Approved for send" : "Needs final approval"}
                  </div>
                </div>
              </div>

              <div className="mt-6 grid gap-4 xl:grid-cols-2">
                <div className="space-y-3 rounded-3xl border border-white/8 bg-white/[0.02] p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Email Draft</div>
                  <input
                    value={draft.subject}
                    onChange={(event) => updateDraft(item.lead.id, { subject: event.target.value })}
                    className={inputClass}
                  />
                  <textarea
                    value={draft.emailMessage}
                    onChange={(event) => updateDraft(item.lead.id, { emailMessage: event.target.value })}
                    className={`${textareaClass} min-h-[220px]`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => approveLead(item.lead.id)} className={secondaryButtonClass}>
                      <ShieldCheck className="h-4 w-4" />
                      Approve
                    </button>
                    <button type="button" onClick={() => void openMessage(item, "email")} className={primaryButtonClass} disabled={!draft.approved}>
                      <Mail className="h-4 w-4" />
                      Send Email
                    </button>
                    <button type="button" onClick={() => void copyMessage(item, "email")} className={secondaryButtonClass}>
                      <Copy className="h-4 w-4" />
                      Copy
                    </button>
                  </div>
                </div>

                <div className="space-y-3 rounded-3xl border border-white/8 bg-white/[0.02] p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-500">WhatsApp Draft</div>
                  <textarea
                    value={draft.whatsappMessage}
                    onChange={(event) => updateDraft(item.lead.id, { whatsappMessage: event.target.value })}
                    className={`${textareaClass} min-h-[258px]`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => approveLead(item.lead.id)} className={secondaryButtonClass}>
                      <ShieldCheck className="h-4 w-4" />
                      Approve
                    </button>
                    <button type="button" onClick={() => void openMessage(item, "whatsapp")} className={primaryButtonClass} disabled={!draft.approved}>
                      <MessageCircle className="h-4 w-4" />
                      Send WhatsApp
                    </button>
                    <button type="button" onClick={() => void copyMessage(item, "whatsapp")} className={secondaryButtonClass}>
                      <Copy className="h-4 w-4" />
                      Copy
                    </button>
                    <button type="button" onClick={() => skipLead(item.lead.id)} className={secondaryButtonClass}>
                      <SkipForward className="h-4 w-4" />
                      Skip
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}

        {visibleQueue.length === 0 ? (
          <Card className="p-6 text-sm text-slate-400">
            The review queue is empty. Build a fresh lead batch to start a new outreach session.
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("The review queue took too long to respond. Restart `npm run dev` so Electron reloads the latest main-process code, then try again."));
    }, timeoutMs);

    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timer);
        reject(error);
      });
  });
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <div className="mt-3 text-2xl font-semibold text-white">{value}</div>
    </div>
  );
}

const inputClass =
  "w-full rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-primary/35";

const textareaClass =
  "w-full rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition focus:border-primary/35";

const primaryButtonClass =
  "inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";

const secondaryButtonClass =
  "inline-flex items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm font-medium text-white transition hover:border-primary/30 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60";
