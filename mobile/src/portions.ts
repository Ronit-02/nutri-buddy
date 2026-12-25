import portionData from "./data/food-portions.json";

// Household portions measured by USDA (scripts/build-food-portions.mjs): "medium" banana 118 g, "cup" rice 158 g.
export type Portion = { label: string; grams: number };
const table = portionData.portions as Record<string, Portion[]>;

export function foodPortions(foodId?: string | null): Portion[] {
  return (foodId && table[foodId]) || [];
}

/** Quantity steps for a household unit: halves, from ½ to 20. */
export const portionStep = 0.5;
export function formatQuantity(quantity: number): string {
  const whole = Math.floor(quantity), half = quantity - whole >= 0.5 - 1e-9;
  return whole === 0 ? (half ? "\u00bd" : "0") : whole + (half ? "\u00bd" : "");
}

/** The unit and quantity that describe a weight exactly, if one of the food's portions does. */
/** "1 medium · 118 g" when the weight is a household portion, otherwise "118 g". */
export function portionText(foodId: string | null | undefined, grams: number): string {
  const portions = foodPortions(foodId), match = matchPortion(portions, grams);
  const weight = grams.toLocaleString("en-US", { maximumFractionDigits: grams < 10 ? 1 : 0 }) + " g";
  return match ? formatQuantity(match.quantity) + " " + portions[match.index].label + " \u00b7 " + weight : weight;
}
export function matchPortion(portions: Portion[], grams: number): { index: number; quantity: number } | null {
  for (let index = 0; index < portions.length; index++) {
    const quantity = grams / portions[index].grams, rounded = Math.round(quantity / portionStep) * portionStep;
    if (rounded >= portionStep && Math.abs(rounded * portions[index].grams - grams) < 0.05) return { index, quantity: rounded };
  }
  return null;
}
