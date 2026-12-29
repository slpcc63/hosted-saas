import type { NextRequest } from "next/server";

import { getInboundReplyText } from "@/lib/sms-campaign";
import { processInboundTimeCardSms } from "@/lib/time-card-email-workflow";
import { getTwilioAuthToken } from "@/lib/twilio";
import {
  formDataToTwilioParameters,
  getTwilioParameter,
  validateTwilioSignature
} from "@/lib/twilio-webhook";

export const dynamic = "force-dynamic";

function twiml(message?: string) {
  const escaped = message
    ?.replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
  const body = escaped ? `<Message>${escaped}</Message>` : "";

  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    headers: { "Content-Type": "text/xml; charset=utf-8" }
  });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const parameters = formDataToTwilioParameters(formData);
  const signature = request.headers.get("x-twilio-signature") ?? "";

  if (!validateTwilioSignature({
    authToken: getTwilioAuthToken(),
    parameters,
    signature,
    url: request.url
  })) {
    return new Response("Invalid Twilio signature", { status: 403 });
  }

  const result = await processInboundTimeCardSms({
    body: getTwilioParameter(parameters, "Body"),
    from: getTwilioParameter(parameters, "From"),
    messageSid: getTwilioParameter(parameters, "MessageSid"),
    optOutType: getTwilioParameter(parameters, "OptOutType"),
    to: getTwilioParameter(parameters, "To")
  });

  if (result.kind === "stop" || result.kind === "start" || result.kind === "help") {
    return twiml();
  }

  if (result.kind === "duplicate") {
    return twiml();
  }

  // Wording follows SMS_CAMPAIGN (legacy until the new Twilio campaign is approved).
  return twiml(getInboundReplyText(result.kind));
}
