import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { Utensils } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import type { Meal } from "../data";
import { foodPhotos } from "../data/food-photos";

// Real food photos only (assets/foods/photos, imported with scripts/import-food-photos.mjs).
// A library food uses the photo named after its id; other foods and meals are matched by name.
// Photos only illustrate a food: they never identify it or affect nutrition.

// Checked in order against a food or meal name; the first key that has a photo wins.
const namePhotos: [RegExp, string[]][] = [
  [/water/, ["drinking_water"]], [/\b(chai|tea)\b/, ["dish_tea"]], [/coffee/, ["dish_coffee"]],
  [/lassi/, ["dish_lassi"]], [/smoothie|shake/, ["dish_smoothie"]],
  [/oatmeal|porridge/, ["cooked_oats"]], [/\boats?\b/, ["raw_oats", "cooked_oats"]],
  [/yog(h)?urt|curd|raita|dahi/, ["plain_whole_milk_yogurt"]],
  [/salad/, ["dish_salad"]], [/sandwich/, ["dish_sandwich"]], [/burger/, ["dish_burger"]], [/wrap|roll|frankie/, ["dish_wrap"]],
  [/pizza/, ["dish_pizza"]], [/pasta|spaghetti|macaroni/, ["dish_pasta"]], [/noodle|maggi|ramen/, ["dish_noodles"]],
  [/dosa/, ["dish_dosa"]], [/idli/, ["dish_idli"]], [/poha/, ["dish_poha"]], [/upma/, ["dish_upma"]], [/paratha/, ["dish_paratha"]],
  [/omelet|bhurji|scrambled/, ["dish_omelette"]], [/eggs? on toast/, ["dish_eggs_toast", "hard_boiled_egg"]],
  [/stir.?fry/, ["dish_stirfry"]], [/biryani|pulao/, ["dish_biryani"]], [/khichdi/, ["dish_khichdi"]],
  [/rajma/, ["dish_rajma", "boiled_kidney_beans"]], [/chole|chana masala/, ["dish_chole", "boiled_chickpeas"]],
  [/paneer/, ["dish_paneer"]], [/\bdal\b|daal|sambar/, ["dish_dal", "plain_boiled_lentils"]], [/lentil/, ["plain_boiled_lentils"]],
  [/fish curry/, ["dish_fish"]], [/curry|masala|sabzi|sabji|korma/, ["dish_curry"]], [/thali/, ["dish_thali"]], [/soup|stew/, ["dish_soup"]],
  [/naan/, ["plain_naan"]], [/roti|chapati|phulka/, ["whole_wheat_chapati", "plain_chapati"]],
  [/toast/, ["dish_toast", "whole_wheat_bread"]], [/whole.?wheat bread|brown bread/, ["whole_wheat_bread"]], [/bread/, ["white_bread", "whole_wheat_bread"]],
  [/brown rice/, ["cooked_brown_rice"]], [/fried rice/, ["dish_fried_rice"]], [/rice|chawal/, ["cooked_white_rice"]],
  [/chicken/, ["roasted_chicken_breast"]], [/salmon/, ["cooked_salmon"]], [/fish/, ["dish_fish", "cooked_salmon"]], [/prawn|shrimp/, ["dish_prawn"]],
  [/mutton|lamb|keema/, ["dish_mutton"]], [/tofu/, ["firm_tofu"]],
  [/boiled egg|hard.?boiled/, ["hard_boiled_egg"]], [/egg/, ["hard_boiled_egg", "raw_egg"]], [/milk/, ["whole_milk", "reduced_fat_milk"]],
  [/peanut butter/, ["peanut_butter"]], [/peanut/, ["roasted_peanuts"]], [/almond/, ["almonds"]], [/cashew/, ["cashews"]],
  [/chia/, ["chia_seeds"]], [/flax/, ["flax_seeds"]], [/ghee/, ["ghee_reference"]], [/butter/, ["unsalted_butter"]],
  [/olive oil/, ["olive_oil"]], [/\boil\b/, ["canola_oil", "olive_oil"]], [/sugar/, ["granulated_sugar"]], [/cumin|jeera/, ["cumin_seed"]], [/turmeric|haldi/, ["turmeric_powder"]],
  [/sweet potato/, ["boiled_sweet_potato"]], [/potato|aloo/, ["boiled_potato"]], [/spinach|palak/, ["boiled_spinach"]],
  [/tomato/, ["raw_tomato"]], [/onion/, ["raw_onion"]], [/carrot/, ["raw_carrot"]], [/broccoli/, ["boiled_broccoli"]], [/cauliflower|gobi/, ["boiled_cauliflower"]],
  [/cucumber/, ["raw_cucumber"]], [/\bpeas?\b|matar/, ["cooked_green_peas"]], [/kidney bean/, ["boiled_kidney_beans"]], [/chickpea/, ["boiled_chickpeas"]],
  [/mung|moong/, ["boiled_mung_beans"]], [/pigeon pea|toor|arhar/, ["boiled_pigeon_peas"]],
  [/banana/, ["raw_banana"]], [/apple/, ["raw_apple"]], [/orange/, ["raw_orange"]], [/mango/, ["raw_mango"]], [/papaya/, ["raw_papaya"]],
  [/grape/, ["raw_grapes"]], [/strawberr/, ["raw_strawberries"]], [/avocado/, ["raw_avocado"]], [/fruit/, ["dish_fruit"]],
  [/cookie|biscuit/, ["dish_cookie"]], [/chocolate/, ["dish_chocolate"]], [/cereal|muesli|granola/, ["dish_cereal"]],
];

