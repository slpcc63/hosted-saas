// The words staff receive: the sign-up email and the sign-in code (email or text).
import { staffCodeMinutes } from "./staff-store.ts";

export type EmailContent = { subject: string; text: string; html: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[c] ?? c);
const firstName = (name: string) => name.trim().split(/\s+/)[0];

export function signUpEmail(input: { name: string; businessName: string | null; signInUrl: string }): EmailContent {
  const team = input.businessName ?? "Your team";
  const hello = `Hi ${firstName(input.name)},`;
  const intro = `${team} uses Handoff for shift checklists. You'll see what needs doing on your shift, check things off as you go, and leave a note for the next person if something has to wait.`;
  const how = "Open the link on your phone and enter this email address. We'll send you a 6-digit code. You only need to do this once.";
  const ignore = "Not expecting this? You can ignore this email.";
  return {
    subject: `${team.replace(/[\r\n]+/g, " ")} added you to Handoff`,
    text: `${hello}\n\n${intro}\n\n${how}\n\n${input.signInUrl}\n\n${ignore}`,
    html: `<p>${escapeHtml(hello)}</p><p>${escapeHtml(intro)}</p><p>${how}</p><p><a href="${escapeHtml(input.signInUrl)}" style="display:inline-block;padding:12px 18px;border-radius:12px;background:#354AC8;color:#ffffff;text-decoration:none;font-weight:700">Open Handoff</a></p><p>${ignore}</p>`
  };
}

export function codeEmail(code: string): EmailContent {
  const expires = `It works for ${staffCodeMinutes} minutes. If you didn't ask for it, you can ignore this email. Never share this code with anyone.`;
  return {
    subject: `${code} is your Handoff sign-in code`,
    text: `Your Handoff sign-in code is ${code}\n\n${expires}`,
    html: `<p>Your Handoff sign-in code is</p><p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</p><p>${expires}</p>`
  };
}

export function codeText(code: string): string {
  return `Handoff by Doxle: ${code} is your sign-in code. It works for ${staffCodeMinutes} minutes. Don't share it.`;
}
