// The "object" interface (Shannon, Dec 17): a checklist item can have one linked object. The object
// decides how the item shows on the checklist, what the manager can set, what the person fills in,
// and what "done" means at minimum. Once the minimum is met, the item checks itself.
//
// This file is the contract. The logic of each object type lives next to it (register-count.ts);
// the screens for each type live in the app and are looked up by `type`.

export type ObjectDisplay = {
  // How the item shows on the checklist. "button" = a button that opens the object's form.
  kind: "button";
  label: string;
};

export type ObjectSettingField =
  | { name: string; label: string; help?: string; input: "choice"; options: { value: string; label: string }[] }
  | { name: string; label: string; help?: string; input: "money" }
  | { name: string; label: string; help?: string; input: "yes_no" };

export type Validation<T> = { ok: true; value: T } | { ok: false; problems: string[] };

export interface ItemObjectType<Settings, Data, Context = unknown> {
  // Stored in handoff_items.object_type. Never change once used.
  readonly type: string;
  // Shown to managers when picking an object, e.g. "Register count form".
  readonly label: string;
  readonly description: string;

  // Manager preferences: their fields, defaults and how to read them from a form.
  readonly settingFields: readonly ObjectSettingField[];
  readonly defaultSettings: Settings;
  parseSettings(raw: Readonly<Record<string, unknown>>): Validation<Settings>;
  // How the manager's settings are shown back to them, e.g. in a form field.
  settingsFormValues(settings: Settings): Record<string, string | boolean>;
  describeSettings(settings: Settings): string;

  // Checklist display.
  display(settings: Settings, data: Data | null): ObjectDisplay;

  // The person's input: read it from submitted fields, then check the minimum requirements.
  parseInput(raw: Readonly<Record<string, string>>, settings: Settings, context: Context): Data;
  missingForCompletion(data: Data, settings: Settings): string[];
  // One line for the checklist and the manager, e.g. "Cash $1,240.55 · $0.45 over".
  summarize(data: Data, settings: Settings): string;
  // Something a manager should look at (e.g. register off by more than the alert amount), or null.
  attention(data: Data, settings: Settings): string | null;
}
