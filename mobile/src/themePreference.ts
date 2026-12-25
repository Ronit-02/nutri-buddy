// The chosen theme, kept in expo-sqlite's key-value store on Android and iPhone.
// It is read synchronously because theme.ts builds every style when the app starts.
import Storage from "expo-sqlite/kv-store";

const key = "nutribuddy.theme";

export function readThemePreference(): string | null {
  try { return Storage.getItemSync(key); } catch { return null; }
}

export function saveThemePreference(name: string) {
  Storage.setItemSync(key, name);
}
