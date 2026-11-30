// Days that can be named instead of written as a date, and how far they are from today
const NAMED_DAYS = { today: 0, tomorrow: 1, yesterday: -1 };

// A day where you are, not UTC midnight. Returns null if it isn't a date.
export function parseDate(value, now = new Date()) {
  const name = (value || "").trim().toLowerCase();
  if (Object.hasOwn(NAMED_DAYS, name)) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + NAMED_DAYS[name]);
  }

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  const day = m && new Date(+m[1], +m[2] - 1, +m[3]);
  if (!day || day.getFullYear() !== +m[1] || day.getMonth() !== +m[2] - 1) return null;
  return day;
}
