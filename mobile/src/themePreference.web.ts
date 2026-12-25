// The chosen theme in the browser, kept in localStorage (per browser profile and origin).
// It is read synchronously because theme.ts builds every style when the app starts.
const key = "nutribuddy.theme";

export function readThemePreference(): string | null {
  try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
}

export function saveThemePreference(name: string) {
  globalThis.localStorage.setItem(key, name);
}
