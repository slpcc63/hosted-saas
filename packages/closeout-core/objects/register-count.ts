// Register count form: the first linked object (Shannon, Dec 17). Built from one day of the
// Register Closing Worksheet: change box, cash in register, counted sales, expected sales, compare.
// Money is kept in whole cents so the maths is exact.
import type { ItemObjectType, Validation } from "./types.ts";

export type CountMode = "quantity" | "amount";

export type RegisterCountSettings = {
  // "quantity": staff enter how many of each bill/coin and Handoff does the maths (5 × $20 = $100).
  // "amount": staff enter the dollar total of each line.
  countMode: CountMode;
  // A manager heads-up when counted and expected sales differ by more than this (cents). Default $10 (Shannon, Dec 29).
  alertCents: number;
  // Fill in today's starting bank from the last count's "next day's starting bank".
  carryStartingBank: boolean;
};

// The paper form has one "$1 coins / $2 bills" line; it is split here so counting by quantity works.
export const cashLines = [
  { key: "bill_100", label: "$100 bills", cents: 10000 },
  { key: "bill_50", label: "$50 bills", cents: 5000 },
  { key: "bill_20", label: "$20 bills", cents: 2000 },
  { key: "bill_10", label: "$10 bills", cents: 1000 },
  { key: "bill_5", label: "$5 bills", cents: 500 },
  { key: "bill_2", label: "$2 bills", cents: 200 },
  { key: "bill_1", label: "$1 bills", cents: 100 },
  { key: "coin_100", label: "$1 coins", cents: 100 },
  { key: "coin_50", label: "Half dollars", cents: 50 },
  { key: "coin_25", label: "Quarters", cents: 25 },
  { key: "coin_10", label: "Dimes", cents: 10 },
  { key: "coin_5", label: "Nickels", cents: 5 },
  { key: "coin_1", label: "Pennies", cents: 1 }
] as const;

export const moneyFields = [
  { key: "am_change_box", label: "AM change box total", step: "1. Change box" },
  { key: "pm_change_box", label: "PM change box total", step: "1. Change box" },
  { key: "credit", label: "Credit", step: "3. Counted sales" },
  { key: "house_account", label: "House account", step: "3. Counted sales" },
  { key: "gift_card", label: "Gift card", step: "3. Counted sales" },
  { key: "cash_app", label: "Cash App", step: "3. Counted sales" },
  { key: "starting_bank", label: "Starting bank", step: "3. Counted sales" },
  { key: "register_sales", label: "Register sales total", step: "4. Expected sales" },
  { key: "pay_outs", label: "Pay outs", step: "4. Expected sales" },
  { key: "deposit", label: "Deposit", step: "5. Compare & prepare" }
] as const;

export type CashLineKey = (typeof cashLines)[number]["key"];
export type MoneyFieldKey = (typeof moneyFields)[number]["key"];

export type RegisterTotals = {
  totalCashCents: number;
  countedSalesCents: number;
  expectedSalesCents: number;
  differenceCents: number; // counted − expected; positive = over, negative = short
  nextStartingBankCents: number;
};

export type RegisterCountData = {
  countMode: CountMode;
  // Per cash line: a count (quantity mode) or cents (amount mode); null = not filled in.
  cash: Partial<Record<CashLineKey, number | null>>;
  money: Partial<Record<MoneyFieldKey, number | null>>;
  totals: RegisterTotals;
};

export type RegisterContext = Record<string, never>;

// 124055 → "$1,240.55"; -45 → "-$0.45"
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
}

