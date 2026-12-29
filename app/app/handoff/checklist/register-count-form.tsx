"use client";

import { useState } from "react";

import {
  cashLines,
  formatCents,
  moneyFields,
  registerCount,
  type RegisterCountSettings
} from "@/packages/closeout-core";

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
  initial: Record<string, string>;
  settings: RegisterCountSettings;
  startingBankFilled: boolean;
};

const steps = ["1. Change box", "3. Counted sales", "4. Expected sales", "5. Compare & prepare"] as const;

// One day's half of the register closing worksheet. Totals update as the person types.
export function RegisterCountForm({ action, hidden, initial, settings, startingBankFilled }: Props) {
  const [values, setValues] = useState<Record<string, string>>(initial);
  const data = registerCount.parseInput(values, settings, {});
  const t = data.totals;
  const byCount = settings.countMode === "quantity";
  const set = (key: string) => (event: React.ChangeEvent<HTMLInputElement>) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const lineTotal = (key: (typeof cashLines)[number]["key"], cents: number) => {
    const value = data.cash[key];
    if (typeof value !== "number" || Number.isNaN(value)) return "";
    return formatCents(byCount ? value * cents : value);
  };
  const diff = t.differenceCents;

  const moneyInput = (field: (typeof moneyFields)[number]) => (
    <div className="handoff-count-row" key={field.key}>
      <label htmlFor={`f-${field.key}`}>{field.label}</label>
      <input
        autoComplete="off"
        id={`f-${field.key}`}
        inputMode="decimal"
        name={field.key}
        onChange={set(field.key)}
        placeholder="0.00"
        value={values[field.key] ?? ""}
      />
      {field.key === "starting_bank" && startingBankFilled ? <small>Filled in from the last count. Change it if it&apos;s different.</small> : null}
    </div>
  );

  return (
    <form action={action} className="handoff-count">
      {Object.entries(hidden).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}

      <fieldset>
        <legend>{steps[0]}</legend>
        {moneyFields.filter((field) => field.step === steps[0]).map(moneyInput)}
      </fieldset>

      <fieldset>
        <legend>2. Count the cash</legend>
        <p className="doxle-field-help">{byCount ? "Enter how many of each. Handoff works out the dollars." : "Enter the dollar total of each."} Put 0 if there are none.</p>
        {cashLines.map((line) => (
          <div className="handoff-count-row" key={line.key}>
            <label htmlFor={`f-${line.key}`}>{line.label}</label>
            <input
              autoComplete="off"
              id={`f-${line.key}`}
              inputMode={byCount ? "numeric" : "decimal"}
              name={line.key}
              onChange={set(line.key)}
              placeholder={byCount ? "0" : "0.00"}
              value={values[line.key] ?? ""}
            />
            {byCount ? <output>{lineTotal(line.key, line.cents)}</output> : null}
          </div>
        ))}
        <p className="handoff-count-total">Total cash <strong>{formatCents(t.totalCashCents)}</strong></p>
      </fieldset>

      <fieldset>
        <legend>{steps[1]}</legend>
        {moneyFields.filter((field) => field.step === steps[1]).map(moneyInput)}
        <p className="handoff-count-total">Cash + credit + house + gift card + Cash App − starting bank = <strong>{formatCents(t.countedSalesCents)}</strong></p>
      </fieldset>

      <fieldset>
        <legend>{steps[2]}</legend>
        {moneyFields.filter((field) => field.step === steps[2]).map(moneyInput)}
        <p className="handoff-count-total">Register sales − pay outs = <strong>{formatCents(t.expectedSalesCents)}</strong></p>
      </fieldset>

      <fieldset>
        <legend>{steps[3]}</legend>
        <p className={`handoff-count-compare${Math.abs(diff) > settings.alertCents ? " is-off" : ""}`}>
          {diff === 0 ? "Counted matches expected." : `Counted is ${formatCents(Math.abs(diff))} ${diff > 0 ? "over" : "short"}.`}
          {Math.abs(diff) > settings.alertCents ? " That's more than usual, so a manager will see it. That's OK, just count once more to be sure." : ""}
        </p>
        {moneyFields.filter((field) => field.step === steps[3]).map(moneyInput)}
        <p className="handoff-count-total">Next starting bank (cash − deposit) <strong>{formatCents(t.nextStartingBankCents)}</strong></p>
      </fieldset>

      <div className="doxle-form-actions">
        <button className="pill primary pill-button" type="submit">Save the count</button>
      </div>
      <p className="doxle-field-help">You can save part-way and finish later. The item checks itself once everything is filled in.</p>
    </form>
  );
}
