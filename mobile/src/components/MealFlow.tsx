import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { MotionPressable as Pressable, MotionView, useAppReducedMotion } from "./Motion";
import { Camera, ImagePlus, Pencil, Plus, Search, Sparkles, Star, X } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { studioTheme, card, colors as c, fonts as f } from "../theme";
import { caps as studioCaps, title as studioTitle } from "../screens/studio/studioType";
import type { Meal } from "../data";
import { clockTime, dateLabel, dateObject, localDate, mealDateTime, savedMealTime, shiftDate } from "../dates";
import { analyzeMealPhoto, loadFoodCatalog, offlineFoodCatalog } from "../services/analysis";
import { foodForEditing, foodFromHistory, reviewedNutrition } from "../nutrition";
import type { AnalysisResponse, FoodRecord, ReviewedFood } from "../nutrition";
import { PhotoNutritionReview } from "./PhotoNutritionReview";
import { ReviewButton, ReviewField, ReviewHeader, u } from "./FoodReviewUI";
import { Chip, Segmented } from "./DesignSystem";
import { MealPicture } from "./FoodPicture";
import { MealDateTime } from "./MealDateTime";
import { FoodThumbnail } from "./FoodThumbnail";
import { DialogHost } from "./DialogHost";
import type { DialogHostHandle } from "./DialogHost";
import { mealForNow, mealKey, recentMeals, reusable, usualMeals, type MealType } from "../mealtime";
import { formatAmount, formatClock } from "../format";
import { LoadingDots } from "./Loading";
import type { ReminderTimes } from "../reminders";
export { MealDetail } from "./MealDetail";

