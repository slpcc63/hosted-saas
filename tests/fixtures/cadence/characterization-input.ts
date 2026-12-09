// Fictional Square data for Cadence's calendar characterization test (PLAN 4.1).
// Covers: coworker overlap rules, escaping, long-line folding with multibyte names,
// a non-hour time-zone offset, missing names/jobs/locations, deleted and detail-less shifts.
const shift = (
  id: string,
  details: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {}
) => ({ id, ...(details ? { published_shift_details: details } : {}), ...extra });

const base = {
  location_id: "LOC_MAIN",
  timezone: "America/Los_Angeles",
  is_deleted: false
};

export const alexMorning = shift(
  "SHIFT_ALEX_1",
  { ...base, team_member_id: "TM_ALEX", job_id: "JOB_BARISTA", start_at: "2026-08-21T09:00:00-07:00", end_at: "2026-08-21T17:00:00-07:00" },
  { updated_at: "2026-08-20T12:00:00Z", version: 3 }
);
// Second Alex shift: unknown job, no location name, no version, no updated_at, half-hour offset.
export const alexEvening = shift(
  "SHIFT_ALEX_2",
  { ...base, location_id: "LOC_NO_NAME", team_member_id: "TM_ALEX", job_id: "JOB_UNKNOWN", start_at: "2026-08-22T18:30:00+05:30", end_at: "2026-08-22T22:00:00+05:30" }
);
const alexDeleted = shift(
  "SHIFT_ALEX_DELETED",
  { ...base, team_member_id: "TM_ALEX", job_id: "JOB_BARISTA", start_at: "2026-08-23T09:00:00-07:00", end_at: "2026-08-23T17:00:00-07:00", is_deleted: true },
  { version: 1 }
);
const alexDraftOnly = shift("SHIFT_ALEX_DRAFT", undefined, { version: 1 });

export const characterizationInput = {
  calendarName: "Alex's Work; Main, Street \\ Café",
  shifts: [alexMorning, alexEvening, alexDeleted, alexDraftOnly],
  coworkerShifts: [
    alexMorning,
    // Overlaps: listed, with an accented, very long name that forces line folding.
    shift("SHIFT_CASEY", { ...base, team_member_id: "TM_CASEY", job_id: "JOB_LEAD", start_at: "2026-08-21T10:00:00-07:00", end_at: "2026-08-21T18:00:00-07:00" }, { version: 1 }),
    // Same coworker twice in the window: listed once.
    shift("SHIFT_CASEY_2", { ...base, team_member_id: "TM_CASEY", job_id: "JOB_LEAD", start_at: "2026-08-21T16:00:00-07:00", end_at: "2026-08-21T20:00:00-07:00" }, { version: 1 }),
    // Ends exactly when Alex starts: not listed.
    shift("SHIFT_EARLY", { ...base, team_member_id: "TM_EARLY", job_id: "JOB_CASHIER", start_at: "2026-08-21T05:00:00-07:00", end_at: "2026-08-21T09:00:00-07:00" }, { version: 1 }),
    // Overlaps but at another location: not listed.
    shift("SHIFT_OTHER_LOC", { ...base, location_id: "LOC_OTHER", team_member_id: "TM_OTHER", job_id: "JOB_CASHIER", start_at: "2026-08-21T11:00:00-07:00", end_at: "2026-08-21T15:00:00-07:00" }, { version: 1 }),
    // Overlaps but deleted: not listed.
    shift("SHIFT_GONE", { ...base, team_member_id: "TM_GONE", job_id: "JOB_CASHIER", start_at: "2026-08-21T11:00:00-07:00", end_at: "2026-08-21T15:00:00-07:00", is_deleted: true }, { version: 1 }),
    // Overlaps, team member not in the member list, job title blank: falls back to ids.
    shift("SHIFT_NAMELESS", { ...base, team_member_id: "TM_NAMELESS", job_id: "JOB_BLANK", start_at: "2026-08-21T12:00:00-07:00", end_at: "2026-08-21T13:00:00-07:00" }, { version: 1 })
  ],
  jobs: [
    { id: "JOB_BARISTA", title: "Barista" },
    { id: "JOB_LEAD", title: "Shift Lead, Mornings" },
    { id: "JOB_CASHIER", title: "Cashier" },
    { id: "JOB_BLANK", title: "   " }
  ],
  locations: [{ id: "LOC_MAIN", name: "Main Street; Downtown" }, { id: "LOC_NO_NAME" }],
  teamMembers: [
    { id: "TM_ALEX", given_name: "Alex", family_name: "Rivera" },
    { id: "TM_CASEY", given_name: "Zoë-Amélie", family_name: "Ñúñez-Fernández de la Cruz Montenegro" },
    { id: "TM_EARLY", given_name: "Early" },
    { id: "TM_OTHER", given_name: "Other" },
    { id: "TM_GONE", given_name: "Gone" }
  ]
} as const;
