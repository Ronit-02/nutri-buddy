import { useTracker } from "../context/TrackerContext";
import { Progress } from "../screens/Progress";

export default function TrendsRoute() {
  const tracker = useTracker();
  return <Progress meals={tracker.meals} today={tracker.today} goals={tracker.goals} goalSettings={tracker.preferences} />;
}
