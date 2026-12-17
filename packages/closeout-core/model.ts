// Handoff data model. Plain data only: no database, no vendor, no UI.

// How finishing the checklist relates to clocking out (owner picks one in admin, Dec 9 decision).
//   auto   – Handoff clocks the person out once the checklist is done.
//   unlock – clocking out in Handoff stays locked until the checklist is done.
//   nudge  – reminders only.
//   off    – checklist only, no link to clocking out.
export const clockOutLevels = ["auto", "unlock", "nudge", "off"] as const;
export type ClockOutLevel = (typeof clockOutLevels)[number];
export const defaultClockOutLevel: ClockOutLevel = "off";

// A business defines up to three shifts (Dec 17 decision), shared by all its locations.
export const maxShiftsPerBusiness = 3;

// Weekdays use 0 = Sunday … 6 = Saturday, like JavaScript's Date#getDay().
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// Local wall-clock time as "HH:MM" (24-hour), in the business's time zone.
export type LocalTime = string;

export type Shift = {
  id: string;
  // 1, 2 or 3: the order shown in admin.
  position: number;
  name: string;
  // When the shift usually starts and ends. An end earlier than the start means the shift runs past
  // midnight (for example 22:00–06:00).
  startsAt: LocalTime;
  endsAt: LocalTime;
};

export type Section = {
  id: string;
  shiftId: string;
  position: number;
  // For example "3:00 PM Pre-close".
  name: string;
  // When this part of the shift opens; null means "from the start of the shift".
  opensAt: LocalTime | null;
};

// "task" items get a check; "guidance" items are reminders with no checkbox.
export const itemKinds = ["task", "guidance"] as const;
export type ItemKind = (typeof itemKinds)[number];

export type ChecklistItem = {
  id: string;
  sectionId: string;
  position: number;
  title: string;
  kind: ItemKind;
  // Days this item applies; null means every day.
  weekdays: readonly Weekday[] | null;
  // Optional linked object (for example the register count form). The object system arrives in a
  // later step; until then this is only stored.
  objectType: string | null;
  objectSettings: Record<string, unknown>;
};

// One person's checklist for one shift on one day.
export const runStatuses = ["open", "complete", "clocked_out"] as const;
export type RunStatus = (typeof runStatuses)[number];

// "not_done" = the person couldn't get to it and left a note for the next person (Dec 17 decision).
export const runItemStatuses = ["open", "done", "not_done"] as const;
export type RunItemStatus = (typeof runItemStatuses)[number];
