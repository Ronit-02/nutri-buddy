import { useTracker } from "../context/TrackerContext";
import { Profile } from "../screens/Profile";

export default function ProfileRoute() {
  const tracker = useTracker();
  return (
    <Profile
      key={tracker.editGoals ? "editing" : "profile"}
      goals={tracker.goals}
      setGoals={tracker.setGoals}
      preferences={tracker.preferences}
      reminderStatus={tracker.reminderStatus}
      setPreferences={tracker.setPreferences}
      notify={tracker.notify}
      editingInitially={tracker.editGoals}
    />
  );
}
