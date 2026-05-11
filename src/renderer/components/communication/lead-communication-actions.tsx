import { useState, type ReactNode } from "react";
import { CalendarPlus2, Copy, Mail, MessageCircle, Phone, Pin, ThumbsUp } from "lucide-react";
import type { GeneratedMessagePreview, LeadRecord } from "../../../shared/models";

interface LeadCommunicationActionsProps {
  lead: LeadRecord;
  compact?: boolean;
  onToast?: (message: string) => void;
}

export function LeadCommunicationActions({
  lead,
  compact = false,
  onToast,
}: LeadCommunicationActionsProps) {
  const [preview, setPreview] = useState<GeneratedMessagePreview | null>(null);
  const [loading, setLoading] = useState<"email" | "whatsapp" | "copy" | "focus" | "interested" | "followup" | null>(null);

  const pitchLabel =
    lead.intelligence?.opportunityType === "website_opportunity"
      ? "Generate Website Pitch"
      : lead.intelligence?.opportunityType === "crm_follow_up_opportunity"
        ? "Generate CRM Pitch"
        : "Generate Automation Pitch";

  async function prepare(channel: "email" | "whatsapp" | "copy") {
    setLoading(channel);
    try {
      const nextPreview = await window.vanta.generateMessage({
        leadId: lead.id,
        channel: channel === "copy" ? "email" : channel,
        context: lead.intelligence?.recommendedPitch || lead.nextAction || lead.recommendedNextStep,
      });

      if (channel === "copy") {
        await navigator.clipboard.writeText(nextPreview.message);
        onToast?.(`Message ready to send for ${lead.companyName}. Copied to clipboard.`);
      } else {
        setPreview(nextPreview);
        onToast?.(`Message ready to send for ${lead.companyName}.`);
      }
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : "Failed to prepare message.");
    } finally {
      setLoading(null);
    }
  }

  async function openPreparedLink() {
    if (!preview) {
      return;
    }

    await window.vanta.openExternalUrl(preview.url);
    onToast?.(
      preview.channel === "whatsapp"
        ? "WhatsApp message opened for final confirmation."
        : "Gmail draft opened for final confirmation."
    );
    setPreview(null);
  }

  async function copyPreview() {
    if (!preview) {
      return;
    }

    await navigator.clipboard.writeText(preview.message);
    onToast?.("Message copied to clipboard.");
  }

  async function callLead() {
    if (!lead.phone.trim()) {
      onToast?.("This lead needs a phone number before you can place a call.");
      return;
    }

    await window.vanta.openExternalUrl(`tel:${lead.phone}`);
    onToast?.(`Opening call action for ${lead.companyName}.`);
  }

  async function addToFocusQueue() {
    setLoading("focus");
    try {
      await window.vanta.updateLead({
        ...toLeadInput(lead),
        id: lead.id,
        companyId: lead.companyId,
        priority: "HIGH",
        priorityScore: Math.max(85, lead.priorityScore, lead.intelligence?.qualificationScore ?? 0),
        escalationLevel: lead.escalationLevel === "critical" ? "critical" : "high",
        nextAction: lead.intelligence?.nextBestAction || lead.nextAction || "Move into Focus Queue and send targeted outreach",
        recommendedNextStep: "Now in Focus Queue. Run the recommended pitch and execute the next touch.",
        dealNarrative: lead.dealNarrative || `Pinned as a ${lead.intelligence?.opportunityType?.replaceAll("_", " ") ?? "priority"} opportunity.`,
      });
      onToast?.(`${lead.companyName} was pushed into Focus Queue.`);
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : "Failed to add lead to Focus Queue.");
    } finally {
      setLoading(null);
    }
  }

  async function markInterested() {
    setLoading("interested");
    try {
      await window.vanta.markLeadReplied({ leadId: lead.id });
      onToast?.(`${lead.companyName} marked as interested.`);
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : "Failed to mark as interested.");
    } finally {
      setLoading(null);
    }
  }

  async function scheduleFollowUp() {
    setLoading("followup");
    try {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const followUpDueDate = tomorrow.toISOString().slice(0, 10);
      await window.vanta.updateLead({
        ...toLeadInput(lead),
        id: lead.id,
        companyId: lead.companyId,
        followUpDueDate,
        followUpDueAt: tomorrow.toISOString(),
        nextActionDueAt: tomorrow.toISOString(),
        nextAction: `Follow up on ${lead.intelligence?.opportunityType?.replaceAll("_", " ") ?? "the opportunity"}`,
        recommendedNextStep: "Scheduled for follow-up. Re-open with the detected pain point and a direct CTA.",
      });
      onToast?.(`Follow-up scheduled for ${lead.companyName}.`);
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : "Failed to schedule follow-up.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <>
      <div className={`flex flex-wrap gap-2 ${compact ? "" : "pt-2"}`}>
        <ActionButton
          compact={compact}
          disabled={loading !== null}
          icon={<Copy className="h-4 w-4" />}
          label={pitchLabel}
          onClick={() => void prepare("copy")}
        />
        <ActionButton
          compact={compact}
          disabled={loading !== null}
          icon={<MessageCircle className="h-4 w-4" />}
          label={loading === "whatsapp" ? "Preparing..." : "Send WhatsApp"}
          onClick={() => void prepare("whatsapp")}
        />
        <ActionButton
          compact={compact}
          disabled={loading !== null}
          icon={<Mail className="h-4 w-4" />}
          label={loading === "email" ? "Preparing..." : "Send Email"}
          onClick={() => void prepare("email")}
        />
        <ActionButton
          compact={compact}
          disabled={loading !== null}
          icon={<Pin className="h-4 w-4" />}
          label={loading === "focus" ? "Adding..." : "Add to Focus Queue"}
          onClick={() => void addToFocusQueue()}
        />
        <ActionButton
          compact={compact}
          disabled={loading !== null}
          icon={<ThumbsUp className="h-4 w-4" />}
          label={loading === "interested" ? "Updating..." : "Mark Interested"}
          onClick={() => void markInterested()}
        />
        <ActionButton
          compact={compact}
          disabled={loading !== null}
          icon={<CalendarPlus2 className="h-4 w-4" />}
          label={loading === "followup" ? "Scheduling..." : "Schedule Follow-up"}
          onClick={() => void scheduleFollowUp()}
        />
        <ActionButton
          compact={compact}
          disabled={false}
          icon={<Phone className="h-4 w-4" />}
          label="Call Lead"
          onClick={() => void callLead()}
        />
      </div>

      {preview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4">
          <div className="w-full max-w-2xl rounded-[28px] border border-white/10 bg-[#09111f] p-6 shadow-2xl">
            <div className="text-xs uppercase tracking-[0.2em] text-primary">Message Preview</div>
            <div className="mt-2 text-2xl font-semibold text-white">{lead.companyName}</div>
            <div className="mt-2 text-sm text-slate-400">
              Review the message first. Opening {preview.channel === "whatsapp" ? "WhatsApp" : "Gmail"} still requires your final send confirmation.
            </div>
            <div className="mt-5 rounded-3xl border border-white/8 bg-white/[0.03] p-4">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Subject</div>
              <div className="mt-2 text-sm text-white">{preview.subject}</div>
              <div className="mt-4 text-xs uppercase tracking-[0.2em] text-slate-500">Message</div>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-200">{preview.message}</div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setPreview(null)} className={secondaryButtonClass}>
                Cancel
              </button>
              <button type="button" onClick={() => void copyPreview()} className={secondaryButtonClass}>
                Copy Message
              </button>
              <button type="button" onClick={() => void openPreparedLink()} className={primaryButtonClass}>
                Open {preview.channel === "whatsapp" ? "WhatsApp" : "Gmail"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function toLeadInput(lead: LeadRecord) {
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

function ActionButton({
  compact,
  disabled,
  icon,
  label,
  onClick,
}: {
  compact: boolean;
  disabled: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={
        compact
          ? "inline-flex items-center gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-xs font-medium text-white transition hover:border-primary/30 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60"
          : secondaryButtonClass
      }
    >
      {icon}
      {label}
    </button>
  );
}

const primaryButtonClass =
  "inline-flex items-center justify-center rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-slate-950 transition hover:opacity-90";

const secondaryButtonClass =
  "inline-flex items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm font-medium text-white transition hover:border-primary/30 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60";
