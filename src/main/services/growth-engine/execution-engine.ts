import { shell } from "electron";
import type { OutreachDraft } from "../../../shared/models.js";

export async function openGmailDraft(email: string, draft: OutreachDraft) {
  const query = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: email,
    su: draft.subject,
    body: draft.body,
  });
  const url = `https://mail.google.com/mail/?${query.toString()}`;
  await shell.openExternal(url);
  return url;
}

export async function openWhatsApp(phone: string, draft: OutreachDraft) {
  const normalizedPhone = phone.replace(/[^\d]/g, "");
  const query = new URLSearchParams({ text: draft.body });
  const url = `https://wa.me/${normalizedPhone}?${query.toString()}`;
  await shell.openExternal(url);
  return url;
}
