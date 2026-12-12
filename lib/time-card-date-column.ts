// Postgres `date` columns arrive from node-postgres as JavaScript Date objects
// set to local midnight. String(date) gives "Wed Dec 02 2026 …", so the old
// `String(value).slice(0, 10)` produced "Wed Dec 02" instead of "2026-12-02".
// This returns the calendar date as YYYY-MM-DD for either form.
export function dateColumnToText(value: unknown): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error("Invalid date value");
    }
    const year = String(value.getFullYear()).padStart(4, "0");
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  return String(value).slice(0, 10);
}
