import type { Metadata } from "next";
import { doxleIcons } from "@/lib/doxle-meta";
import { DoxleLegalShell, doxleLegalStyles as s } from "@/components/doxle/doxle-legal-shell";
import { doxleOperatorName, doxleSiteOrigin, doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-contact";

// Served only on www.doxleapps.com/privacy (see scripts/build-public-site.mjs).
export const metadata: Metadata = {
  title: "Privacy Policy | Doxle",
  description: "How Doxle handles information for its website, dashboard, Cadence, Sentinel and the Handoff prototype, including text-message consent.",
  alternates: { canonical: `${doxleSiteOrigin}/privacy` },
  icons: doxleIcons
};

const mail = <a href={doxleSupportHref}>{doxleSupportEmail}</a>;

export default function DoxlePrivacyPage() {
  return <DoxleLegalShell>
    <p className={s.eyebrow}>Updated December 5, 2026</p>
    <h1>Privacy Policy</h1>
    <p>This notice describes information handled by Doxle through doxleapps.com, the Doxle dashboard at app.doxleapps.com, Cadence, Sentinel and the Handoff prototype. For privacy questions or requests, contact {mail}.</p>

    <h2>Website visits and accounts</h2>
    <p>The public website gives product information and links to separate tools. Hosting services process technical request information, such as IP addresses, browser details, requested pages and timestamps, to deliver and secure the website. The public pages contain no advertising or analytics tracking code.</p>
    <p>When you use the Doxle dashboard, account information can include your name, email address, business and contact details, sign-in records (including Google sign-in, if you use it), account settings and subscription records. Sign-in uses session cookies. Employees don’t need a Doxle account to use a valid link from their employer.</p>

    <h2>Square connections and Cadence</h2>
    <p>An authorized manager connects a Square seller account through Square. Doxle processes the seller and team identifiers, schedules and timecards that the authorization allows.</p>
    <p>Cadence turns published Square shifts into private, read-only calendar feeds. A feed can include shift times, locations and the first names of coworkers on the same schedule. Your calendar app receives this information when you subscribe and may keep its own copy. Anyone holding a working feed or setup link may be able to read the schedule, so don’t forward these links. A manager can pause, replace or remove a feed; copies your calendar app already downloaded may remain there.</p>

    <h2>Sentinel and employee responses</h2>
    <p>Information can include employee names, work email addresses, optional mobile numbers, schedules, timecards, missing-punch records, time confirmations, message-delivery details, replies, notification preferences, consent records and manager review history. Doxle uses it to ask employees to confirm time, send enabled notifications, collect responses, support manager review, keep an audit trail, and operate and secure the service.</p>
    <p>When a business has turned on Square updates and given Doxle permission to change timecards, the approved times an employee reports for a missed clock-in or clock-out can be added to their Square timecard. Otherwise a manager reviews responses and Square isn’t changed.</p>
    <p>Private response and digest links work without an account. Keep them private, and ask your manager for a new one if a link is missing, expired or exposed.</p>

    <h2>Handoff prototype</h2>
    <p>The Handoff prototype uses sample checklist data. Changes are kept only for the current visit and reset when the page reloads. It doesn’t save checklist runs, connect to Square or perform a real clock-out. Don’t enter real employee, customer, payment or other sensitive information.</p>

    <h2>Service providers and sharing</h2>
    <p>Hosting and database providers, Square, email and text-message providers, and the calendar app you choose process the information needed for their part of the service. Their own privacy terms also apply. Information may also be disclosed when required by law or to investigate misuse and protect the service.</p>
    <p><strong>Mobile numbers, SMS consent records and messaging data are not sold or shared with third parties or affiliates for marketing or promotional purposes.</strong> Doxle gives them to service providers only as needed to run and secure Sentinel, or when required by law.</p>

    <h2>Choices, retention and requests</h2>
    <p>Contact your employer first to correct schedules, time records or access. To ask about information Doxle holds, or to request access, correction or deletion, email {mail}. Doxle may need to confirm your identity and check with the employer that supplied the records first.</p>
    <p>Account, workforce, consent and audit records don’t all expire automatically. Removing a feed or disconnecting Square doesn’t erase messages or calendar copies already delivered. Requests are handled with operational, security, employer record-keeping and legal requirements in mind; Doxle can’t promise immediate deletion of every copy or backup.</p>
    <p>Text messages are optional. Reply <strong>STOP</strong> to opt out or <strong>HELP</strong> for help. Message and data rates may apply. See the <a href="/terms#sms">SMS terms</a>. Opting out of texts doesn’t by itself remove existing work or consent records.</p>

    <h2>Changes and contact</h2>
    <p>Updates will appear here with a new date. Contact Doxle at {mail} about this notice, a privacy request or a link you think was exposed. Don’t include passwords, Square sign-in details or a full private employee link in your first email.</p>
    {doxleOperatorName ? <p>Operator: {doxleOperatorName}.</p> : null}
    <p><a href="/terms">Read the Terms of Use</a></p>
  </DoxleLegalShell>;
}
