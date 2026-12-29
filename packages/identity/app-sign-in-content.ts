// The emails for "Login with Doxle": checking an email address, and confirming that an account should be deleted.
// Plain functions, so tests can read them without sending anything.
export type AccountEmailContent = {
  html: string;
  subject: string;
  text: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => {
    const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" };
    return entities[character] ?? character;
  });
}

function greetingFor(displayName?: string | null) {
  return displayName?.trim() ? `Hi ${displayName.trim()},` : "Hello,";
}

function button(url: string, label: string) {
  return `<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 18px;border-radius:999px;background:#1f6f5b;color:#ffffff;text-decoration:none;font-weight:700">${escapeHtml(label)}</a></p>`;
}

export function createVerifyEmailContent(input: { displayName?: string | null; verifyUrl: string }): AccountEmailContent {
  const greeting = greetingFor(input.displayName);
  return {
    subject: "Confirm your email for Doxle",
    text: `${greeting}\n\nUse this link to confirm that this email address is yours:\n${input.verifyUrl}\n\nThe Doxle creative apps need a confirmed email before you can sign in to them. If you did not ask for this, you can ignore this email.`,
    html: `<p>${escapeHtml(greeting)}</p><p>Use the button below to confirm that this email address is yours.</p>${button(input.verifyUrl, "Confirm email")}<p>The Doxle creative apps need a confirmed email before you can sign in to them. If you did not ask for this, you can ignore this email.</p>`
  };
}

export function createDeleteAccountContent(input: { displayName?: string | null; deleteUrl: string }): AccountEmailContent {
  const greeting = greetingFor(input.displayName);
  return {
    subject: "Confirm deleting your Doxle account",
    text: `${greeting}\n\nSomeone asked to delete the Doxle account for this email. Use this link to confirm:\n${input.deleteUrl}\n\nDeleting it cannot be undone. If you did not ask for this, ignore this email and nothing changes.`,
    html: `<p>${escapeHtml(greeting)}</p><p>Someone asked to delete the Doxle account for this email.</p>${button(input.deleteUrl, "Delete my account")}<p>Deleting it cannot be undone. If you did not ask for this, ignore this email and nothing changes.</p>`
  };
}
