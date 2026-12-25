import { useTracker } from "../context/TrackerContext";
import { Today } from "../screens/Overview";

export default function OverviewRoute() {
  const tracker = useTracker();
  return (
    <Today
      meals={tracker.todayMeals}
      history={tracker.meals}
      today={tracker.today}
      totals={tracker.totals}
      goals={tracker.goals}
      water={tracker.water}
      changeWater={tracker.changeWater}
      display={tracker.preferences.overview}
      goalSettings={tracker.preferences}
      onAdd={tracker.addMeal}
      onMeal={tracker.selectMeal}
      onDiary={() => tracker.navigate("Diary")}
      onProgress={() => tracker.navigate("Progress")}
      onGoals={tracker.openGoals}
      onSettings={tracker.openSettings}
    />
  );
}
