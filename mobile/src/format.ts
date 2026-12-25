// One rule for every nutrition number the app displays (not for editable inputs):
// whole numbers with thousands separators, and one decimal only below 10 so small
// amounts keep meaning (4.6 g fiber, 0.3 g fat). Examples: 2,400 kcal · 149 g · 4.6 g.
export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return "\u2014";
  return value.toLocaleString("en-US", { maximumFractionDigits: Math.abs(value) < 10 ? 1 : 0 });
}

// One clock format everywhere, following the device's own 12- or 24-hour setting.
// Takes the stored 24-hour "HH:mm"; returns it unchanged if it cannot be read.
export function formatClock(time24: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(time24);
  if (!match) return time24;
  return new Date(2000, 0, 1, Number(match[1]), Number(match[2])).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
