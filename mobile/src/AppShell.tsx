import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { StatusBar } from "expo-status-bar";
import { Slot, usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors as c, fonts as f } from "./theme";
import { type Meal, type Tab, totalNutrients } from "./data";
import { loggingStats } from "./dates";
import { BrandMark } from "./components/BrandMark";
import { LoadingMark, LoadingScreen } from "./components/Loading";
import { Button, typography as t } from "./components/UI";
import { AppIcon, type IconName } from "./components/AppIcon";
import { Settings } from "lucide-react-native";
import { MealDetail, MealFlow } from "./components/MealFlow";
import { DashboardEditor } from "./components/DashboardEditor";
import { FirstUseTip } from "./components/FirstUseTip";
import type { Metric } from "./goals";
import { greeting, useNow, type MealType } from "./mealtime";
import { CalendarPicker } from "./components/CalendarPicker";
import { useDialogs } from "./components/DialogHost";
import { TrackerContext } from "./context/TrackerContext";
import { useTrackerStorage } from "./storage/useTrackerStorage";
import { isSavedMeal, savedMealsOf, toggleSavedMeal } from "./storage/model";
import { listenForReminderTaps } from "./services/reminders";
import { MotionPressable as Pressable, MotionView } from "./components/Motion";
import { FloatingNav } from "./components/FloatingNav";
// Development builds only. Metro folds __DEV__ to false in exports and drops this require,
// so sample data never ships; scripts/check-production.cjs verifies that.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sampleTools: typeof import("./dev/sampleData") | null = __DEV__ ? require("./dev/sampleData") : null;

