import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { Utensils } from "lucide-react-native";
import { colors as c } from "../theme";

// One local photo atlas keeps the library usable offline without image trackers.
const atlas = require("../../assets/foods/templates.png") as ImageSourcePropType;
const slots: Record<string, number> = {
  cooked_white_rice: 0, plain_boiled_lentils: 1, plain_whole_milk_yogurt: 2,
  hard_boiled_egg: 3, raw_banana: 4, raw_avocado: 5, olive_oil: 6,
};

export function FoodThumbnail({ image, foodId, name, size = 50, photoLabel = "Meal photo", example = false }: {
  example?: boolean; image?: ImageSourcePropType; foodId?: string | null; name: string; size?: number; photoLabel?: string;
}) {
  const [failedSource, setFailedSource] = useState<ImageSourcePropType>();
  const slot = slots[foodId ?? ""] ?? (/sandwich/i.test(name) ? 7 : /banana/i.test(name) ? 4 :
    /avocado/i.test(name) ? 5 : /yogurt|curd/i.test(name) ? 2 : /rice/i.test(name) ? 0 : /lentil|dal/i.test(name) ? 1 :
      /egg/i.test(name) ? 3 : /olive oil/i.test(name) ? 6 : undefined);
  const usePhoto = Boolean(image && image !== failedSource);
  return <View style={[s.frame, { width: size, height: size, borderRadius: Math.min(13, size / 4) }]}>
    <View style={s.fallback}><Utensils strokeWidth={1.5} size={size * 0.4} color="#686868" /></View>
    {usePhoto ? <Image source={image} resizeMode="cover" accessibilityLabel={`${photoLabel} for ${name}`}
      onError={() => setFailedSource(image)} style={StyleSheet.absoluteFill} />
      : !example || slot === undefined ? null : <Image source={atlas} resizeMode="stretch" accessibilityLabel={`Example food photo for ${name}`}
        style={{ position: "absolute", width: size * 3, height: size * 3, left: -(slot % 3) * size, top: -Math.floor(slot / 3) * size }} />}
  </View>;
}

const s = StyleSheet.create({
  frame: { overflow: "hidden", flexShrink: 0, backgroundColor: c.subtle, borderWidth: 1, borderColor: c.line },
  fallback: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
