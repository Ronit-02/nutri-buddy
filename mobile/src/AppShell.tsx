import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { StatusBar } from "expo-status-bar";
import { Slot, usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BookOpen,
  Camera,
  ChartNoAxesColumnIncreasing,
  Check,
  LayoutGrid,
  UserRound,
  X,
} from "lucide-react-native";
import { colors as c, fonts as f } from "./theme";
import {
  Meal,
  Tab,
  totalNutrients,
} from "./data";
import { BrandMark } from "./components/BrandMark";
import { Button, typography as t } from "./components/UI";
import { MealDetail, MealFlow } from "./components/MealFlow";
import { TrackerContext } from "./context/TrackerContext";
import { useTrackerStorage } from "./storage/useTrackerStorage";
import { listenForReminderTaps } from "./services/reminders";

const routes = {
  Today: "/",
  Diary: "/diary",
  Progress: "/trends",
  Profile: "/profile",
} as const;

const navigation = [
  {
    tab: "Today" as Tab,
    label: "Overview",
    mobileLabel: "Overview",
    Icon: LayoutGrid,
  },
  {
    tab: "Diary" as Tab,
    label: "Food diary",
    mobileLabel: "Diary",
    Icon: BookOpen,
  },
  {
    tab: "Progress" as Tab,
    label: "Trends",
    mobileLabel: "Trends",
    Icon: ChartNoAxesColumnIncreasing,
  },
  {
    tab: "Profile" as Tab,
    label: "Profile",
    mobileLabel: "Profile",
    Icon: UserRound,
  },
];

