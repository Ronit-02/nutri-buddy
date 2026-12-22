export const evaluationKeys = ["calories", "protein", "carbs", "fat", "grams"];
const round = value => value === null ? null : Math.round(value * 10000) / 10000;
const median = values => {
  const ordered = [...values].sort((a, b) => a - b), middle = Math.floor(ordered.length / 2);
  return ordered.length ? ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2 : null;
};
export function summarizeEvaluation(results) {
  const complete = results.filter(result => result.success);
  const metrics = Object.fromEntries(evaluationKeys.map(key => {
    const pairs = complete.filter(result => Number.isFinite(result.reference[key]) && Number.isFinite(result.prediction[key]));
    const absolute = pairs.map(item => Math.abs(item.prediction[key] - item.reference[key]));
    const referenceSum = pairs.reduce((sum, item) => sum + item.reference[key], 0);
    const percentages = pairs.filter(item => item.reference[key] > 0).map(item => Math.abs(item.prediction[key] - item.reference[key]) / item.reference[key] * 100);
    const densityPairs = key === "grams" ? [] : pairs.filter(item => item.reference.grams > 0 && item.prediction.grams > 0);
    const densityReference = densityPairs.reduce((sum, item) => sum + item.reference[key] / item.reference.grams, 0);
    return [key, {
      samples: pairs.length, percentageSamples: percentages.length,
      meanAbsoluteError: pairs.length ? round(absolute.reduce((a, b) => a + b, 0) / pairs.length) : null,
      meanAbsolutePercentageError: percentages.length ? round(percentages.reduce((a, b) => a + b, 0) / percentages.length) : null,
      medianAbsolutePercentageError: round(median(percentages)),
      weightedAbsolutePercentageError: referenceSum > 0 ? round(absolute.reduce((a, b) => a + b, 0) / referenceSum * 100) : null,
      meanSignedError: pairs.length ? round(pairs.reduce((sum, item) => sum + item.prediction[key] - item.reference[key], 0) / pairs.length) : null,
      densityWeightedAbsolutePercentageError: densityReference > 0 ? round(densityPairs.reduce((sum, item) => sum + Math.abs(item.prediction[key] / item.prediction.grams - item.reference[key] / item.reference.grams), 0) / densityReference * 100) : null,
    }];
  }));
  return { attempted: results.length, completed: complete.length, failed: results.length - complete.length, completionPercent: results.length ? round(complete.length / results.length * 100) : null, metrics };
}
