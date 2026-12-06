import type { Metadata } from "next";
import { doxleIcons } from "@/lib/doxle-meta";
import { DoxleLegalShell, doxleLegalStyles as s } from "@/components/doxle/doxle-legal-shell";
import { doxleSiteOrigin, doxleSmsNumberDisplay, doxleSmsNumberHref, doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-contact";

// Served only on www.doxleapps.com/terms (see scripts/build-public-site.mjs).
export const metadata: Metadata = {
  title: "Terms of Use and SMS Terms | Doxle",
  description: "Terms for the Doxle website, pilot and prototype access, and Sentinel's optional employee text messages.",
  alternates: { canonical: `${doxleSiteOrigin}/terms` },
  icons: doxleIcons
};

const mail = <a href={doxleSupportHref}>{doxleSupportEmail}</a>;

export default function DoxleTermsPage() {
  return <DoxleLegalShell>
    <p className={s.eyebrow}>Updated December 5, 2026</p>
    <h1>Terms of Use</h1>
    <p>These terms cover the Doxle website and the tools linked from it. Questions: {mail}. A separate customer or pilot agreement may add terms for that customer.</p>

    <h2>Current availability</h2>
    <p>Cadence: pilot starting soon. Sentinel: assisted demo. Handoff: interactive prototype. Paid self-service sign-up isn’t open. Signing in doesn’t buy a plan or grant access by itself. Pilot scope, price and features are confirmed with each business before any purchase.</p>

    <h2>Authorized access</h2>
    <p>Owners and managers must be authorized to connect their business, see workforce information and invite employees. Keep sign-in details and private employee links secure. Don’t use another business’s account or links, get around access controls, scrape private workforce data or interfere with the service. Employees should use the link their employer provides and ask their manager for help with access or corrections.</p>

    <h2>Square and calendars</h2>
    <p>Square handles seller authorization and remains the source of truth for published schedules and timecards. Cadence is read-only; updates depend on Square publishing and on how often your calendar app refreshes, so don’t rely on it for urgent schedule changes.</p>
    <p>When an employee misses a clock-in or clock-out, they can tell Sentinel the times they actually worked. Sentinel adds or completes their Square timecard with those times only when the business has turned on Square updates, has given permission to change timecards, and the reported times are approved (by a manager, or automatically if the business chose that). Reported times that are far outside the scheduled shift, or that don’t add up, always go to a manager instead. Employers remain responsible for checking their official schedules, timekeeping, payroll and employment records.</p>
    <p>Doxle is a separate service from Square. Square and the calendar, email, messaging and hosting services involved have their own terms.</p>

    <h2>Handoff prototype</h2>
    <p>The prototype shows sample tasks, exceptions, a manager summary and a simulated clock-out. It resets on reload, saves nothing and doesn’t change Square. Use sample information only. It isn’t a record-keeping system or proof that an employee clocked out.</p>

    <h2>Service limits and support</h2>
    <p>Pilot, demo and prototype features may be incomplete, change or be unavailable. Check with Doxle before relying on a tool for business operations. The website doesn’t promise uninterrupted delivery, immediate refresh or any payroll outcome. Access may be limited or suspended to deal with misuse, security concerns or the agreed pilot scope. Help: {mail}.</p>

    <h2 id="sms">Sentinel text messages (SMS terms)</h2>
    <h3>Program name and purpose</h3>
    <p>Doxle Sentinel sends non-marketing work notifications to employees who opt in: time-confirmation requests, reminders about outstanding responses, missing-punch notices, weekly reminders about unresolved punches, and response receipts. Texts may include a secure link where employees confirm whether they worked and give their actual times for manager review. Employees can also reply with the short codes shown in the text. Texting is turned on per business; this description doesn’t mean texting is on for every account.</p>
    <h3>How to join</h3>
    <p>Employees join only from a private Sentinel link their employer sends by email. On that secure page the employee enters their own US mobile number and checks an unchecked consent box (<a href="/sentinel/sms-consent">see an example</a>). Consent is optional and is not a condition of employment or purchase. Texting a keyword doesn’t sign you up.</p>
    <h3>How often and cost</h3>
    <p>Message frequency varies, typically 1–3 messages per week. Message and data rates may apply. Carriers are not liable for delayed or undelivered messages.</p>
    <h3>Stopping and help</h3>
    <p>Reply <strong>STOP</strong> to cancel (CANCEL, QUIT, END, UNSUBSCRIBE, STOPALL, REVOKE and OPTOUT also work). You’ll get one confirmation text and no further messages. Reply <strong>START</strong> to rejoin. Reply <strong>HELP</strong> or <strong>INFO</strong> for help, text <a href={doxleSmsNumberHref}>{doxleSmsNumberDisplay}</a>, or email {mail}. Your manager can keep using email.</p>
    <h3>Privacy and eligibility</h3>
    <p>The program is for employees invited by a business using Sentinel. Texting may be suspended to prevent misuse or meet carrier, legal or security requirements. See the <a href="/privacy">Privacy Policy</a>, including how mobile numbers and consent records are handled.</p>

    <h2>Updates</h2>
    <p>Changes will be posted here with a new date. Contact Doxle before starting a pilot or changing an agreed service if you need to know which terms apply.</p>
  </DoxleLegalShell>;
}
