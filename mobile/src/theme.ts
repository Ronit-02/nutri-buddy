// The app's look. Two themes share the same colours and differ in type and layout:
// Classic (the default) and Studio (Outfit, big display numbers, uppercase labels, meals on a time line).
// The choice is saved on the device (Settings → Theme) and read once at startup, because styles
// are built when modules load; switching theme reloads the app.
import { readThemePreference } from "./themePreference";

export type ThemeName = "classic" | "studio";
export const themes: readonly { name: ThemeName; title: string; description: string }[] = [
  { name: "classic", title: "Classic", description: "Soft and simple: an arc for your main goal and meals grouped by type." },
  { name: "studio", title: "Studio", description: "Bold numbers, uppercase labels and your meals on a time line." },
];
const saved = readThemePreference();
export const themeName: ThemeName = themes.some(theme => theme.name === saved) ? saved as ThemeName : "classic";
/** Studio theme: Studio's type, day block, grid and time line in Classic's light colours. */
export const studioTheme = themeName === "studio";

// Peach is the brand: buttons, the Add button, toggles, selected tabs and chips. Never data.
// Data uses one colour per nutrient, everywhere; each passes 3:1 on white and on `subtle`.
export const colors = {
  background: "#FFFFFF", paper: "#FFFFFF", ink: "#242424", muted: "#6B6B6B",
  line: "#E3E3DF", accent: "#FFB58A", accentDark: "#242424", accentSoft: "#FFF0E6",
  accentTint: "#FFD3B9", accentPale: "#FFE8DA", subtle: "#F4F4F1", secondary: "#686868",
  track: "#E6E6E2", deep: "#FFFFFF", sage: "#FFB58A", onDeep: "#242424", onDeepMuted: "#686868",
  // Grey (subtle) cards use cardEdge so they stay distinct on the white background.
  cardEdge: "#DADAD4",
  progress: "#D9693A",
  energy: "#7A5A48", protein: "#D9693A", carbs: "#B07B1E", fat: "#96649F", fiber: "#6F8A3A", water: "#3E8FB0",
  waterBackground: "#FFFFFF", waterLine: "#E8E8E5", positive: "#2F7D57", danger: "#A2453C",
};

// Keyed by goals.ts Metric ("calories" is shown as Energy).
export const metricColors = {
  calories: colors.energy, protein: colors.protein, carbs: colors.carbs, fat: colors.fat, fiber: colors.fiber,
} as const;

// `display` sets big numbers and screen titles.
export const fonts = studioTheme
  ? { regular: "Outfit_400Regular", medium: "Outfit_500Medium", semibold: "Outfit_600SemiBold", bold: "Outfit_700Bold", display: "Outfit_500Medium" }
  : { regular: "DMSans_400Regular", medium: "DMSans_500Medium", semibold: "DMSans_600SemiBold", bold: "DMSans_700Bold", display: "DMSans_600SemiBold" };

// Cards have no border; one soft shadow lifts them. Inputs and secondary buttons keep their 1 px line.
export const card = { boxShadow: "0 1px 3px rgba(36,36,36,0.06), 0 10px 24px rgba(36,36,36,0.08)" };

/** A pale version of a colour: `amount` of it mixed into white. */
export function tint(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16), mix = (v: number) => Math.round(255 - (255 - v) * amount).toString(16).padStart(2, "0");
  return "#" + mix(n >> 16) + mix((n >> 8) & 255) + mix(n & 255);
}
type MetricKey = keyof typeof metricColors;
const surface = colors.paper;
export const look = {
  joined: false,
  week: colors.paper,
  hero: (_key: MetricKey) => surface,
  onBlock: { ink: colors.ink, muted: colors.secondary, future: "#B0B0AB", dot: "#A9A9A4", track: colors.track, today: colors.accentSoft, tag: colors.paper, tagInk: colors.secondary },
  tagEdge: colors.cardEdge,
  tile: (_key: MetricKey | "water") => surface,
  tracked: surface,
  /** Progress-bar track inside a tile. */
  tileTrack: colors.track,
  /** Summary cards on Meal log and Progress. */
  summary: (_key: MetricKey) => surface,
};
// Kept for cards not yet styled by `look`.
export const cardFill = surface;