type Props = { visible: boolean; onClose: () => void; onSave: (meal: Meal) => Promise<Meal>; onDone: (meal: Meal) => void; initialPhotoUri?: string | null; initialMeal?: Meal | null; reuseMeal?: Meal | null; initialDate?: string; meals: Meal[]; initialCategory?: MealType; today: string; reminderTimes: ReminderTimes; savedMeals: Meal[]; onReuse: (meal: Meal) => void };
type Stage = "choose" | "preview" | "review";
/** A meal named after its foods: "Banana", "Dal & rice", "Dal, rice & salad". */
export function mealNameFor(names: string[]): string {
  // Library names carry a description after a comma ("White rice, cooked"); the meal name uses the food itself.
  const list = names.map(name => name.split(",")[0].trim()).filter(Boolean);
  const text = list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " & " + list[list.length - 1];
  return text.length > 70 ? text.slice(0, 69).trimEnd() + "\u2026" : text;
}
type QuickMeal = { meal: Meal; note: string; saved: boolean };
/** The first five distinct meals, by name, in the order offered. */
function quickAdd(offers: QuickMeal[]): QuickMeal[] {
  return offers.filter((item, index) => offers.findIndex(other => mealKey(other.meal) === mealKey(item.meal)) === index).slice(0, 5);
}
export function MealFlow({ visible, ...props }: Props) {
  return visible ? <MealFlowSession key={(props.initialPhotoUri ?? "new") + (props.reuseMeal?.id ?? "")} {...props} /> : null;
}
function MealFlowSession({ onClose, onSave, onDone, initialPhotoUri, initialMeal, reuseMeal, initialDate, meals, initialCategory, today, reminderTimes, savedMeals, onReuse }: Omit<Props, "visible">) {
  const reducedMotion = useAppReducedMotion();
  const sourceMeal = initialMeal ?? reuseMeal;
  const sourceImage = sourceMeal?.image;
  const [stage, setStage] = useState<Stage>(initialMeal?.reviewDraft?.rows.length ? "review" : initialMeal || reuseMeal || initialPhotoUri ? "preview" : "choose");
  const [category, setCategory] = useState<string>(sourceMeal?.category ?? initialCategory ?? mealForNow(new Date(), reminderTimes)), [name, setName] = useState(sourceMeal?.name ?? "My meal");
  const usual = usualMeals(meals, category as MealType, today, 4);
  // Saved meals are copies, so they stay when the diary entry they came from is edited or removed.
  const saved = savedMeals.filter(reusable);
  const recent = recentMeals(meals, today, 4);
  const lastLogged = (meal: Meal) => meal.localDate === today ? "Today" : meal.localDate === shiftDate(today, -1) ? "Yesterday" : dateObject(meal.localDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  // Two lists: Recent (this meal type's usual meals, then the latest) and every saved meal.
  const recentList = quickAdd([
    ...usual.map(({ meal, count }) => ({ meal, note: "Usual " + category.toLowerCase() + " \u00b7 " + count + " times", saved: false })),
    ...recent.map(meal => ({ meal, note: meal.category + " \u00b7 " + lastLogged(meal), saved: false })),
  ]);
  const savedList = saved.map(meal => { const latest = recentMeals(meals.filter(entry => mealKey(entry) === mealKey(meal)), today, 1)[0]; return { meal, note: latest ? lastLogged(latest) : meal.category, saved: true }; });
  const [listTab, setListTab] = useState<"recent" | "saved">("recent");
  const shown = listTab === "saved" ? savedList : recentList;
  const openCustom = () => { setStartWithSearch(false); setOpenIngredients(true); setReviewKey(value => value + 1); setStage("review"); };
  const openManual = () => { setStartWithSearch(true); setOpenIngredients(false); setReviewKey(value => value + 1); setStage("review"); };
  const [mealDay, setMealDay] = useState(initialMeal?.localDate ?? initialDate ?? localDate());
  const [mealTime, setMealTime] = useState(initialMeal ? savedMealTime(initialMeal) : clockTime());
  const [detailsError, setDetailsError] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(initialPhotoUri ?? (sourceImage && typeof sourceImage === "object" && "uri" in sourceImage ? sourceImage.uri : null) ?? null);
  const [picking, setPicking] = useState(false), [photoError, setPhotoError] = useState(""), [canOpenSettings, setCanOpenSettings] = useState(false);
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null), [analysisError, setAnalysisError] = useState("");
  const [reviewedFoods, setReviewedFoods] = useState<ReviewedFood[]>(() => initialMeal?.reviewDraft ? JSON.parse(JSON.stringify(initialMeal.reviewDraft.rows)) as ReviewedFood[] : sourceMeal ? (sourceMeal.items ?? []).flatMap((_, index) => {
    const row = initialMeal ? foodForEditing(initialMeal, index) : foodFromHistory(sourceMeal, index); return row ? [row] : [];
  }) : []);
  const [manualCatalog, setManualCatalog] = useState<FoodRecord[]>(initialMeal?.reviewDraft?.catalog ?? []), [libraryUnavailable, setLibraryUnavailable] = useState(false), [libraryLoading, setLibraryLoading] = useState(false);
  const [startWithSearch, setStartWithSearch] = useState(false);
  const [openIngredients, setOpenIngredients] = useState(false), [reviewKey, setReviewKey] = useState(0);
  const [analyzing, setAnalyzing] = useState(false), [slow, setSlow] = useState(false);
  const pickerRequest = useRef(0), nativePickerBusy = useRef(false), saveStarted = useRef(false), analysisRequest = useRef(0);
  const analysisController = useRef<AbortController | null>(null), catalogController = useRef<AbortController | null>(null), reviewBack = useRef<(() => boolean) | null>(null);
  const dialogs = useRef<DialogHostHandle>(null);
  const { width } = useWindowDimensions(), insets = useSafeAreaInsets(), mobile = width < 600;
  const photo = photoUri ? { uri: photoUri } : undefined;
  const catalog = [...new Map([...offlineFoodCatalog, ...manualCatalog, ...(analysis?.catalog ?? [])].map(food => [food.id, food])).values()];
  const nutrition = reviewedNutrition(reviewedFoods, catalog);
  const editingCompleted = Boolean(initialMeal && initialMeal.nutritionStatus !== "pending");
  const legacyTotalsOnly = editingCompleted && !initialMeal?.items?.length;
  // Leaving keeps unsaved work as a draft in the meal log, so there is one save action, not two.
  const [startState] = useState(() => JSON.stringify([reviewedFoods, photoUri, name]));
  const changed = JSON.stringify([reviewedFoods, photoUri, name]) !== startState;
  const autoName = mealNameFor(reviewedFoods.map(row => row.name));
  const validDetails = () => {
    if (!name.trim()) { setDetailsError("Add a meal name."); return false; }
    if (!mealDateTime(mealDay, mealTime)) { setDetailsError("Enter a valid date (YYYY-MM-DD) and time (HH:mm, 24-hour)."); return false; }
    setDetailsError(""); return true;
  };
  useEffect(() => () => { pickerRequest.current++; analysisRequest.current++; analysisController.current?.abort(); catalogController.current?.abort(); }, []);
  useEffect(() => { if (!analyzing) return; const timer = setTimeout(() => setSlow(true), 10000); return () => clearTimeout(timer); }, [analyzing]);
  const cancelAnalysis = () => { analysisRequest.current++; analysisController.current?.abort(); setAnalyzing(false); setAnalysisError(""); setStage("preview"); };
  const applyPhoto = (uri: string) => {
    analysisRequest.current++; analysisController.current?.abort(); catalogController.current?.abort();
    setAnalyzing(false); setSlow(false); setAnalysis(null); setReviewedFoods([]); setAnalysisError(""); setOpenIngredients(false); setLibraryLoading(false);
    setPhotoUri(uri); setPhotoError(""); setCanOpenSettings(false); setStage("preview");
  };
  const analyzePhoto = async (uri = photoUri) => {
    if (!uri || analyzing || saving || !validDetails()) return;
    const request = ++analysisRequest.current, controller = new AbortController(); analysisController.current?.abort(); analysisController.current = controller;
    setAnalyzing(true); setSlow(false); setAnalysisError("");
    try {
      const result = await analyzeMealPhoto(uri, controller.signal);
      if (request !== analysisRequest.current) return;
      setAnalysis(result); setLibraryUnavailable(false); setOpenIngredients(false);
      setReviewedFoods(result.analysis.items.map(item => ({ ...item, grams: String(item.grams), origin: "photo", mode: item.recipe ? "recipe" : item.foodId ? "catalog" : "unresolved" })));
      setStartWithSearch(false); setName(previous => previous === "My meal" ? result.analysis.mealName : previous); setStage("review");
    } catch (error) { if (request === analysisRequest.current) setAnalysisError(error instanceof Error ? error.message : "Photo analysis could not finish."); }
    finally { if (request === analysisRequest.current) setAnalyzing(false); }
  };
  const exit = () => {
    if (saving || analyzing) return;
    const keep = !editingCompleted && changed && (reviewedFoods.length > 0 || Boolean(photoUri));
    if (keep && nutrition.valid) { void save(true); return; }
    onClose();
  };
  const refreshCatalog = () => {
    catalogController.current?.abort(); const controller = new AbortController(); catalogController.current = controller; setLibraryLoading(true); setLibraryUnavailable(false);
    void loadFoodCatalog(controller.signal).then(foods => { if (!controller.signal.aborted) setManualCatalog(foods); }).catch(() => { if (!controller.signal.aborted) setLibraryUnavailable(true); }).finally(() => { if (!controller.signal.aborted) setLibraryLoading(false); });
  };
  const enterManually = () => { if (!validDetails()) return; setAnalysisError(""); setOpenIngredients(!reviewedFoods.length); setReviewKey(previous => previous + 1); setStage("review"); };
  const pickPhoto = async (source: "camera" | "library") => {
    if (nativePickerBusy.current || saving) return;
    const request = ++pickerRequest.current; setPhotoError(""); setCanOpenSettings(false);
    // Browser choosers must open directly from the user's press event.
    if (Platform.OS !== "web") { nativePickerBusy.current = true; setPicking(true); }
    try {
      if (source === "camera" && Platform.OS !== "web") {
        const permission = await ImagePicker.requestCameraPermissionsAsync(); if (request !== pickerRequest.current) return;
        if (!permission.granted) { setPhotoError(permission.canAskAgain ? "Allow camera access to take a photo, or choose one from your gallery." : "Camera access is off. Enable it in Settings, or choose a photo."); setCanOpenSettings(!permission.canAskAgain); return; }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: false, quality: 0.85, exif: false, base64: false };
      const result = await (source === "camera" ? ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.back }) : ImagePicker.launchImageLibraryAsync(options));
      if (request !== pickerRequest.current || result.canceled) return;
      const asset = result.assets[0]; if (!asset?.uri || (asset.type && asset.type !== "image")) { setPhotoError("Please choose a still photo of your meal."); return; }
      applyPhoto(asset.uri);
      // A new meal's photo is analyzed straight away; meal type and time stay editable while it runs.
      if (!initialMeal) void analyzePhoto(asset.uri);
    } catch { if (request === pickerRequest.current) setPhotoError(source === "camera" ? "The camera couldn’t open. Try again or choose a photo." : "That photo couldn’t be opened. Please choose another image."); }
    finally { if (request === pickerRequest.current) { nativePickerBusy.current = false; setPicking(false); } }
  };
  const save = async (pending: boolean) => {
    if (analyzing || saving || saveStarted.current || !nutrition.valid || (!pending && !nutrition.complete && !legacyTotalsOnly) || !validDetails()) return;
    saveStarted.current = true; setSaving(true); setSaveError("");
    const date = mealDateTime(mealDay, mealTime)!, identity = initialMeal, preserveTotals = legacyTotalsOnly && !reviewedFoods.length;
    const complete = !pending && (nutrition.complete || preserveTotals);
    const unchangedTime = identity?.localDate === mealDay && savedMealTime(identity) === mealTime;
    const entirelyManual = complete && nutrition.manualCount === reviewedFoods.length;
    const meal: Meal = {
      ...(complete ? preserveTotals ? { calories: initialMeal!.calories, protein: initialMeal!.protein, carbs: initialMeal!.carbs, fat: initialMeal!.fat, fiber: initialMeal!.fiber } : nutrition.totals : { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }), id: identity?.id ?? `meal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      name: name.trim() === "My meal" && autoName ? autoName : name.trim(), category, image: photo, entryMethod: photo ? "photo" : "manual", nutritionStatus: complete ? preserveTotals ? initialMeal!.nutritionStatus : entirelyManual ? "manual" : "estimated" : "pending",
      time: unchangedTime ? identity!.time : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), time24: mealTime, loggedAt: unchangedTime ? identity!.loggedAt : date.toISOString(), localDate: mealDay,
      items: preserveTotals ? initialMeal!.items : nutrition.items, reviewDraft: !complete && reviewedFoods.length ? { rows: reviewedFoods, catalog } : undefined, fiberCoverage: preserveTotals ? initialMeal!.fiberCoverage : nutrition.fiberCoverage,
      analysis: analysis ? { provider: "gemini", model: analysis.analysis.model, analyzedAt: analysis.analysis.analyzedAt, catalogVersion: analysis.analysis.catalogVersion, notes: analysis.analysis.notes, schemaVersion: analysis.analysis.schemaVersion, promptVersion: analysis.analysis.promptVersion } : sourceMeal?.analysis,
      description: complete ? entirelyManual ? "Meal logged with nutrition values you entered." : "Reviewed nutrition estimate with editable foods and portions." : "Meal draft saved in Nutri Buddy. Continue editing to finish the nutrition.",
    };
    try { const saved = await onSave(meal); const image = saved.image; if (image && typeof image === "object" && "uri" in image && image.uri) setPhotoUri(image.uri); onDone(saved); }
    catch { setSaveError("Your meal couldn’t be saved. Please try again. Your changes are still here."); }
    finally { saveStarted.current = false; setSaving(false); }
  };
  const back = () => {
    if (saving) return;
    if (analyzing) { cancelAnalysis(); return; }
    if (stage === "review") { if (!reviewBack.current?.()) { setOpenIngredients(false); setStage("preview"); } }
    else if (stage === "choose") { if (photoUri) setStage("preview"); else onClose(); }
    else if (initialMeal) onClose(); else setStage("choose");
  };
  const draft = editingCompleted ? <Pressable accessibilityRole="button" accessibilityLabel="Cancel meal editing" disabled={saving} onPress={onClose} style={u.headerAction}><Text style={u.headerActionText}>Cancel</Text></Pressable>
    : <Pressable accessibilityRole="button" accessibilityLabel="Close and keep draft" accessibilityHint="Your meal is kept as a draft in the meal log" disabled={saving} onPress={exit} style={u.iconButton}><X strokeWidth={1.5} size={21} color={c.ink} /></Pressable>;
  const typeChips = <View style={s.categories}>{["Breakfast", "Lunch", "Snack", "Dinner"].map(value => <View key={value} style={{ flexGrow: 1, flexShrink: 0 }}><Chip title={value} label={`Meal category ${value}`} selected={value === category} disabled={saving} onPress={() => setCategory(value)} /></View>)}</View>;
  return <Modal visible transparent animationType={reducedMotion ? "none" : "fade"} statusBarTranslucent accessibilityViewIsModal onRequestClose={() => { if (!dialogs.current?.dismiss()) back(); }}><DialogHost ref={dialogs}>
    <View style={[s.backdrop, mobile && { padding: 0, justifyContent: stage === "choose" ? "flex-end" : "center" }]}>
      {stage === "choose" && <Pressable accessibilityRole="button" accessibilityLabel="Close add meal" onPress={back} style={StyleSheet.absoluteFill} />}
      <MotionView style={[s.sheet, stage !== "choose" && s.fullSheet, mobile && (stage === "choose" ? s.mobileMenu : s.mobileSheet)]}>
        {stage === "choose" ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.menu, { paddingBottom: Math.max(24, insets.bottom + 14) }]}>
          <View style={s.handle} />
          <View style={u.between}><Text accessibilityRole="header" style={s.menuTitle}>{"Add " + category.toLowerCase()}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close add meal menu" onPress={back} style={u.iconButton}><X strokeWidth={1.5} size={20} color={c.ink} /></Pressable></View>
          {/* Two groups: log from a photo, or find something to log. Manual entry closes the list. */}
          <Text style={s.groupLabel}>Log with a photo</Text>
          <View style={s.tiles}>
            <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" disabled={picking} onPress={() => void pickPhoto("camera")} style={({ pressed }) => [s.tile, pressed && { borderColor: c.ink }, picking && { opacity: 0.5 }]}><View style={s.tileIcon}><Camera strokeWidth={1.6} size={20} color={c.ink} /></View><Text style={s.tileText}>Take photo</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose a photo" disabled={picking} onPress={() => void pickPhoto("library")} style={({ pressed }) => [s.tile, pressed && { borderColor: c.ink }, picking && { opacity: 0.5 }]}><View style={s.tileIcon}><ImagePlus strokeWidth={1.6} size={20} color={c.ink} /></View><Text style={s.tileText}>Upload photo</Text></Pressable>
          </View>
          <Text style={[s.groupLabel, { marginTop: 24 }]}>Find a food or meal</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Search foods and meals" disabled={picking} onPress={openManual} style={({ pressed }) => [s.search, pressed && { borderColor: c.ink }]}>
            <Search strokeWidth={1.5} size={19} color={c.secondary} /><Text numberOfLines={1} style={s.searchText}>Search foods and meals</Text>
          </Pressable>
          <View style={{ marginTop: 12, marginBottom: 6 }}><Segmented options={[["recent", "Recent"], ["saved", savedList.length ? "Saved \u00b7 " + savedList.length : "Saved"]] as const} value={listTab} onChange={setListTab} label={title => title.split(" ")[0] + " meals"} /></View>
          {shown.length ? <View>{shown.map(({ meal, note, saved: starred }) => <Pressable key={meal.id} accessibilityRole="button" accessibilityLabel={"Log " + meal.name + " again"} disabled={picking} onPress={() => onReuse(meal)} style={({ pressed }) => [s.quickRow, pressed && { backgroundColor: c.subtle }]}>
            <MealPicture meal={meal} size={52} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text numberOfLines={1} style={s.cardTitle}>{meal.name}</Text><View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>{starred && <Star strokeWidth={1.5} size={12} color={c.ink} fill={c.ink} />}<Text numberOfLines={1} style={[s.cardNote, { flexShrink: 1 }]}>{formatAmount(meal.calories)} kcal · {starred ? "Saved \u00b7 " : ""}{note}</Text></View></View>
            <View style={s.cardAdd}><Plus strokeWidth={1.8} size={18} color={c.ink} /></View>
          </Pressable>)}</View> : <Text style={s.emptyList}>{listTab === "saved" ? "Open a meal in your meal log and tap Save meal to keep it here." : "Meals you log will show up here, ready to log again in one tap."}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Enter manually" disabled={picking} onPress={openCustom} style={s.manualLink}><Pencil strokeWidth={1.6} size={15} color={c.ink} /><Text style={s.manualLinkText}>Not listed? Enter nutrition manually</Text></Pressable>
          {picking && <View style={{ marginTop: 16 }}><LoadingDots label="Opening your photos" /></View>}
          {Boolean(photoError) && <View style={s.errorBox}><Text accessibilityRole="alert" style={u.error}>{photoError}</Text>{canOpenSettings && <ReviewButton title="Open settings" secondary onPress={() => { void Linking.openSettings().catch(() => setPhotoError("Open your phone’s Settings and allow camera access for Nutri Buddy.")); }} />}</View>}
        </ScrollView> : <KeyboardAvoidingView style={[u.page, { paddingTop: mobile ? insets.top : 0, paddingBottom: mobile ? insets.bottom : 0 }]} behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}>
          {analyzing ? <><ReviewHeader title="Meal analysis" action={<Pressable accessibilityRole="button" accessibilityLabel="Cancel analysis" onPress={cancelAnalysis} style={u.headerAction}><Text style={u.headerActionText}>Cancel</Text></Pressable>} /><View style={s.waiting} accessibilityRole="status" accessibilityLiveRegion="polite">
            <View style={s.loadingPhoto}><Image source={photo} style={s.loadingImage} accessibilityLabel="Meal photo being analyzed" /><View style={s.spinner}><ActivityIndicator size="large" color={c.ink} accessibilityLabel="Analysis in progress" /></View></View><Text accessibilityRole="header" style={s.statusTitle}>{slow ? "Taking a little longer" : "Analyzing your meal"}</Text><Text style={s.statusCopy}>{slow ? "Your photo is still being analyzed." : "Finding foods and estimating nutrition."}</Text><Text style={s.waitHint}>{slow ? "You can cancel and try again." : "This may take a moment."}</Text>
            <View style={s.waitingDetails}>{typeChips}<MealDateTime date={mealDay} time={mealTime} onDate={setMealDay} onTime={setMealTime} /></View>
          </View></> : stage === "review" ? <PhotoNutritionReview key={reviewKey} catalog={catalog} rows={reviewedFoods} onChange={setReviewedFoods} disabled={saving} photo={photo} meals={meals} currentMealId={initialMeal?.id} name={name} category={category}
            onBack={() => { setOpenIngredients(false); setStage("preview"); }} onSave={value => { void save(value); }} saveError={saveError} libraryUnavailable={libraryUnavailable} libraryLoading={libraryLoading} onRequestCatalog={refreshCatalog} initialPicker={startWithSearch && !reviewedFoods.length} details={<View style={{ paddingHorizontal: 20, paddingBottom: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}><Text style={[u.small, {flex:1}]}>{category} · {mealDay === localDate() ? "Today" : dateLabel(mealDay)} · {formatClock(mealTime)}</Text><Pressable accessibilityRole="button" accessibilityLabel="Edit meal details" disabled={saving} onPress={() => setStage("preview")} style={u.headerAction}><Text style={u.headerActionText}>Edit</Text></Pressable></View>} initialOpenIngredients={openIngredients} backHandlerRef={reviewBack} editingCompleted={editingCompleted} onCancel={onClose} autoName={autoName} onNameChange={setName} onExit={exit} />
            : <><ReviewHeader title={editingCompleted ? "Edit meal" : photo ? "Meal photo" : "Meal details"} onBack={back} action={draft} />{analysisError ? <View style={s.failure}><FoodThumbnail image={photo} name={name} size={145} /><Text accessibilityRole="alert" style={s.statusTitle}>Couldn’t analyze this photo</Text><Text style={s.statusCopy}>{analysisError}</Text><View style={{ gap: 10, alignSelf: "stretch", marginTop: 12 }}><ReviewButton title="Try again" disabled={saving} onPress={() => { void analyzePhoto(); }} /><ReviewButton title="Log manually" secondary disabled={saving} onPress={enterManually} icon={<Pencil strokeWidth={1.5} size={17} color={c.ink} />} /></View>{Boolean(saveError) && <Text accessibilityRole="alert" style={u.error}>{saveError}</Text>}</View> : <>
              <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.preview}>
                {photo && <View style={s.previewPhoto}><Image source={photo} resizeMode="cover" accessibilityLabel="Your selected meal photo" style={StyleSheet.absoluteFill} /><Pressable accessibilityRole="button" accessibilityLabel="Change meal photo" disabled={saving} onPress={() => setStage("choose")} style={s.changePhoto}><ImagePlus strokeWidth={1.5} size={13} color="#686868" /><Text style={s.changeText}>Change</Text></Pressable></View>}
                <ReviewField label="Meal name" value={name} onChange={setName} placeholder="e.g. My lunch" maxLength={70} /><View style={{ gap: 8 }}><Text style={u.label}>Meal type</Text>{typeChips}</View>
                <MealDateTime date={mealDay} time={mealTime} onDate={setMealDay} onTime={setMealTime} />
                <Text style={s.previewCopy}>{editingCompleted || reuseMeal ? "Check the meal details and review its foods before saving." : photo ? "Get a nutrition estimate, then check the portions." : "Enter your foods and nutrition. A photo is optional."}</Text>
              </ScrollView><View style={s.previewFooter}>{Boolean(detailsError || saveError) && <Text accessibilityRole="alert" style={u.error}>{detailsError || saveError}</Text>}
                {legacyTotalsOnly && !reviewedFoods.length ? <ReviewButton title="Save changes" disabled={saving} onPress={() => { void save(false); }} /> : photo && !reviewedFoods.length ? <><ReviewButton title="Analyze meal" disabled={saving} onPress={() => { void analyzePhoto(); }} icon={<Sparkles strokeWidth={1.5} size={17} color={c.ink} />} /><ReviewButton title="Log manually" secondary disabled={saving} onPress={enterManually} icon={<Pencil strokeWidth={1.5} size={17} color={c.ink} />} /></> : <ReviewButton title={reviewedFoods.length ? "Review nutrition" : "Add food"} disabled={saving} onPress={enterManually} icon={<Pencil strokeWidth={1.5} size={17} color={c.ink} />} />}
              </View>
            </>}</>}
        </KeyboardAvoidingView>}
      </MotionView>
    </View>
  </DialogHost></Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#18181877", padding: 28, alignItems: "center", justifyContent: "center" }, sheet: { width: "100%", maxWidth: 480, maxHeight: "94%", borderRadius: 22, backgroundColor: c.paper, overflow: "hidden" }, fullSheet: { height: "94%", maxHeight: 920 }, mobileSheet: { height: "100%", maxHeight: "100%", borderRadius: 0 }, mobileMenu: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  menu: { paddingHorizontal: 20, paddingTop: 12 }, captureActions: { gap: 0, marginTop: 8 }, menuSection: { fontFamily: f.semibold, fontSize: 16, lineHeight: 22, color: c.ink, marginTop: 24, marginBottom: 12 },
 search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.subtle },
 photoButton: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, alignItems: "center", justifyContent: "center" },
 quickList: { borderWidth: 1, borderColor: c.line, borderRadius: 16, paddingHorizontal: 12 },
 quickRow: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 72, paddingVertical: 10, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 14, ...(studioTheme ? { marginHorizontal: 0, marginBottom: 8, paddingRight: 12, backgroundColor: c.paper, borderRadius: 16, ...card } : {}) },
 waitingDetails: { alignSelf: "stretch", gap: 12, marginTop: 20 },
 searchText: { fontFamily: f.regular, fontSize: 15, color: c.secondary, flex: 1 },
 tiles: { flexDirection: "row", gap: 10, marginTop: 10 },
 tile: { flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, ...(studioTheme ? { borderWidth: 0, borderRadius: 16, minHeight: 64, ...card } : {}) },
 groupLabel: { fontFamily: f.medium, fontSize: 13, lineHeight: 18, color: c.secondary, marginTop: 16, marginBottom: 8, ...(studioTheme ? studioCaps : {}) },
 manualLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 48, marginTop: 8 }, manualLinkText: { fontFamily: f.medium, fontSize: 14, color: c.ink, textDecorationLine: "underline" },
 tileMain: { backgroundColor: c.accentSoft, borderColor: c.accentTint },
 tileIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
 tileText: { flexShrink: 1, fontFamily: f.semibold, fontSize: 14, lineHeight: 19, color: c.ink },
 tabs: { flexDirection: "row", backgroundColor: c.subtle, borderRadius: 12, padding: 4, gap: 4 },
 tab: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: "center", justifyContent: "center" }, tabOn: { backgroundColor: c.paper, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
 tabText: { fontFamily: f.regular, fontSize: 14, color: c.secondary }, tabTextOn: { fontFamily: f.semibold, color: c.ink },
 cards: { gap: 10, marginTop: 12 },
 monogram: { width: 52, height: 52, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" }, monogramText: { fontFamily: f.semibold, fontSize: 20, color: c.ink },
 card: { flexDirection: "row", alignItems: "center", gap: 14, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
 cardTitle: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink }, cardKcal: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.ink }, cardNote: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary },
 cardAdd: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
 emptyList: { fontFamily: f.regular, fontSize: 13, lineHeight: 19, color: c.secondary, textAlign: "center", paddingVertical: 20, paddingHorizontal: 12 },
 handle: { alignSelf: "center", height: 4, width: 32, borderRadius: 4, backgroundColor: "#D9D9D9", marginBottom: 18 }, menuTitle: { fontFamily: f.semibold, fontSize: 23, color: c.ink, letterSpacing: -0.5, ...(studioTheme ? studioTitle : {}) }, captureAction: { flexDirection: "row", alignItems: "center", minHeight: 86, gap: 14, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.paper }, cameraAction: { backgroundColor: "#FFFFFF", borderColor: "#E8E8E5" }, captureIcon: { width: 32, height: 40, alignItems: "center", justifyContent: "center" }, captureTitle: { fontFamily: f.semibold, fontSize: 15, lineHeight: 22, color: c.ink }, captureHint: { fontFamily: f.regular, fontSize: 12, color: "#686868" }, errorBox: { borderRadius: 9, backgroundColor: "#FFFFFF", padding: 13, gap: 12, marginTop: 15 },
  preview: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 25, gap: 21 }, previewPhoto: { width: "100%", height: 240, borderRadius: 14, overflow: "hidden", backgroundColor: c.subtle }, changePhoto: { position: "absolute", right: 10, top: 10, minHeight: 36, paddingHorizontal: 10, borderRadius: 7, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "#FFFFFFE8", borderWidth: 1, borderColor: "#FFF0E6" }, changeText: { fontFamily: f.regular, fontSize: 12, color: "#686868" }, photoLabel: { position: "absolute", bottom: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "#FFFEF5EE", borderRadius: 6, paddingHorizontal: 9, paddingVertical: 7 }, categories: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, category: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderColor: "#FFF0E6", borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 }, activeCategory: { backgroundColor: "#FFF0E6", borderColor: "#E8E8E5" }, categoryText: { fontFamily: f.regular, fontSize: 12, color: "#686868" }, previewCopy: { fontFamily: f.regular, fontSize: 12, lineHeight: 19, textAlign: "center", color: "#686868" }, previewFooter: { borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, gap: 12 }, manual: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }, manualText: { fontFamily: f.regular, fontSize: 12, color: c.ink },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingBottom: 70 }, loadingPhoto: { width: 194, height: 194, padding: 8, borderRadius: 26, backgroundColor: "#FFF0E6", marginBottom: 52 }, loadingImage: { width: "100%", height: "100%", borderRadius: 19 }, spinner: { position: "absolute", bottom: -23, alignSelf: "center", width: 62, height: 62, borderRadius: 32, backgroundColor: c.paper, borderWidth: 1, borderColor: "#FFF0E6", alignItems: "center", justifyContent: "center" }, statusTitle: { fontFamily: f.semibold, fontSize: 23, lineHeight: 31, color: c.ink, textAlign: "center", letterSpacing: -0.5 }, statusCopy: { fontFamily: f.regular, fontSize: 13, lineHeight: 21, textAlign: "center", color: "#686868", marginTop: 13 }, waitHint: { fontFamily: f.regular, fontSize: 12, color: "#686868", marginTop: 27 }, failure: { flex: 1, padding: 25, alignItems: "center", justifyContent: "center", gap: 12, paddingBottom: 65 },
});
