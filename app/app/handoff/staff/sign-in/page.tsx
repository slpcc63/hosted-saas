import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getPublicRouting } from "@/lib/request-routing";
import { isTwilioMessagingConfigured } from "@/lib/twilio";
import { describePhone, staffCodeMinutes } from "@/packages/closeout-core/staff";

import { isHandoffPreviewEnabled } from "../../preview";
import { changeStaffAddressAction, requestStaffCodeAction, verifyStaffCodeAction } from "../actions";
import { getChallenge, getStaffSession } from "../session";
import { areStaffTextsLive } from "../settings";
import { StaffShell } from "../staff-shell";

export const metadata: Metadata = {
  title: { absolute: "Sign in · Handoff" },
  manifest: "/app/handoff/staff/manifest",
  appleWebApp: { title: "Handoff" }
};

type SignInPageProps = { searchParams?: Promise<{ problem?: string; sent?: string }> };

export default async function StaffSignInPage({ searchParams }: SignInPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const { appHost } = await getPublicRouting();
  if (await getStaffSession()) redirect(appHost ? "/handoff/staff" : "/app/handoff/staff");
  const [challenge, params] = await Promise.all([getChallenge(), searchParams]);
  const textsLive = areStaffTextsLive(process.env, isTwilioMessagingConfigured());
  const problems: Record<string, string> = {
    address: textsLive ? "Enter your email address or a 10-digit mobile number." : "Enter your email address, like maya@example.com.",
    code: "That code isn't right, or it's too old. Check the newest message, or send a new code.",
    expired: "That took a little too long. Ask for a new code."
  };
  const problem = params?.problem ? problems[params.problem] : undefined;
  const hidden = <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />;
  const byText = challenge ? !challenge.destination.includes("@") : false;

  return (
    <StaffShell appHost={appHost} signedIn={false}>
      <main className="shell doxle-page">
        <div className="handoff-staff-page">
          {challenge ? (
            <>
              <header>
                <h1>Enter your code</h1>
                <p className="handoff-staff-lead">
                  If <strong>{byText ? describePhone(challenge.destination) : challenge.destination}</strong> is on your team&apos;s list, a 6-digit code is on its way. It works for {staffCodeMinutes} minutes.
                </p>
              </header>
              <div aria-live="polite" className="doxle-messages">
                {problem ? <p className="form-error">{problem}</p> : params?.sent ? <p className="form-success">If it doesn&apos;t arrive in a minute, check your {byText ? "number" : "spam folder"}, then ask again.</p> : null}
              </div>
              <section className="doxle-panel">
                <form action={verifyStaffCodeAction} className="doxle-form">
                  {hidden}
                  <div className="doxle-field">
                    <label htmlFor="code">6-digit code</label>
                    <input autoComplete="one-time-code" autoFocus className="handoff-code" id="code" inputMode="numeric" maxLength={7} name="code" pattern="[0-9 ]{6,7}" required title="The 6 digits from the message" />
                  </div>
                  <button className="pill primary pill-button" type="submit">Sign in</button>
                </form>
                <div className="handoff-staff-links">
                  <form action={requestStaffCodeAction}>
                    {hidden}
                    <input name="address" type="hidden" value={challenge.destination} />
                    <input name="again" type="hidden" value="1" />
                    <button className="pill-button" type="submit">Send a new code</button>
                  </form>
                  <form action={changeStaffAddressAction}>
                    {hidden}
                    <button className="pill-button" type="submit">Use a different {textsLive ? "email or number" : "email"}</button>
                  </form>
                </div>
              </section>
              <p className="handoff-staff-tip">No code? Ask your manager to check the {byText ? "number" : "email address"} they have for you.</p>
            </>
          ) : (
            <>
              <header>
                <h1>Sign in to Handoff</h1>
                <p className="handoff-staff-lead">Your shift checklist, on your phone. Sign in once and you&apos;ll stay signed in.</p>
              </header>
              <div aria-live="polite" className="doxle-messages">{problem ? <p className="form-error">{problem}</p> : null}</div>
              <section className="doxle-panel">
                <form action={requestStaffCodeAction} className="doxle-form">
                  {hidden}
                  <div className="doxle-field">
                    <label htmlFor="address">{textsLive ? "Email or mobile number" : "Email"}</label>
                    <input autoCapitalize="none" autoComplete={textsLive ? "username" : "email"} autoCorrect="off" id="address" name="address" required spellCheck={false} type={textsLive ? "text" : "email"} />
                    <p className="doxle-field-help">Use the one your manager added for you.{textsLive ? " If you enter a mobile number, we'll text you one code. Message and data rates may apply." : ""}</p>
                  </div>
                  <button className="pill primary pill-button" type="submit">Send me a code</button>
                </form>
              </section>
              <p className="handoff-staff-tip"><strong>Tip:</strong> add this page to your home screen first, then sign in from the new icon. On iPhone the icon keeps its own sign-in, so this saves you doing it twice.</p>
            </>
          )}
        </div>
      </main>
    </StaffShell>
  );
}
