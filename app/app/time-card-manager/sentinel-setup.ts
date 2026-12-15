// The "Get Sentinel running" checklist. Pure, so it can be tested without a database.

export type SentinelSetupInput = {
  hasPlan: boolean;
  planName?: string | null;
  squareConnected: boolean;
  squareMissingScopes: number;
  activeEmployees: number;
  employeesWithEmail: number;
  checkTimes: number;
  missingPunchRulesOn: boolean;
};

export type SentinelSetupStep = {
  id: "plan" | "square" | "team" | "schedule" | "test";
  title: string;
  detail: string;
  done: boolean;
  /** Steps you can't tick off (we don't record them) are optional. */
  optional?: boolean;
  action: { label: string; target: "subscriptions" | "square" | "team" | "rules" | "settings" };
};

export function buildSentinelSetup(input: SentinelSetupInput) {
  const squareReady = input.squareConnected && input.squareMissingScopes === 0;
  const missingEmail = Math.max(input.activeEmployees - input.employeesWithEmail, 0);
  const steps: SentinelSetupStep[] = [
    {
      id: "plan",
      title: "Choose a plan",
      detail: input.hasPlan ? `${input.planName ?? "Plan"} is active.` : "Sentinel only emails people once a plan is active.",
      done: input.hasPlan,
      action: { label: input.hasPlan ? "Change" : "See plans", target: "subscriptions" }
    },
    {
      id: "square",
      title: "Connect Square",
      detail: squareReady
        ? "Connected."
        : input.squareConnected
          ? "Connected, but Sentinel needs more access to read timecards."
          : "So Sentinel can read timecards and your team list.",
      done: squareReady,
      action: { label: input.squareConnected ? "Reconnect Square" : "Connect Square", target: "square" }
    },
    {
      id: "team",
      title: "Add your team's emails",
      detail:
        input.activeEmployees === 0
          ? "Bring your team in from Square, then add an email for each person."
          : missingEmail === 0
            ? `All ${input.activeEmployees} people have an email.`
            : `${input.employeesWithEmail} of ${input.activeEmployees} people have an email. ${missingEmail} still ${missingEmail === 1 ? "needs" : "need"} one.`,
      done: input.activeEmployees > 0 && input.employeesWithEmail > 0,
      action: { label: input.activeEmployees === 0 ? "Bring in team" : "Add emails", target: "team" }
    },
    {
      id: "schedule",
      title: "Choose when Sentinel checks",
      detail:
        input.checkTimes > 0 || input.missingPunchRulesOn
          ? "Checks are set."
          : "For example, every weekday at 9:00 AM.",
      done: input.checkTimes > 0 || input.missingPunchRulesOn,
      action: { label: "Set times", target: "rules" }
    },
    {
      id: "test",
      title: "Send yourself a test",
      detail: "See exactly what your team and managers receive. Optional.",
      done: false,
      optional: true,
      action: { label: "Send a test", target: "settings" }
    }
  ];
  const required = steps.filter((step) => !step.optional);
  const doneCount = required.filter((step) => step.done).length;
  const next = required.find((step) => !step.done)?.id ?? null;
  return { steps, doneCount, total: required.length, complete: doneCount === required.length, next };
}
