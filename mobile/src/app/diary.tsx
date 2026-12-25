import { useTracker } from "../context/TrackerContext";
import { Diary } from "../screens/Diary";

export default function DiaryRoute() {
  const tracker = useTracker();
  return (
    <Diary
      meals={tracker.meals}
      today={tracker.today}
      goals={tracker.goals}
      onMeal={tracker.selectMeal}
      onAdd={tracker.addMeal}
      onDateChange={tracker.setDiaryDate}
      selectedDate={tracker.diaryDate}
    />
  );
}