export default function AppShell() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 960;
  const router = useRouter();
  const pathname = usePathname();
  const tab =
    (Object.keys(routes) as Tab[]).find((key) => routes[key] === pathname) ??
    "Today";
  const storage = useTrackerStorage();
  const { goals, today, preferences } = storage;
  const meals = storage.meals.filter((meal) => meal.localDate === today);
  const water = storage.waterByDate[today] ?? 0;
  const [adding, setAdding] = useState(false);
  const [recoveredPhotoUri, setRecoveredPhotoUri] = useState<string | null>(
    null,
  );
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [reviewingMeal, setReviewingMeal] = useState<Meal | null>(null);
  const [reusingMeal, setReusingMeal] = useState<Meal | null>(null);
  const [entryDate, setEntryDate] = useState<string | undefined>();
  const [diaryDate, setDiaryDate] = useState(today);
  const [toast, setToast] = useState("");
  const [editGoals, setEditGoals] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reveal] = useState(() => new Animated.Value(1));
  const totals = totalNutrients(meals);
  const showMealAction = tab === "Today" || tab === "Diary";
  const dockBottom = Math.max(14, insets.bottom + 8);
  const beginMeal = (date?: string) => {
    setEntryDate(date ?? (tab === "Diary" ? diaryDate : today)); setReviewingMeal(null); setReusingMeal(null); setRecoveredPhotoUri(null); setAdding(true);
  };
  useEffect(() => {
    if (!storage.ready) return;
    return listenForReminderTaps(() => { router.navigate("/diary"); });
  }, [storage.ready, router]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    let active = true;
    ImagePicker.getPendingResultAsync()
      .then((result) => {
        if (!active || !result) return;
        if ("code" in result)
          setToast(
            "Your last photo could not be recovered. Please take it again.",
          );
        else if (!result.canceled && result.assets[0]?.uri) {
          setRecoveredPhotoUri(result.assets[0].uri);
          setAdding(true);
        }
      })
      .catch(() => {
        if (active)
          setToast(
            "Your last photo could not be recovered. You can take a new one.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => subscription.remove();
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const navigate = (next: Tab) => {
    setEditGoals(false);
    router.navigate(routes[next]);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (reduceMotion) {
      reveal.setValue(1);
      return;
    }
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: 160,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  };
  const notify = (message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 4000);
  };
  const openGoals = () => {
    navigate("Profile");
    setEditGoals(true);
  };
  const removeMeal = async (id: string) => {
    await storage.deleteMeal(id);
    setSelectedMeal(null);
    notify("Meal removed. Daily totals updated.");
  };

  if (!storage.ready) {
    return (
      <View style={[s.root, { justifyContent: "center", alignItems: "center", padding: 28, gap: 18 }]}>
        <BrandMark size={42} />
        <Text style={t.heading}>{storage.loadError ? "Couldn’t open your saved data" : "Opening your diary…"}</Text>
        {storage.loadError && <>
          <Text style={[t.body, { textAlign: "center" }]}>Your saved records have not been changed. Try opening them again.</Text>
          <Button title="Retry opening diary" onPress={() => void storage.retryLoad()} />
        </>}
      </View>
    );
  }

  return (
    <View style={[s.root, { paddingTop: insets.top, backgroundColor: desktop ? c.background : c.deep }]}><StatusBar style={desktop || adding || Boolean(selectedMeal) ? "dark" : "light"} />
      <View style={s.layout}>
        {desktop && <View style={s.studioSidebar}>
          <View style={s.brand}><BrandMark inverse /><Text style={s.studioWordmark}>Nutri Buddy</Text></View>
          <View style={s.railActionSlot}>{showMealAction && <Pressable accessibilityRole="button" accessibilityLabel="Add a meal" onPress={() => beginMeal()} style={s.railMealAction}><Camera size={17} color={c.deep} /><Text style={s.railMealLabel}>Add meal</Text></Pressable>}</View>
          <View style={s.studioNav}>{navigation.map(({ tab: next, label, Icon }) => <Pressable key={next} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: tab === next }} onPress={() => navigate(next)} style={({ pressed }) => [s.railItem, next === "Profile" && { marginTop: "auto" }, tab === next && s.railItemActive, pressed && { opacity: 0.7 }]}>
            <Icon size={19} strokeWidth={tab === next ? 1.9 : 1.5} color={tab === next ? c.onDeep : c.onDeepMuted} />
            <Text style={[s.railItemLabel, tab === next && { color: c.onDeep, fontFamily: f.semibold }]}>{label}</Text>
          </Pressable>)}</View>
        </View>}
        <View style={s.main}>
          {!desktop && <View style={s.studioMasthead}>
            <View style={s.brand}><BrandMark size={30} inverse /><Text style={s.studioWordmark}>Nutri Buddy</Text></View>
            <Text style={s.studioTagline}>Your daily journal</Text>
          </View>}
          <ScrollView
            ref={scrollRef}
            testID="page-scroll"
            style={!desktop ? { marginBottom: dockBottom + 78 } : undefined}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              s.scrollContent,
              !desktop && {
                paddingHorizontal: width < 500 ? 20 : 32,
                paddingTop: 16,
                paddingBottom: showMealAction ? 88 : 24,
              },
            ]}
          >
            {!desktop && <View pointerEvents="none" style={[s.mastheadBackdrop, tab === "Today" && preferences.overview.week && { height: 243 }]} />}
            <Animated.View
              style={{
                width: "100%",
                maxWidth: tab === "Today" ? 1120 : 840,
                opacity: reveal,
              }}
            >
              <TrackerContext.Provider
                value={{
                  meals: storage.meals,
                  todayMeals: meals,
                  today,
                  totals,
                  goals,
                  setGoals: storage.saveGoals,
                  water,
                  changeWater: (amount) => {
                    void storage.changeWater(amount).catch(() => notify("Water could not be saved. Please try again."));
                  },
                  preferences,
                  reminderStatus: storage.reminderStatus,
                  setPreferences: storage.savePreferences,
                  addMeal: beginMeal,
                  setDiaryDate,
                  selectMeal: setSelectedMeal,
                  navigate,
                  openGoals,
                  editGoals,
                  notify,
                }}
              >
                <Slot />
              </TrackerContext.Provider>
              <View style={s.footer}>
                <Text style={s.footerText}>
                  {Platform.OS === "web" ? "Saved in this browser" : "Saved on this device"}
                </Text>
              </View>
            </Animated.View>
          </ScrollView>
          {!desktop && <View testID="navigation-backdrop" style={[s.navigationShelf, { height: dockBottom + 78 }]} />}
          {!desktop && <View pointerEvents="box-none" style={[s.dockPosition, { bottom: dockBottom }]}>
            <View pointerEvents="box-none" style={s.dockFrame}>
              {showMealAction && <Pressable accessibilityRole="button" accessibilityLabel="Add a meal" onPress={() => beginMeal()} style={({ pressed }) => [s.floatingMeal, pressed && { opacity: 0.85 }]}><Camera size={19} color="#FFFFFF" /><Text style={s.floatingMealText}>Add meal</Text></Pressable>}
              <View style={s.studioBottomNav}>{navigation.map(({ tab: next, mobileLabel, Icon }) => <Pressable key={next} accessibilityRole="button" accessibilityLabel={mobileLabel} accessibilityState={{ selected: tab === next }} onPress={() => navigate(next)} style={({ pressed }) => [s.studioBottomItem, tab === next && { backgroundColor: c.accentSoft }, pressed && { opacity: 0.7 }]}>
                <Icon size={20} strokeWidth={tab === next ? 1.9 : 1.5} color={tab === next ? c.accent : c.muted} />
                <Text style={[s.studioBottomLabel, tab === next && { color: c.accent, fontFamily: f.semibold }]}>{mobileLabel}</Text>
              </Pressable>)}</View>
            </View>
          </View>}
        </View>
      </View>
      <MealFlow
        visible={adding}
        meals={storage.meals}
        initialPhotoUri={recoveredPhotoUri}
        initialMeal={reviewingMeal}
        reuseMeal={reusingMeal}
        initialDate={entryDate}
        onClose={() => {
          setAdding(false);
          setRecoveredPhotoUri(null);
          setReviewingMeal(null);
          setReusingMeal(null);
          setEntryDate(undefined);
        }}
        onSave={async (meal) => {
          const saved = await storage.saveMeal(meal);
          if (reviewingMeal) setReviewingMeal(saved);
          return saved;
        }}
        onDone={() => {
          setAdding(false);
          setRecoveredPhotoUri(null);
          setSelectedMeal(null);
          setReviewingMeal(null);
          setReusingMeal(null);
          setEntryDate(undefined);
          navigate("Today");
        }}
      />
      <MealDetail
        key={selectedMeal?.id ?? "no-meal"}
        meal={selectedMeal}
        onClose={() => setSelectedMeal(null)}
        onDelete={removeMeal}
        onEdit={(meal) => {
          setSelectedMeal(null); setReviewingMeal(meal); setReusingMeal(null); setRecoveredPhotoUri(null); setAdding(true);
        }}
        onReuse={(meal) => {
          setSelectedMeal(null); setReviewingMeal(null); setReusingMeal(meal); setRecoveredPhotoUri(null); setEntryDate(today); setAdding(true);
        }}
      />
      {Boolean(toast) && (
        <View
          accessibilityLiveRegion="polite"
          style={[s.toast, { bottom: desktop ? 24 : dockBottom + (showMealAction ? 145 : 84) }]}
        >
          <Check size={16} color={c.paper} />
          <Text style={s.toastText}>{toast}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            onPress={() => setToast("")}
          >
            <X size={15} color={c.paper} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  studioSidebar: { width: 216, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 24, backgroundColor: c.deep },
  studioWordmark: { fontFamily: f.semibold, fontSize: 17, letterSpacing: -0.55, color: c.onDeep },
  railActionSlot: { height: 48, marginTop: 38, marginBottom: 20 },
  railMealAction: { height: 48, backgroundColor: c.sage, borderRadius: 13, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  railMealLabel: { fontFamily: f.semibold, fontSize: 13, color: c.deep },
  studioNav: { flex: 1, gap: 6 },
  railItem: { minHeight: 48, flexDirection: "row", gap: 12, alignItems: "center", paddingHorizontal: 14, borderRadius: 12 },
  railItemActive: { backgroundColor: "#FFFFFF18" },
  railItemLabel: { fontFamily: f.medium, fontSize: 12, color: c.onDeepMuted },
  // Cover the scroll layer's edge to avoid a hairline at fractional display scales.
  // The overlap keeps the header's content and the scroll start at their original positions.
  studioMasthead: { height: 65, paddingBottom: 1, marginBottom: -1, zIndex: 1, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, backgroundColor: c.deep },
  studioTagline: { fontFamily: f.regular, fontSize: 10, color: c.onDeepMuted },
  mastheadBackdrop: { position: "absolute", top: 0, left: 0, right: 0, height: 179, backgroundColor: c.deep },
  dockPosition: { position: "absolute", left: 14, right: 14, alignItems: "center" },
  navigationShelf: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: c.background },
  dockFrame: { width: "100%", maxWidth: 560 },
  studioBottomNav: { height: 70, flexDirection: "row", alignItems: "center", padding: 5, borderRadius: 23, backgroundColor: c.paper, borderWidth: 1, borderColor: c.line, boxShadow: "0px 6px 23px rgba(32,70,41,0.10)" },
  studioBottomItem: { flex: 1, minWidth: 44, minHeight: 58, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 17 },
  studioBottomLabel: { fontFamily: f.regular, fontSize: 10, color: c.muted },
  floatingMeal: { position: "absolute", right: 0, bottom: 82, width: 140, height: 48, borderRadius: 16, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: "0px 5px 16px rgba(25,63,51,0.18)" },
  floatingMealText: { fontFamily: f.semibold, fontSize: 12, color: "#FFFFFF" },
  root: { flex: 1, backgroundColor: c.background },
  layout: { flex: 1, minHeight: 0, flexDirection: "row" },
  main: { flex: 1, minWidth: 0, minHeight: 0, backgroundColor: c.background },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  scrollContent: { padding: 32, alignItems: "center", paddingBottom: 22 },
  footer: { alignItems: "center", paddingTop: 28, paddingBottom: 3 },
  footerText: { fontFamily: f.regular, color: c.muted, fontSize: 10 },
  toast: {
    position: "absolute",
    alignSelf: "center",
    maxWidth: "92%",
    borderRadius: 7,
    backgroundColor: c.ink,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  toastText: {
    fontFamily: f.medium,
    fontSize: 12,
    color: c.paper,
    flexShrink: 1,
  },
});