const byName = (name: string): ImageSourcePropType | undefined => {
  const text = name.toLowerCase();
  for (const [pattern, keys] of namePhotos) {
    if (!pattern.test(text)) continue;
    const key = keys.find(candidate => foodPhotos[candidate]);
    if (key) return foodPhotos[key];
  }
  return undefined;
};

/** The photo for a food: its library photo, then one matched by name; undefined when there is none yet. */
export function foodPicture(foodId?: string | null, name = ""): ImageSourcePropType | undefined {
  return (foodId ? foodPhotos[foodId] : undefined) ?? byName(name);
}

/** A meal's own photo when it has one; otherwise a photo of the dish, of its first food, or a general meal photo. */
export function mealPicture(meal: Pick<Meal, "image" | "name" | "items">): { photo?: ImageSourcePropType; picture?: ImageSourcePropType } {
  if (meal.image) return { photo: meal.image };
  const first = meal.items?.[0];
  return { picture: byName(meal.name) ?? (first ? foodPicture(first.foodId, first.name) : undefined) ?? foodPhotos.dish_bowl };
}

/** The two pictures a meal of several foods shows: its own photo or first food in front, the next food behind. */
function mealLayers(meal: Pick<Meal, "image" | "name" | "items">): [ImageSourcePropType | undefined, ImageSourcePropType | undefined] {
  const foods = (meal.items ?? []).map(item => foodPicture(item.foodId ?? item.nutritionBasis?.id, item.name)).filter((photo): photo is ImageSourcePropType => Boolean(photo));
  const distinct = foods.filter((photo, index) => foods.indexOf(photo) === index);
  const front = meal.image ?? distinct[0] ?? byName(meal.name) ?? foodPhotos.dish_bowl;
  return [front, distinct.find(photo => photo !== front)];
}

/** A meal's picture. One food: a single tile. Several foods: two photos stacked, with the number of foods on a small badge. */
export function MealPicture({ meal, size = 44, radius, hidePhoto = false }: { meal: Pick<Meal, "image" | "name" | "items">; size?: number; radius?: number; hidePhoto?: boolean }) {
  const shown = hidePhoto ? { ...meal, image: undefined } : meal;
  const count = shown.items?.length ?? 0;
  if (count < 2) { const art = mealPicture(shown); return <FoodPicture picture={art.picture} photo={art.photo} size={size} radius={radius} />; }
  const [front, back] = mealLayers(shown);
  const card = Math.round(size * 0.8), corner = radius === undefined ? Math.round(card * 0.28) : Math.round(radius * card / size);
  const layer = (source: ImageSourcePropType | undefined) => source ? <Image source={source} resizeMode="cover" style={{ width: card, height: card }} /> : null;
  // Front photo at the bottom left; the next one behind it peeks out toward the top right.
  return <View accessible={false} style={{ width: size, height: size, flexShrink: 0 }}>
    <View style={[s.tile, s.back, { width: card, height: card, borderRadius: corner, left: size - card, top: 0 }]}>{layer(back)}</View>
    <View style={[s.tile, s.front, { width: card, height: card, borderRadius: corner, left: 0, top: size - card }]}>{layer(front)}</View>
    <View style={s.count}><Text style={s.countText}>{count}</Text></View>
  </View>;
}

/** A square photo tile. With no photo, a plain utensils mark on the same tile. */
export function FoodPicture({ picture, photo, size = 44, radius }: { picture?: ImageSourcePropType; photo?: ImageSourcePropType; size?: number; radius?: number }) {
  const source = photo ?? picture;
  return <View accessible={false} style={[s.tile, { width: size, height: size, borderRadius: radius ?? Math.round(size * 0.28) }]}>
    {source ? <Image source={source} resizeMode="cover" style={{ width: size, height: size }} />
      : <Utensils strokeWidth={1.5} size={Math.round(size * 0.38)} color="#9A9A95" />}
  </View>;
}

const s = StyleSheet.create({
  tile: { backgroundColor: c.subtle, alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 },
  // The front photo sits on a thin white edge so the one behind reads as a separate layer.
  back: { position: "absolute", backgroundColor: "#ECECE8" },
  front: { position: "absolute", borderWidth: 2, borderColor: "#FFFFFF" },
  count: { position: "absolute", right: -3, bottom: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.14, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  countText: { fontFamily: f.semibold, fontSize: 11, lineHeight: 14, color: c.ink, fontVariant: ["tabular-nums"] },
});
