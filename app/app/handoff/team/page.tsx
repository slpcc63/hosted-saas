import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { getAppOrigin } from "@/lib/deployment";
import { getPublicRouting } from "@/lib/request-routing";
import { isTwilioMessagingConfigured } from "@/lib/twilio";
import { describePhone, listStaff, type StaffMember } from "@/packages/closeout-core/staff";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { isHandoffPreviewEnabled } from "../preview";
import "../setup/handoff-setup.css";
import { areStaffTextsLive } from "../staff/settings";
import { addStaffAction, removeStaffAction, resendInviteAction, signOutPhonesAction, updateStaffAction } from "./actions";
import "./team.css";

export const metadata: Metadata = { title: "Handoff team" };

type TeamPageProps = { searchParams?: Promise<{ error?: string; saved?: string }> };

const savedMessages: Record<string, string> = {
  added: "Added. Their sign-up email is on its way.",
  added_no_email: "Added. Share the sign-in link below with them.",
  added_not_sent: "Added, but the sign-up email couldn't be sent. Open their name to try again, or share the link below yourself.",
  invited: "Sign-up email sent.",
  removed: "Removed. Their phone is signed out, and their past checklists are kept.",
  signed_out: "Signed out on every phone. They can sign in again with a new code.",
  updated: "Saved."
};

function StaffFields({ id, person, textsLive }: { id: string; person?: StaffMember; textsLive: boolean }) {
  return (
    <>
      <div className="doxle-field">
        <label htmlFor={`${id}-name`}>Name</label>
        <input autoComplete="off" defaultValue={person?.name} id={`${id}-name`} maxLength={80} name="name" required />
      </div>
      <div className="doxle-field">
        <label htmlFor={`${id}-email`}>Email{textsLive ? " (optional with a mobile number)" : ""}</label>
        <input autoComplete="off" defaultValue={person?.email ?? ""} id={`${id}-email`} name="email" required={!textsLive} type="email" />
      </div>
      <div className="doxle-field">
        <label htmlFor={`${id}-phone`}>Mobile number (optional)</label>
        <input autoComplete="off" defaultValue={person?.phone ? describePhone(person.phone) : ""} id={`${id}-phone`} name="phone" type="tel" />
        <p className="doxle-field-help">{textsLive ? "They can ask for their sign-in code by text at this number." : "Texts aren't on yet, so codes go by email. Once texting starts, they can use this number too."}</p>
      </div>
    </>
  );
}

function statusOf(person: StaffMember) {
  if (person.signedInPhones) return { label: "Signed in", tone: "good" };
  if (person.firstSignedInAt) return { label: "Signed out", tone: "neutral" };
  return person.invitedAt ? { label: "Invited", tone: "neutral" } : { label: "Not invited yet", tone: "neutral" };
}

export default async function HandoffTeamPage({ searchParams }: TeamPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const { appHost } = await getPublicRouting();
  const base = appHost ? "/handoff" : "/app/handoff";
  const { customer } = await requireCurrentCustomer(`${base}/team`);
  const [staff, params] = await Promise.all([listStaff((s, v) => db.query(s, v), customer.id), searchParams]);
  const textsLive = areStaffTextsLive(process.env, isTwilioMessagingConfigured());
  const saved = params?.saved ? savedMessages[params.saved] : null;
  const error = params?.error ? (params.error === "unexpected" ? "Something went wrong. Nothing was changed." : params.error) : null;
  const hidden = (person?: StaffMember) => (
    <>
      <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />
      {person ? <input name="staffId" type="hidden" value={person.id} /> : null}
    </>
  );

  return (
    <>
      <SiteHeader appMode />
      <main className="shell doxle-page handoff-team">
        <PageHeader
          actions={<a className="pill" href={`${base}/setup`}>Back to setup</a>}
          description="Add the people who use Handoff. Each person gets one sign-up email, signs in once on their own phone with a 6-digit code, and stays signed in."
          status={{ label: "Preview: customers can't see this yet", tone: "attention" }}
          title="Handoff team"
        />
        <div aria-live="polite" className="doxle-messages">
          {saved ? <p className="form-success">{saved}</p> : null}
          {error ? <p className="form-error">{error}</p> : null}
        </div>

        <div className="doxle-two-col">
          <section className="doxle-panel">
            <h2>Your team</h2>
            {staff.length ? (
              <div className="doxle-rows">
                {staff.map((person) => {
                  const status = statusOf(person);
                  return (
                    <details className="doxle-row-card" key={person.id}>
                      <summary>
                        <span className="doxle-row-name">{person.name}</span>
                        <span className="doxle-row-detail">{person.email ?? (person.phone ? describePhone(person.phone) : "")}</span>
                        <span className={`doxle-chip ${status.tone}`}>{status.label}</span>
                        <span className="pill doxle-row-action">Edit</span>
                      </summary>
                      <div className="doxle-row-body">
                        <form action={updateStaffAction} className="doxle-form">
                          {hidden(person)}
                          <StaffFields id={`staff-${person.id}`} person={person} textsLive={textsLive} />
                          <p className="doxle-field-help">Changing the email or number they signed in with signs their phone out.</p>
                          <div className="doxle-form-actions">
                            <button className="pill primary pill-button" type="submit">Save</button>
                          </div>
                        </form>
                        <div className="handoff-row-tools">
                          {person.email ? (
                            <form action={resendInviteAction}>
                              {hidden(person)}
                              <button className="pill pill-button" type="submit">{person.invitedAt ? "Send the sign-up email again" : "Send the sign-up email"}</button>
                            </form>
                          ) : null}
                          {person.signedInPhones ? (
                            <form action={signOutPhonesAction}>
                              {hidden(person)}
                              <button className="pill pill-button" type="submit">Lost phone? Sign them out</button>
                            </form>
                          ) : null}
                          <details className="handoff-danger">
                            <summary>Remove from team…</summary>
                            <form action={removeStaffAction}>
                              {hidden(person)}
                              <button className="pill pill-button" type="submit">Yes, remove {person.name}</button>
                            </form>
                          </details>
                        </div>
                      </div>
                    </details>
                  );
                })}
              </div>
            ) : (
              <p className="doxle-empty">No one yet. Add your first person and they&apos;ll get a sign-up email.</p>
            )}
          </section>

          <div className="doxle-stack">
            <section className="doxle-panel">
              <h2>Add a person</h2>
              <form action={addStaffAction} className="doxle-form" style={{ marginTop: "1rem" }}>
                {hidden()}
                <StaffFields id="new" textsLive={textsLive} />
                <div className="doxle-form-actions">
                  <button className="pill primary pill-button" type="submit">Add and send sign-up email</button>
                </div>
              </form>
            </section>
            <section className="doxle-panel">
              <h2>Sign-in link</h2>
              <p className="doxle-panel-help">The same link works for everyone on your team list. It&apos;s safe to post in the break room: only people on the list can get a code.</p>
              <p style={{ overflowWrap: "anywhere" }}><code>{getAppOrigin()}/app/handoff/staff</code></p>
            </section>
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
