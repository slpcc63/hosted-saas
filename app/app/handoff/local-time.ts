// Today's date and the time right now in the business's time zone. The time zone setting arrives
// with the Square connection (step 3c); until then Handoff uses US Pacific time.
export const defaultHandoffTimeZone = "America/Los_Angeles";

export function localNow(timeZone: string | null | undefined, now: Date = new Date()) {
  const zone = timeZone || defaultHandoffTimeZone;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, timeZone: zone };
}

export function describeDate(businessDate: string) {
  const [year, month, day] = businessDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}