// For a form field: 124055 → "1240.55"; null → "".
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "";
  const abs = Math.abs(cents);
  return `${cents < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

// "12.5", "$1,240.55", "1240" → cents. Blank → null. Anything else → NaN (reported as a problem).
export function parseMoney(raw: string | undefined | null): number | null {
  const text = (raw ?? "").trim().replace(/[$,\s]/g, "");
  if (!text) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return Number.NaN;
  const negative = text.startsWith("-");
  const [whole, fraction = ""] = text.replace("-", "").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}

function parseCount(raw: string | undefined | null): number | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  return /^\d{1,6}$/.test(text) ? Number(text) : Number.NaN;
}

export function computeTotals(countMode: CountMode, cash: RegisterCountData["cash"], money: RegisterCountData["money"]): RegisterTotals {
  const value = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
  const totalCashCents = cashLines.reduce(
    (sum, line) => sum + (countMode === "quantity" ? value(cash[line.key]) * line.cents : value(cash[line.key])),
    0
  );
  const countedSalesCents = totalCashCents + value(money.credit) + value(money.house_account) + value(money.gift_card)
    + value(money.cash_app) - value(money.starting_bank);
  const expectedSalesCents = value(money.register_sales) - value(money.pay_outs);
  return {
    totalCashCents,
    countedSalesCents,
    expectedSalesCents,
    differenceCents: countedSalesCents - expectedSalesCents,
    nextStartingBankCents: totalCashCents - value(money.deposit)
  };
}

const plainLabel = (label: string) => label.replace(/ \(.*\)$/, "");

export const registerCount: ItemObjectType<RegisterCountSettings, RegisterCountData, RegisterContext> = {
  type: "register_count",
  label: "Register count form",
  description: "Count the register. Handoff adds it up, compares it with expected sales and works out tomorrow's starting bank.",

  settingFields: [
    {
      name: "countMode",
      label: "How staff count",
      input: "choice",
      options: [
        { value: "quantity", label: "By count: how many of each bill and coin (Handoff does the maths)" },
        { value: "amount", label: "By amount: the dollar total of each bill and coin" }
      ]
    },
    { name: "alertDollars", label: "Flag it when the register is off by more than", input: "money", help: "Default $10.00. The owner gets an email when a count is off by more than this." },
    { name: "carryStartingBank", label: "Fill in the starting bank from the last count", input: "yes_no" }
  ],
  defaultSettings: { countMode: "quantity", alertCents: 1000, carryStartingBank: true },

  parseSettings(raw): Validation<RegisterCountSettings> {
    const problems: string[] = [];
    let countMode: CountMode = "quantity";
    if (raw.countMode === "amount") countMode = "amount";
    else if (raw.countMode !== undefined && raw.countMode !== "quantity" && raw.countMode !== "") problems.push("Pick how staff count.");

    let alertCents = 1000;
    if (typeof raw.alertCents === "number" && Number.isInteger(raw.alertCents) && raw.alertCents >= 0) alertCents = raw.alertCents;
    else if (raw.alertDollars !== undefined && String(raw.alertDollars).trim() !== "") {
      const parsed = parseMoney(String(raw.alertDollars));
      if (parsed === null || Number.isNaN(parsed) || parsed < 0) problems.push("Enter the alert amount like 5.00.");
      else alertCents = parsed;
    }

    const carry = raw.carryStartingBank;
    const carryStartingBank = carry === undefined || carry === true || carry === "on" || carry === "yes" || carry === "true";
    return problems.length ? { ok: false, problems } : { ok: true, value: { countMode, alertCents, carryStartingBank } };
  },

  settingsFormValues(settings) {
    return { countMode: settings.countMode, alertDollars: centsToInput(settings.alertCents), carryStartingBank: settings.carryStartingBank };
  },

  describeSettings(settings) {
    return `${settings.countMode === "quantity" ? "Count bills and coins" : "Enter amounts"} · flag over ${formatCents(settings.alertCents)}${settings.carryStartingBank ? " · starting bank carries over" : ""}`;
  },

  display(_settings, data) {
    return { kind: "button", label: data ? "Review the register count" : "Count the register" };
  },

  parseInput(raw, settings) {
    const cash: RegisterCountData["cash"] = {};
    for (const line of cashLines) {
      cash[line.key] = settings.countMode === "quantity" ? parseCount(raw[line.key]) : parseMoney(raw[line.key]);
    }
    const money: RegisterCountData["money"] = {};
    for (const field of moneyFields) money[field.key] = parseMoney(raw[field.key]);
    return { countMode: settings.countMode, cash, money, totals: computeTotals(settings.countMode, cash, money) };
  },

  // Minimum: every line filled in (0 is fine), nothing negative or unreadable.
  missingForCompletion(data) {
    const problems: string[] = [];
    const unit = data.countMode === "quantity" ? "how many" : "the amount";
    for (const line of cashLines) {
      const value = data.cash[line.key];
      if (value === null || value === undefined) problems.push(`Enter ${unit} for ${line.label} (0 if none).`);
      else if (Number.isNaN(value) || value < 0) problems.push(`Check ${line.label}: it doesn't look like a number.`);
    }
    for (const field of moneyFields) {
      const value = data.money[field.key];
      if (value === null || value === undefined) problems.push(`Enter ${plainLabel(field.label)} (0 if none).`);
      else if (Number.isNaN(value) || value < 0) problems.push(`Check ${plainLabel(field.label)}: it doesn't look like an amount.`);
    }
    return problems;
  },

  summarize(data) {
    const diff = data.totals.differenceCents;
    const compare = diff === 0 ? "even" : `${formatCents(Math.abs(diff))} ${diff > 0 ? "over" : "short"}`;
    return `Cash ${formatCents(data.totals.totalCashCents)} · ${compare} · next bank ${formatCents(data.totals.nextStartingBankCents)}`;
  },

  attention(data, settings) {
    const diff = data.totals.differenceCents;
    if (Math.abs(diff) <= settings.alertCents) return null;
    return `Register ${formatCents(Math.abs(diff))} ${diff > 0 ? "over" : "short"} (flag set at ${formatCents(settings.alertCents)}).`;
  }
};
