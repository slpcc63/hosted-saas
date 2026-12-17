import { maxShiftsPerBusiness, type LocalTime, type Shift } from "./model.ts";
import { isLocalTime, minutesForward, minutesPerDay, toMinutes } from "./time.ts";

export type ShiftSetupProblem =
  | { code: "too_many_shifts"; max: number }
  | { code: "missing_name"; shiftId: string }
  | { code: "bad_time"; shiftId: string; field: "startsAt" | "endsAt" }
  | { code: "zero_length"; shiftId: string }
  | { code: "duplicate_position"; position: number }
  | { code: "bad_position"; shiftId: string }
  | { code: "overlap"; shiftIds: [string, string] };

// Length of a shift in minutes; handles shifts that run past midnight.
export function shiftLengthMinutes(shift: Pick<Shift, "startsAt" | "endsAt">): number {
  return minutesForward(toMinutes(shift.startsAt), toMinutes(shift.endsAt));
}

// Is `time` inside the shift? Start is included, end is not.
export function isWithinShift(shift: Pick<Shift, "startsAt" | "endsAt">, time: LocalTime): boolean {
  const offset = minutesForward(toMinutes(shift.startsAt), toMinutes(time));
  return offset < shiftLengthMinutes(shift);
}

// Checks a business's shift setup before it is saved. Overlapping shifts are refused because the
// clock-in time could then match two checklists.
export function checkShiftSetup(shifts: readonly Shift[]): ShiftSetupProblem[] {
  const problems: ShiftSetupProblem[] = [];
  if (shifts.length > maxShiftsPerBusiness) problems.push({ code: "too_many_shifts", max: maxShiftsPerBusiness });

  const seenPositions = new Set<number>();
  const usable: Shift[] = [];
  for (const shift of shifts) {
    if (!shift.name.trim()) problems.push({ code: "missing_name", shiftId: shift.id });
    if (!Number.isInteger(shift.position) || shift.position < 1 || shift.position > maxShiftsPerBusiness) {
      problems.push({ code: "bad_position", shiftId: shift.id });
    } else if (seenPositions.has(shift.position)) {
      problems.push({ code: "duplicate_position", position: shift.position });
    } else {
      seenPositions.add(shift.position);
    }
    let timesOk = true;
    for (const field of ["startsAt", "endsAt"] as const) {
      if (!isLocalTime(shift[field])) {
        problems.push({ code: "bad_time", shiftId: shift.id, field });
        timesOk = false;
      }
    }
    if (!timesOk) continue;
    if (shiftLengthMinutes(shift) === 0) {
      problems.push({ code: "zero_length", shiftId: shift.id });
      continue;
    }
    usable.push(shift);
  }

  for (let i = 0; i < usable.length; i += 1) {
    for (let j = i + 1; j < usable.length; j += 1) {
      const a = usable[i];
      const b = usable[j];
      if (isWithinShift(a, b.startsAt) || isWithinShift(b, a.startsAt)) {
        problems.push({ code: "overlap", shiftIds: [a.id, b.id] });
      }
    }
  }
  return problems;
}

export type ShiftMatch = {
  shift: Shift;
  // "within": the clock-in falls inside the shift's hours.
  // "nearest": it falls between shifts, so the shift starting soonest (or that just ended) is used.
  // The person can switch shifts either way (plan section 8, Claude's suggestion).
  reason: "within" | "nearest";
};

// Picks the checklist from the person's clock-in time (Dec 17 decision). Returns null only when the
// business has no shifts set up.
export function matchShiftForClockIn(shifts: readonly Shift[], clockIn: LocalTime): ShiftMatch | null {
  if (shifts.length === 0) return null;
  const ordered = [...shifts].sort((a, b) => a.position - b.position);

  const within = ordered.find((shift) => isWithinShift(shift, clockIn));
  if (within) return { shift: within, reason: "within" };

  // Between shifts: distance to the next start, or since the last end, whichever is closer.
  const at = toMinutes(clockIn);
  let best = ordered[0];
  let bestDistance = minutesPerDay;
  for (const shift of ordered) {
    const untilStart = minutesForward(at, toMinutes(shift.startsAt));
    const sinceEnd = minutesForward(toMinutes(shift.endsAt), at);
    const distance = Math.min(untilStart, sinceEnd);
    if (distance < bestDistance) {
      best = shift;
      bestDistance = distance;
    }
  }
  return { shift: best, reason: "nearest" };
}
