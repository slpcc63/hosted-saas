import type { Metadata } from "next";
import { doxleIcons } from "@/lib/doxle-meta";
import { DoxleLegalShell, doxleLegalStyles as s } from "@/components/doxle/doxle-legal-shell";
import { doxleSiteOrigin } from "@/lib/doxle-contact";

// Public example of Sentinel's opt-in, served only on www.doxleapps.com/sentinel/sms-consent.
// The consent sentence must match the opt-in form Platform builds for SMS_CAMPAIGN=doxle, word for word.
export const metadata: Metadata = {
  title: "Sentinel text-message consent | Doxle",
  description: "How employees opt in to Sentinel's optional work text messages.",
  alternates: { canonical: `${doxleSiteOrigin}/sentinel/sms-consent` },
  icons: doxleIcons
};

export default function SentinelSmsConsentPage() {
  return <DoxleLegalShell>
    <p className={s.eyebrow}>Sentinel employee text messages</p>
    <h1>Text messages from Sentinel are optional</h1>
    <p>An employee first gets a private Sentinel link from their employer by email. On that secure page the employee can enter a mobile number and check the consent box shown below. No text is sent before the employee completes that step.</p>
    <section className={s.consentPanel} aria-labelledby="consent-example-heading">
      <h2 id="consent-example-heading">Consent shown on the secure form</h2>
      <label className={s.field}><span>US mobile number</span><input disabled placeholder="(555) 555-0123" type="tel" /></label>
      <label className={s.consent}><input disabled type="checkbox" />
        <span>I agree to receive recurring Doxle Sentinel texts about weekly time confirmations, missing punches, reminders and response receipts at the number provided. Message frequency varies, typically 1–3 messages per week. Message and data rates may apply. Consent is not a condition of employment. Reply <strong>STOP</strong> to opt out or <strong>HELP</strong> for help.</span>
      </label>
    </section>
    <p>Before joining, employees can read the <a href="/terms#sms">SMS terms</a> and the <a href="/privacy">Privacy Policy</a>. Texting <strong>START</strong> is not used to sign up.</p>
  </DoxleLegalShell>;
}
