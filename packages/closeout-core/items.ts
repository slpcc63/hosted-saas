import type { ChecklistItem, Weekday } from "./model.ts";

export function itemAppliesOn(item: Pick<ChecklistItem, "weekdays">, weekday: Weekday): boolean {
  return item.weekdays === null || item.weekdays.includes(weekday);
}

// Items that need a check before the checklist counts as done. Guidance items never block.
export function itemsToCheck<T extends Pick<ChecklistItem, "kind" | "weekdays">>(items: readonly T[], weekday: Weekday): T[] {
  return items.filter((item) => item.kind === "task" && itemAppliesOn(item, weekday));
}

// The checklist counts as finished when every item that needs a check is either done or marked
// "couldn't get to it" with a note (Dec 17 decision: a note never blocks clocking out).
export function isChecklistFinished(
  statuses: ReadonlyMap<string, { status: "open" | "done" | "not_done"; note?: string | null }>,
  requiredItemIds: readonly string[]
): boolean {
  return requiredItemIds.every((id) => {
    const entry = statuses.get(id);
    if (!entry) return false;
    if (entry.status === "done") return true;
    return entry.status === "not_done" && Boolean(entry.note?.trim());
  });
}
