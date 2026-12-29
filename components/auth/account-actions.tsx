"use client";

import { useState } from "react";

import { authClient } from "@/packages/identity/auth-client";

type AccountActionsProps = {
  email: string;
  emailVerified: boolean;
  // Why this account cannot be deleted here, or null.
  keptReason: string | null;
  returnPath: string;
};

// Confirming the sign-in email (needed for the Doxle creative apps) and deleting the account. Both send an email
// first, and nothing changes until its link is used.
export function AccountActions({ email, emailVerified, keptReason, returnPath }: AccountActionsProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<{ error?: { message?: string } | null }>, sent: string) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const response = await work();
      if (response.error) {
        setError(response.error.message ?? "That did not work.");
        return;
      }
      setMessage(sent);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="doxle-panel">
      <h2>Email and account</h2>
      <dl className="doxle-facts">
        <div>
          <dt>Email confirmed</dt>
          <dd>{emailVerified ? "Yes" : "Not yet"}</dd>
        </div>
      </dl>
      {emailVerified ? null : (
        <>
          <p className="doxle-panel-help">The Doxle creative apps need a confirmed email before you can sign in to them.</p>
          <button
            className="pill pill-button"
            disabled={busy}
            onClick={() => void run(() => authClient.sendVerificationEmail({ email, callbackURL: returnPath }), `We sent a confirmation link to ${email}.`)}
            type="button"
          >
            Send confirmation email
          </button>
        </>
      )}
      {keptReason ? (
        <p className="doxle-panel-help">{keptReason}</p>
      ) : (
        <>
          <p className="doxle-panel-help">
            Deleting your account cannot be undone. We email you a link to confirm first.
          </p>
          <button
            className="pill pill-button"
            disabled={busy}
            onClick={() => void run(() => authClient.deleteUser({ callbackURL: "/" }), "Check your email for the link that confirms deleting your account.")}
            type="button"
          >
            Delete my account
          </button>
        </>
      )}
      {message ? <p aria-live="polite" className="form-success">{message}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}
    </section>
  );
}
