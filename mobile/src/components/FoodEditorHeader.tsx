import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { Sparkles } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { FoodThumbnail } from "./FoodThumbnail";
import { ReviewField } from "./FoodReviewUI";

export function FoodEditorHeader({ name, onNameChange, grams, onGramsChange, image, foodId, source, hasIngredients = false }: {
  name: string; onNameChange: (name: string) => void; grams: string; onGramsChange: (grams: string) => void;
  image?: ImageSourcePropType; foodId?: string | null; source: "photo" | "history" | "library" | "manual"; hasIngredients?: boolean;
}) {
  return <View style={s.header}>
    <View style={s.identity}>
      <FoodThumbnail image={image} foodId={foodId} name={name || "New food"} size={72} photoLabel={source === "history" ? "Previous meal photo" : "Meal photo"} />
      <View style={s.name}><ReviewField label="Food name" value={name} onChange={onNameChange} placeholder="e.g. Peanut butter sandwich" multiline inputStyle={s.nameInput} /></View>
    </View>
    <View style={s.portionSection}>
      <View style={s.portionCard}>
        <View style={s.portionCopy}><Text style={s.portionLabel}>Portion you ate</Text><View style={s.source}>
          {source === "photo" && <Sparkles strokeWidth={1.5} size={12} color="#686868" />}
          <Text style={s.sourceText}>{source === "photo" ? "Photo estimate" : source === "history" ? "From your meals" : source === "library" ? "Food library" : "Entered by you"}</Text>
        </View></View>
        <View style={s.amount}><ReviewField label="Portion you ate" value={grams} onChange={onGramsChange} numeric unit="g" hideLabel /></View>
      </View>
      <Text style={s.helper}>{hasIngredients ? "Updates ingredient amounts and nutrition." : "Updates nutrition for this portion."}</Text>
    </View>
  </View>;
}
const s = StyleSheet.create({
  header: { gap: 20 }, identity: { flexDirection: "row", alignItems: "flex-end", gap: 13 }, name: { flex: 1, minWidth: 0 },
  nameInput: { fontFamily: f.medium, fontSize: 17, lineHeight: 23, height: 70, minHeight: 70, paddingHorizontal: 11, paddingVertical: 10 },
  portionSection: { gap: 8 }, portionCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 13, borderWidth: 1, borderColor: c.line, borderRadius: 12, backgroundColor: c.subtle },
  portionCopy: { flex: 1, minWidth: 0, gap: 6 }, portionLabel: { fontFamily: f.semibold, fontSize: 13, lineHeight: 19, color: c.ink }, source: { flexDirection: "row", alignItems: "center", gap: 4 }, sourceText: { flexShrink: 1, fontFamily: f.regular, fontSize: 12, lineHeight: 17, color: "#686868" }, amount: { width: 110 },
  helper: { fontFamily: f.regular, fontSize: 12, lineHeight: 17, color: "#686868", paddingHorizontal: 2 },
});