const routes = { Today: "/", Diary: "/diary", Progress: "/trends", Profile: "/profile" } as const;
const navigation: { tab: Tab; label: string; icon: IconName }[] = [
 { tab: "Today", label: "Home", icon: "home" }, { tab: "Diary", label: "Meal log", icon: "book" },
 { tab: "Progress", label: "Progress", icon: "chart" }, { tab: "Profile", label: "Profile", icon: "user" },
];
export default function AppShell() {
 const {width}=useWindowDimensions(),insets=useSafeAreaInsets(),router=useRouter(),pathname=usePathname();
 // Settings opens from Profile, so the Profile tab stays selected there.
 const settingsPage=pathname==="/settings",tab=settingsPage?"Profile":(Object.keys(routes) as Tab[]).find(key=>routes[key]===pathname)??"Today";
 const storage=useTrackerStorage(),{goals,today,preferences}=storage,now=useNow();
 const meals=storage.meals.filter(meal=>meal.localDate===today),water=storage.waterByDate[today]??0,totals=totalNutrients(meals);
 const [adding,setAdding]=useState(false),[recoveredPhotoUri,setRecoveredPhotoUri]=useState<string|null>(null);
 const [selectedMeal,setSelectedMeal]=useState<Meal|null>(null),[reviewingMeal,setReviewingMeal]=useState<Meal|null>(null),[reusingMeal,setReusingMeal]=useState<Meal|null>(null);
 const [entryDate,setEntryDate]=useState<string|undefined>(),[entryCategory,setEntryCategory]=useState<MealType|undefined>(),[diaryDate,setDiaryDate]=useState(today),[toast,setToast]=useState("");
 const [goalEditor,setGoalEditor] = useState<"targets" | Metric | null>(null),[scrolledPath,setScrolledPath]=useState<string|null>(null);
 const [editGoals,setEditGoals]=useState(false),[progressPeriod,setProgressPeriod]=useState<"week"|"month">("week");
 const scrollRef=useRef<React.ComponentRef<typeof ScrollView>>(null),toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const scrollToTop=useCallback(()=>scrollRef.current?.scrollTo({y:0,animated:false}),[]);
 const {showDialog,closeDialog}=useDialogs();
 const beginMeal=(date?:string,category?:MealType)=>{setEntryDate(date??(tab==="Diary"?diaryDate:today));setEntryCategory(category);setReviewingMeal(null);setReusingMeal(null);setRecoveredPhotoUri(null);setAdding(true);};
 const navigate=(next:Tab)=>{setEditGoals(false);router.navigate(routes[next]);};
 const openSettings=()=>{setEditGoals(false);router.navigate("/settings");};
 const loadSampleData=async()=>{
  if(!sampleTools)return 0;
  const {sampleMeals,sampleSavedIds}=sampleTools,added=sampleMeals(today);for(const meal of added)await storage.saveMeal(meal);
  let next:typeof preferences={...preferences,welcomeDismissed:true};for(const id of sampleSavedIds(added)){const meal=added.find(entry=>entry.id===id);if(meal&&!isSavedMeal(next,meal))next=toggleSavedMeal(next,meal);}
  await storage.savePreferences(next);
  if(water===0)storage.changeWater(5);
  return added.length;
 };
 const clearSampleData=async()=>{
  if(!sampleTools)return 0;
  const {samplePrefix}=sampleTools,demo=storage.meals.filter(meal=>meal.id.startsWith(samplePrefix));for(const meal of demo)await storage.deleteMeal(meal.id);
  await storage.savePreferences({...preferences,savedMeals:(preferences.savedMeals??[]).filter(copy=>!copy.sourceId.startsWith(samplePrefix))});
  return demo.length;
 };
 const notify=(message:string)=>{if(toastTimer.current)clearTimeout(toastTimer.current);setToast(message);toastTimer.current=setTimeout(()=>setToast(""),4000);};
 // Home has one edit button (at the end of Home) and it opens the whole Goals & Home menu.
 const openGoals=()=>setGoalEditor("targets");
 const openTargets=()=>setGoalEditor("targets");
 const removeMeal=async(id:string)=>{await storage.deleteMeal(id);setSelectedMeal(null);notify("Meal removed. Daily totals updated.");};
 const openMeal=(meal:Meal)=>{if(meal.nutritionStatus === "pending"){setReviewingMeal(meal);setReusingMeal(null);setRecoveredPhotoUri(null);setAdding(true);}else setSelectedMeal(meal);};
 useEffect(()=>{if(!storage.ready)return;return listenForReminderTaps(()=>router.navigate("/diary"));},[storage.ready,router]);
 useEffect(()=>{if(Platform.OS!=="android")return;let active=true;ImagePicker.getPendingResultAsync().then(result=>{if(!active||!result)return;if("code" in result)setToast("Your last photo could not be recovered. Please take it again.");else if(!result.canceled&&result.assets[0]?.uri){setRecoveredPhotoUri(result.assets[0].uri);setAdding(true);}}).catch(()=>{if(active)setToast("Your last photo could not be recovered. You can take a new one.");});return()=>{active=false;};},[]);
 useEffect(()=>{if(storage.ready)scrollToTop();},[pathname,storage.ready,scrollToTop]);
 // The header divider belongs to the screen that was scrolled, so it resets on navigation.
 const scrolled=scrolledPath===pathname;
 useEffect(()=>()=>{if(toastTimer.current)clearTimeout(toastTimer.current);},[]);
 const stats=loggingStats(storage.meals,today,goals,preferences);
 const headerAction=()=>showDialog({title:"Choose date",content:<CalendarPicker selected={diaryDate} onSelect={date=>{setDiaryDate(date);closeDialog();}}/>});
 if(!storage.ready)return storage.loadError?<View style={s.loading}><LoadingMark size={56} animate={false}/><Text style={t.heading}>Couldn’t open your saved data</Text><Text style={[t.body,{textAlign:"center"}]}>Your saved records have not been changed. Try opening them again.</Text><Button title="Retry opening diary" onPress={()=>void storage.retryLoad()}/></View>:<LoadingScreen message="Opening your diary…"/>;
 return <TrackerContext.Provider value={{meals:storage.meals,todayMeals:meals,today,totals,goals,setGoals:storage.saveGoals,water,changeWater:amount=>{void storage.changeWater(amount).catch(()=>notify("Water could not be saved. Please try again."));},trackersByDate:storage.trackersByDate,setTracker:storage.setTracker,preferences,reminderStatus:storage.reminderStatus,setPreferences:storage.savePreferences,setConfiguration:storage.saveConfiguration,openTargets,addMeal:beginMeal,setDiaryDate,diaryDate,progressPeriod,setProgressPeriod,selectMeal:openMeal,navigate,openSettings,openGoals,editGoals,notify,scrollToTop,...(sampleTools?{loadSampleData,clearSampleData}:{})}}>
  <View style={[s.root,{backgroundColor:width>760?"#F1F1F1":c.paper}]}><StatusBar style="dark"/><View style={[s.layout,{paddingTop:insets.top}]}>
   <View testID={tab==="Today"?"overview-header":"page-header"} style={[s.header,scrolled&&s.headerScrolled]}><View style={s.titleLockup}>{settingsPage?<Pressable accessibilityRole="button" accessibilityLabel="Back to profile" onPress={()=>navigate("Profile")} style={s.back}><AppIcon name="left" size={20}/></Pressable>:<BrandMark size={28}/>}<Text accessibilityRole="header" style={s.title}>{tab==="Today"?greeting(now):settingsPage?"Settings":navigation.find(item=>item.tab===tab)?.label}</Text></View>
    {tab==="Today"?preferences.overview.week&&stats.logged.current>0&&<Pressable accessibilityRole="button" accessibilityLabel={stats.logged.current+(stats.logged.current===1?" day":" days")+" logged in a row"} onPress={()=>navigate("Progress")} hitSlop={{top:5,bottom:5}} testID="logging-streak" style={s.streak}><AppIcon name="flame" size={16}/><Text style={s.streakCount}>{stats.logged.current}</Text></Pressable>:tab==="Diary"?<Pressable accessibilityRole="button" accessibilityLabel="Choose date" onPress={headerAction} style={s.headerAction}><AppIcon name="calendar" size={20}/></Pressable>:tab==="Profile"&&!settingsPage&&<Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={openSettings} style={s.headerAction}><Settings size={20} strokeWidth={1.8} color={c.ink}/></Pressable>}
   </View>
   <ScrollView ref={scrollRef} testID="page-scroll" showsVerticalScrollIndicator={false} scrollEventThrottle={32} onScroll={event=>setScrolledPath(event.nativeEvent.contentOffset.y>4?pathname:null)} contentContainerStyle={[s.content,{paddingHorizontal:width<350?16:20}]} keyboardShouldPersistTaps="handled"><MotionView key={pathname} style={{width:"100%"}}><Slot/></MotionView></ScrollView>
   <FloatingNav items={navigation} tab={tab} bottom={insets.bottom} onNavigate={navigate} onAdd={()=>beginMeal()}/>
  </View>
      {goalEditor && <DashboardEditor initialPanel={goalEditor === "targets" ? "targets" : "metric"} initialMetric={goalEditor === "targets" ? undefined : goalEditor} onClose={() => setGoalEditor(null)}/>}
      <MealFlow
        visible={adding}
        meals={storage.meals}
        initialPhotoUri={recoveredPhotoUri}
        initialMeal={reviewingMeal}
        reuseMeal={reusingMeal}
        initialDate={entryDate}
        initialCategory={entryCategory}
        today={today}
        reminderTimes={preferences.reminderTimes}
        savedMeals={savedMealsOf(preferences)}
        onReuse={(meal) => { setReviewingMeal(null); setReusingMeal(meal); setRecoveredPhotoUri(null); setEntryDate(today); }}
        onClose={() => {
          setAdding(false);
          setRecoveredPhotoUri(null);
          setReviewingMeal(null);
          setReusingMeal(null);
          setEntryDate(undefined);
          setEntryCategory(undefined);
        }}
        onSave={async (meal) => {
          const saved = await storage.saveMeal(meal);
          setDiaryDate(saved.localDate);
          if (reviewingMeal) setReviewingMeal(saved);
          return saved;
        }}
        onDone={(saved) => {
          setAdding(false);
          setRecoveredPhotoUri(null);
          setSelectedMeal(null);
          setReviewingMeal(null);
          setReusingMeal(null);
          setEntryDate(undefined);
          setEntryCategory(undefined);
          if (saved) { setDiaryDate(saved.localDate); notify(saved.nutritionStatus === "pending" ? "Draft saved. Finish it from your meal log." : reviewingMeal ? "Meal updated." : "Meal saved."); }
          navigate("Diary");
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
        saved={Boolean(selectedMeal && isSavedMeal(preferences, selectedMeal))}
        onToggleSaved={async (meal) => {
          const saved = isSavedMeal(preferences, meal);
          try { await storage.savePreferences(toggleSavedMeal(preferences, meal)); notify(saved ? "Removed from saved meals." : "Saved. Find it under Add a meal > Saved meals."); }
          catch { notify("This meal couldn’t be saved. Please try again."); }
        }}
        onReuse={(meal) => {
          setSelectedMeal(null); setReviewingMeal(null); setReusingMeal(meal); setRecoveredPhotoUri(null); setEntryDate(today); setAdding(true);
        }}
      />

  {tab==="Today"&&!adding&&!goalEditor&&!storage.meals.length&&!preferences.welcomeDismissed&&<FirstUseTip bottom={Math.max(14,insets.bottom)+82} onLog={()=>beginMeal()} onDismiss={()=>{void storage.savePreferences({...preferences,welcomeDismissed:true}).catch(()=>notify("Could not save this choice. Try again."));}}/>}
  {Boolean(toast)&&<View accessibilityLiveRegion="polite" style={[s.toast,{bottom:Math.max(insets.bottom,14)+92}]}><AppIcon name="check" size={16} color={c.paper}/><Text style={s.toastText}>{toast}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={()=>setToast("")}><AppIcon name="close" size={16} color={c.paper}/></Pressable></View>}
 </View></TrackerContext.Provider>;
}
const s=StyleSheet.create({
 root:{flex:1,alignItems:"center"},layout:{flex:1,width:"100%",maxWidth:480,backgroundColor:c.background},loading:{flex:1,alignItems:"center",justifyContent:"center",padding:28,gap:18,backgroundColor:c.paper},
 header:{height:72,paddingHorizontal:20,paddingTop:12,paddingBottom:16,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12,borderBottomWidth:1,borderBottomColor:"transparent"},headerScrolled:{borderBottomColor:c.line},back:{width:40,height:40,marginLeft:-8,borderRadius:20,alignItems:"center",justifyContent:"center"},titleLockup:{flexDirection:"row",alignItems:"center",gap:10},title:{fontFamily:f.semibold,fontSize:22,lineHeight:28,letterSpacing:-0.4,color:c.ink},headerAction:{width:40,height:40,borderRadius:20,borderWidth:1,borderColor:c.line,alignItems:"center",justifyContent:"center"},
 streak:{height:40,minWidth:40,paddingHorizontal:13,borderRadius:20,borderWidth:1,borderColor:c.line,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4},streakCount:{fontFamily:f.semibold,fontSize:14,lineHeight:20,color:c.ink,fontVariant:["tabular-nums"]},content:{paddingBottom:28},
 toast:{position:"absolute",left:18,right:18,maxWidth:560,alignSelf:"center",backgroundColor:c.ink,padding:14,borderRadius:12,flexDirection:"row",alignItems:"center",gap:10},toastText:{flex:1,fontFamily:f.regular,fontSize:12,lineHeight:18,color:c.paper},periodRow:{minHeight:52,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderBottomWidth:1,borderBottomColor:c.line},
});
