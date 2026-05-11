import { founderProfileSeed } from "../seeds/founder-profile.js";
import type { GeneratedMessageInput, GeneratedMessagePreview } from "../../shared/models.js";
import { generateLeadMessage } from "./intelligence-service.js";
import { getLeadById } from "./lead-service.js";

const DEFAULT_EMAIL = "founder@revantaai.com";
const DEFAULT_WHATSAPP = "919014719422";

export async function prepareGeneratedMessage(
  input: GeneratedMessageInput
): Promise<GeneratedMessagePreview> {
  const lead = getLeadById(input.leadId);
  const draft = await generateLeadMessage(input.leadId, input.channel, input.context);
  const emailTarget = lead.email.trim();
  const whatsappTarget = lead.phone.replace(/[^\d]/g, "");

  if (input.channel === "email" && !emailTarget) {
    throw new Error(`No email was found for ${lead.companyName}.`);
  }

  if (input.channel === "whatsapp" && !whatsappTarget) {
    throw new Error(`No WhatsApp number was found for ${lead.companyName}.`);
  }

  return {
    leadId: input.leadId,
    channel: input.channel,
    message: draft.message,
    subject: draft.subject,
    url:
      input.channel === "whatsapp"
        ? `https://wa.me/${whatsappTarget}?text=${encodeURIComponent(draft.message)}`
        : `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(
            emailTarget
          )}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.message)}`,
  };
}

export function getDefaultCommunicationTargets() {
  return {
    email: founderProfileSeed.emails[0] || DEFAULT_EMAIL,
    whatsapp: `+91 ${founderProfileSeed.phone}` || "+91 9014719422",
  };
}
