// Studio theme text styles, shared by every screen that changes in the Studio theme:
// uppercase labels and big display numbers, in the app's light colours.
import type { TextStyle } from "react-native";
import { colors as c, fonts as f } from "../../theme";

/** Small uppercase label above a value or section. */
export const caps: TextStyle = { fontFamily: f.medium, fontSize: 12, lineHeight: 16, letterSpacing: 1.1, textTransform: "uppercase", color: c.secondary };
/** The big number of a screen (one per screen). */
export const display: TextStyle = { fontFamily: f.display, fontSize: 64, lineHeight: 68, letterSpacing: -3, color: c.ink, fontVariant: ["tabular-nums"] };
/** A value inside a tile. */
export const tileValue: TextStyle = { fontFamily: f.semibold, fontSize: 22, lineHeight: 28, color: c.ink, fontVariant: ["tabular-nums"] };
/** A screen or sheet title. */
export const title: TextStyle = { fontFamily: f.display, fontSize: 30, lineHeight: 36, letterSpacing: -1, color: c.ink };
/** A light tile inside a white card. */
export const softTile = { flex: 1, minWidth: 0, backgroundColor: c.subtle, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 10, gap: 4 } as const;
