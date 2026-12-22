import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Bookmark, Camera, Check, ChevronRight, ImagePlus, Pencil, Sparkles, X } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors as c, fonts as f } from "../theme";
import type { Meal } from "../data";
import { clockTime, dateLabel, localDate, mealDateTime, savedMealTime } from "../dates";
import { analyzeMealPhoto, loadFoodCatalog, offlineFoodCatalog } from "../services/analysis";
import { foodForEditing, foodFromHistory, reviewedNutrition } from "../nutrition";
import type { AnalysisResponse, FoodRecord, ReviewedFood } from "../nutrition";
import { PhotoNutritionReview } from "./PhotoNutritionReview";
import { DraftAction, ReviewButton, ReviewField, ReviewHeader, u } from "./FoodReviewUI";
import { FoodThumbnail } from "./FoodThumbnail";
import { DialogHost } from "./DialogHost";
import type { DialogHostHandle } from "./DialogHost";
export { MealDetail } from "./MealDetail";

type Props = { visible: boolean; onClose: () => void; onSave: (meal: Meal) => Promise<Meal>; onDone: () => void; initialPhotoUri?: string | null; initialMeal?: Meal | null; reuseMeal?: Meal | null; initialDate?: string; meals: Meal[] };
type Stage = "choose" | "preview" | "review" | "saved";
export function MealFlow({ visible, ...props }: Props) {
  return visible ? <MealFlowSession key={props.initialPhotoUri ?? "new"} {...props} /> : null;
}
function MealFlowSession({ onClose, onSave, onDone, initialPhotoUri, initialMeal, reuseMeal, initialDate, meals }: Omit<Props, "visible">) {
  const sourceMeal = initialMeal ?? reuseMeal;
  const sourceImage = sourceMeal?.image;
  const [stage, setStage] = useState<Stage>(initialMeal?.reviewDraft?.rows.length ? "review" : initialMeal || reuseMeal || initialPhotoUri ? "preview" : "choose");
  const [category, setCategory] = useState(sourceMeal?.category ?? "Lunch"), [name, setName] = useState(sourceMeal?.name ?? "My meal");
  const [mealDay, setMealDay] = useState(initialMeal?.localDate ?? initialDate ?? localDate());
  const [mealTime, setMealTime] = useState(initialMeal ? savedMealTime(initialMeal) : clockTime());
  const [detailsError, setDetailsError] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(initialPhotoUri ?? (sourceImage && typeof sourceImage === "object" && "uri" in sourceImage ? sourceImage.uri : null) ?? null), [savedMeal, setSavedMeal] = useState<Meal | null>(null);
  const [picking, setPicking] = useState(false), [photoError, setPhotoError] = useState(""), [canOpenSettings, setCanOpenSettings] = useState(false);
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null), [analysisError, setAnalysisError] = useState("");
  const [reviewedFoods, setReviewedFoods] = useState<ReviewedFood[]>(() => initialMeal?.reviewDraft ? JSON.parse(JSON.stringify(initialMeal.reviewDraft.rows)) as ReviewedFood[] : sourceMeal ? (sourceMeal.items ?? []).flatMap((_, index) => {
    const row = initialMeal ? foodForEditing(initialMeal, index) : foodFromHistory(sourceMeal, index); return row ? [row] : [];
  }) : []);
  const [manualCatalog, setManualCatalog] = useState<FoodRecord[]>(initialMeal?.reviewDraft?.catalog ?? []), [libraryUnavailable, setLibraryUnavailable] = useState(false), [libraryLoading, setLibraryLoading] = useState(false);
  const [openIngredients, setOpenIngredients] = useState(false), [reviewKey, setReviewKey] = useState(0);
  const [analyzing, setAnalyzing] = useState(false), [slow, setSlow] = useState(false);
  const pickerRequest = useRef(0), nativePickerBusy = useRef(false), saveStarted = useRef(false), analysisRequest = useRef(0);
  const analysisController = useRef<AbortController | null>(null), catalogController = useRef<AbortController | null>(null), reviewBack = useRef<(() => boolean) | null>(null);
  const savedFrom = useRef<Stage>("preview");
  const dialogs = useRef<DialogHostHandle>(null);
  const { width } = useWindowDimensions(), insets = useSafeAreaInsets(), mobile = width < 600;
  const photo = photoUri ? { uri: photoUri } : undefined;
  const catalog = [...new Map([...offlineFoodCatalog, ...manualCatalog, ...(analysis?.catalog ?? [])].map(food => [food.id, food])).values()];
  const nutrition = reviewedNutrition(reviewedFoods, catalog);
  const editingCompleted = Boolean(initialMeal && initialMeal.nutritionStatus !== "pending");
  const legacyTotalsOnly = editingCompleted && !initialMeal?.items?.length;
  const validDetails = () => {
    if (!name.trim()) { setDetailsError("Add a meal name."); return false; }
    if (!mealDateTime(mealDay, mealTime)) { setDetailsError("Enter a valid date (YYYY-MM-DD) and time (HH:mm, 24-hour)."); return false; }
    setDetailsError(""); return true;
  };
  useEffect(() => () => { pickerRequest.current++; analysisRequest.current++; analysisController.current?.abort(); catalogController.current?.abort(); }, []);
  useEffect(() => { if (!analyzing) return; const timer = setTimeout(() => setSlow(true), 10000); return () => clearTimeout(timer); }, [analyzing]);
  const cancelAnalysis = () => { analysisRequest.current++; analysisController.current?.abort(); setAnalyzing(false); setAnalysisError(""); setStage("preview"); };
  const applyPhoto = useCallback((uri: string) => {
    analysisRequest.current++; analysisController.current?.abort(); catalogController.current?.abort();
    setAnalyzing(false); setSlow(false); setAnalysis(null); setReviewedFoods([]); setAnalysisError(""); setOpenIngredients(false); setLibraryLoading(false);
    setPhotoUri(uri); setPhotoError(""); setCanOpenSettings(false); setStage("preview");
  }, []);
  const analyzePhoto = async () => {
    if (!photoUri || analyzing || saving || !validDetails()) return;
    const request = ++analysisRequest.current, controller = new AbortController(); analysisController.current?.abort(); analysisController.current = controller;
    setAnalyzing(true); setSlow(false); setAnalysisError("");
    try {
      const result = await analyzeMealPhoto(photoUri, controller.signal);
      if (request !== analysisRequest.current) return;
      setAnalysis(result); setLibraryUnavailable(false); setOpenIngredients(false);
      setReviewedFoods(result.analysis.items.map(item => ({ ...item, grams: String(item.grams), origin: "photo", mode: item.recipe ? "recipe" : item.foodId ? "catalog" : "unresolved" })));
      setName(previous => previous === "My meal" ? result.analysis.mealName : previous); setStage("review");
    } catch (error) { if (request === analysisRequest.current) setAnalysisError(error instanceof Error ? error.message : "Photo analysis could not finish."); }
    finally { if (request === analysisRequest.current) setAnalyzing(false); }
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
    } catch { if (request === pickerRequest.current) setPhotoError(source === "camera" ? "The camera couldn’t open. Try again or choose a photo." : "That photo couldn’t be opened. Please choose another image."); }
    finally { if (request === pickerRequest.current) { nativePickerBusy.current = false; setPicking(false); } }
  };
  const save = async (pending: boolean) => {
    if (analyzing || saving || saveStarted.current || !nutrition.valid || (!pending && !nutrition.complete && !legacyTotalsOnly) || !validDetails()) return;
    saveStarted.current = true; setSaving(true); setSaveError(""); savedFrom.current = stage;
    const date = mealDateTime(mealDay, mealTime)!, identity = initialMeal ?? savedMeal, preserveTotals = legacyTotalsOnly && !reviewedFoods.length;
    const complete = !pending && (nutrition.complete || preserveTotals);
    const unchangedTime = identity?.localDate === mealDay && savedMealTime(identity) === mealTime;
    const entirelyManual = complete && nutrition.manualCount === reviewedFoods.length;
    const meal: Meal = {
      ...(complete ? preserveTotals ? { calories: initialMeal!.calories, protein: initialMeal!.protein, carbs: initialMeal!.carbs, fat: initialMeal!.fat, fiber: initialMeal!.fiber } : nutrition.totals : { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }), id: identity?.id ?? `meal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      name: name.trim(), category, image: photo, entryMethod: photo ? "photo" : "manual", nutritionStatus: complete ? preserveTotals ? initialMeal!.nutritionStatus : entirelyManual ? "manual" : "estimated" : "pending",
      time: unchangedTime ? identity!.time : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), time24: mealTime, loggedAt: unchangedTime ? identity!.loggedAt : date.toISOString(), localDate: mealDay,
      items: preserveTotals ? initialMeal!.items : nutrition.items, reviewDraft: !complete && reviewedFoods.length ? { rows: reviewedFoods, catalog } : undefined, fiberCoverage: preserveTotals ? initialMeal!.fiberCoverage : nutrition.fiberCoverage,
      analysis: analysis ? { provider: "gemini", model: analysis.analysis.model, analyzedAt: analysis.analysis.analyzedAt, catalogVersion: analysis.analysis.catalogVersion, notes: analysis.analysis.notes, schemaVersion: analysis.analysis.schemaVersion, promptVersion: analysis.analysis.promptVersion } : sourceMeal?.analysis,
      description: complete ? entirelyManual ? "Meal logged with nutrition values you entered." : "Reviewed nutrition estimate with editable foods and portions." : "Meal draft saved in Nutri Buddy. Continue editing to finish the nutrition.",
    };
    try { const saved = await onSave(meal); setSavedMeal(saved); const image = saved.image; if (image && typeof image === "object" && "uri" in image && image.uri) setPhotoUri(image.uri); setStage("saved"); }
    catch { setSaveError("Your meal couldn’t be saved. Please try again. Your changes are still here."); }
    finally { saveStarted.current = false; setSaving(false); }
  };
  const back = () => {
    if (saving) return;
    if (analyzing) { cancelAnalysis(); return; }
    if (stage === "review") { if (!reviewBack.current?.()) { setOpenIngredients(false); setStage("preview"); } }
    else if (stage === "choose") { if (photoUri) setStage("preview"); else onClose(); }
    else if (stage === "saved") onDone(); else if (initialMeal) onClose(); else setStage("choose");
  };
  const draft = editingCompleted ? <Pressable accessibilityRole="button" accessibilityLabel="Cancel meal editing" disabled={saving} onPress={onClose} style={u.headerAction}><Text style={u.headerActionText}>Cancel</Text></Pressable> : <DraftAction disabled={saving || !nutrition.valid} onPress={() => { void save(true); }} />;
  const pending = savedMeal?.nutritionStatus === "pending";
  return <Modal visible transparent animationType="fade" statusBarTranslucent accessibilityViewIsModal onRequestClose={() => { if (!dialogs.current?.dismiss()) back(); }}><DialogHost ref={dialogs}>
    <View style={[s.backdrop, mobile && { padding: 0, justifyContent: stage === "choose" ? "flex-end" : "center" }]}>
      {stage === "choose" && <Pressable accessibilityRole="button" accessibilityLabel="Close add meal" onPress={back} style={StyleSheet.absoluteFill} />}
      <View style={[s.sheet, stage !== "choose" && s.fullSheet, mobile && (stage === "choose" ? s.mobileMenu : s.mobileSheet)]}>
        {stage === "choose" ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.menu, { paddingBottom: Math.max(24, insets.bottom + 14) }]}>
          <View style={s.handle} /><View style={u.between}><Text accessibilityRole="header" style={s.menuTitle}>Add a meal</Text><Pressable accessibilityRole="button" accessibilityLabel="Close add meal menu" onPress={back} style={u.iconButton}><X size={20} color={c.ink} /></Pressable></View>
          <Text style={u.small}>Take a photo, choose one, or log without a photo.</Text>
          <View style={{ gap: 10, marginTop: 20 }}>{([ ["camera", "Take photo", "Use your camera"], ["library", "Choose photo", "From your gallery"] ] as const).map(([source, title, hint]) => <Pressable key={source} accessibilityRole="button" accessibilityLabel={title} disabled={picking} onPress={() => { void pickPhoto(source); }} style={[s.captureAction, source === "camera" && s.cameraAction, picking && { opacity: 0.5 }]}>
            <View style={[s.captureIcon, source === "camera" && { backgroundColor: "#E3EFDA" }]}>{source === "camera" ? <Camera size={22} color="#47713E" /> : <ImagePlus size={22} color="#688263" />}</View><View style={{ flex: 1, gap: 5 }}><Text style={s.captureTitle}>{title}</Text><Text style={s.captureHint}>{hint}</Text></View><ChevronRight size={17} color="#64825D" />
          </Pressable>)}</View>
          <ReviewButton title="Log manually" secondary disabled={picking} onPress={() => { setStage("preview"); }} icon={<Pencil size={17} color={c.accent} />} />
          {picking && <ActivityIndicator color={c.accent} style={{ marginTop: 16 }} />}
          {Boolean(photoError) && <View style={s.errorBox}><Text accessibilityRole="alert" style={u.error}>{photoError}</Text>{canOpenSettings && <ReviewButton title="Open settings" secondary onPress={() => { void Linking.openSettings().catch(() => setPhotoError("Open your phone’s Settings and allow camera access for Nutri Buddy.")); }} />}</View>}
        </ScrollView> : <KeyboardAvoidingView style={[u.page, { paddingTop: mobile ? insets.top : 0, paddingBottom: mobile ? insets.bottom : 0 }]} behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}>
          {analyzing ? <><ReviewHeader title="Meal analysis" action={<Pressable accessibilityRole="button" accessibilityLabel="Cancel analysis" onPress={cancelAnalysis} style={u.headerAction}><Text style={u.headerActionText}>Cancel</Text></Pressable>} /><View style={s.waiting} accessibilityRole="status" accessibilityLiveRegion="polite">
            <View style={s.loadingPhoto}><Image source={photo} style={s.loadingImage} accessibilityLabel="Meal photo being analyzed" /><View style={s.spinner}><ActivityIndicator size="large" color={c.accent} accessibilityLabel="Analysis in progress" /></View></View><Text accessibilityRole="header" style={s.statusTitle}>{slow ? "Taking a little longer" : "Analyzing your meal"}</Text><Text style={s.statusCopy}>{slow ? "Your photo is still being analyzed." : "Finding foods and estimating nutrition."}</Text><Text style={s.waitHint}>{slow ? "You can cancel and try again." : "This may take a moment."}</Text>
          </View></> : stage === "review" ? <PhotoNutritionReview key={reviewKey} catalog={catalog} rows={reviewedFoods} onChange={setReviewedFoods} disabled={saving} photo={photo} meals={meals} currentMealId={initialMeal?.id ?? savedMeal?.id} name={name} category={category}
            onBack={() => { setOpenIngredients(false); setStage("preview"); }} onSave={value => { void save(value); }} saveError={saveError} libraryUnavailable={libraryUnavailable} libraryLoading={libraryLoading} onRequestCatalog={refreshCatalog} initialOpenIngredients={openIngredients} backHandlerRef={reviewBack} editingCompleted={editingCompleted} onCancel={onClose} />
            : stage === "saved" ? <><ReviewHeader title={pending ? "Draft saved" : "Meal saved"} onClose={onDone} /><ScrollView contentContainerStyle={s.confirmation}><View style={s.confirmationMark}>{pending ? <Bookmark size={30} color={c.accent} /> : <Check size={30} color={c.accent} />}</View><Text accessibilityRole="header" style={s.confirmationTitle}>{pending ? "Saved in Nutri Buddy" : "Meal saved"}</Text><Text style={[u.body, { textAlign: "center" }]}>{pending ? "Finish this meal anytime from your diary." : `${savedMeal?.calories ?? 0} kcal ${editingCompleted ? "updated for" : "logged for"} ${dateLabel(savedMeal!.localDate)}.`}</Text>
              {pending && <View style={s.draftCard}><FoodThumbnail image={photo} name={name} size={52} /><View style={{ flex: 1, gap: 4 }}><Text style={s.captureTitle}>{name || "My meal"}</Text><Text style={u.small}>{category} · Nutrition pending</Text></View><Text style={s.draftChip}>Draft</Text></View>}
              <View style={{ alignSelf: "stretch", gap: 10, marginTop: 12 }}><ReviewButton title="Back to overview" onPress={onDone} />{pending && <ReviewButton title="Continue editing" secondary onPress={() => { setOpenIngredients(false); setStage(savedFrom.current === "review" ? "review" : "preview"); }} />}</View>
            </ScrollView></> : <><ReviewHeader title={editingCompleted ? "Edit meal" : photo ? "Meal photo" : "Meal details"} onBack={back} action={draft} />{analysisError ? <View style={s.failure}><FoodThumbnail image={photo} name={name} size={145} /><Text accessibilityRole="alert" style={s.statusTitle}>Couldn’t analyze this photo</Text><Text style={s.statusCopy}>{analysisError}</Text><View style={{ gap: 10, alignSelf: "stretch", marginTop: 12 }}><ReviewButton title="Try again" disabled={saving} onPress={() => { void analyzePhoto(); }} /><ReviewButton title="Log manually" secondary disabled={saving} onPress={enterManually} icon={<Pencil size={17} color={c.accent} />} /></View>{Boolean(saveError) && <Text accessibilityRole="alert" style={u.error}>{saveError}</Text>}</View> : <>
              <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.preview}>
                {photo && <View style={s.previewPhoto}><Image source={photo} resizeMode="cover" accessibilityLabel="Your selected meal photo" style={StyleSheet.absoluteFill} /><Pressable accessibilityRole="button" accessibilityLabel="Change meal photo" disabled={saving} onPress={() => setStage("choose")} style={s.changePhoto}><ImagePlus size={13} color="#3B5A42" /><Text style={s.changeText}>Change</Text></Pressable><View style={s.photoLabel}><Camera size={12} color="#39513E" /><Text style={s.changeText}>Your meal photo</Text></View></View>}
                <ReviewField label="Meal name" value={name} onChange={setName} placeholder="e.g. My lunch" maxLength={70} /><View style={{ gap: 8 }}><Text style={u.label}>Meal type</Text><View style={s.categories}>{["Breakfast", "Lunch", "Snack", "Dinner"].map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Meal category ${value}`} accessibilityState={{ selected: value === category }} disabled={saving} onPress={() => setCategory(value)} style={[s.category, value === category && s.activeCategory]}><Text style={[s.categoryText, value === category && { fontFamily: f.semibold, color: c.accentDark }]}>{value}</Text></Pressable>)}</View></View>
                <ReviewField label="Meal date (YYYY-MM-DD)" value={mealDay} onChange={setMealDay} placeholder="YYYY-MM-DD" maxLength={10} />
                <ReviewField label="Meal time (HH:mm)" value={mealTime} onChange={setMealTime} placeholder="HH:mm" maxLength={5} />
                <Text style={s.previewCopy}>{editingCompleted || reuseMeal ? "Check the meal details and review its foods before saving." : photo ? "Get a nutrition estimate, then check the portions." : "Enter your foods and nutrition. A photo is optional."}</Text>
              </ScrollView><View style={s.previewFooter}>{Boolean(detailsError || saveError) && <Text accessibilityRole="alert" style={u.error}>{detailsError || saveError}</Text>}
                {legacyTotalsOnly && !reviewedFoods.length ? <ReviewButton title="Save changes" disabled={saving} onPress={() => { void save(false); }} /> : photo && !reviewedFoods.length ? <><ReviewButton title="Analyze meal" disabled={saving} onPress={() => { void analyzePhoto(); }} icon={<Sparkles size={17} color={c.paper} />} /><Pressable accessibilityRole="button" accessibilityLabel="Log manually" disabled={saving} onPress={enterManually} style={s.manual}><Pencil size={14} color={c.accent} /><Text style={s.manualText}>Log manually</Text></Pressable></> : <ReviewButton title={reviewedFoods.length ? "Review nutrition" : "Add food"} disabled={saving} onPress={enterManually} icon={<Pencil size={17} color={c.paper} />} />}
              </View>
            </>}</>}
        </KeyboardAvoidingView>}
      </View>
    </View>
  </DialogHost></Modal>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#17221B77", padding: 28, alignItems: "center", justifyContent: "center" }, sheet: { width: "100%", maxWidth: 480, maxHeight: "94%", borderRadius: 22, backgroundColor: c.paper, overflow: "hidden" }, fullSheet: { height: "94%", maxHeight: 920 }, mobileSheet: { height: "100%", maxHeight: "100%", borderRadius: 0 }, mobileMenu: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  menu: { paddingHorizontal: 21, paddingTop: 9 }, handle: { alignSelf: "center", height: 4, width: 35, borderRadius: 4, backgroundColor: "#D5DFD2", marginBottom: 8 }, menuTitle: { fontFamily: f.semibold, fontSize: 23, color: c.ink, letterSpacing: -0.5 }, captureAction: { flexDirection: "row", alignItems: "center", minHeight: 84, gap: 13, padding: 14, borderWidth: 1, borderColor: "#D6E2CF", borderRadius: 11 }, cameraAction: { backgroundColor: "#F1F7EC", borderColor: "#A8C79D" }, captureIcon: { width: 45, height: 45, borderRadius: 11, backgroundColor: "#F0F4EB", alignItems: "center", justifyContent: "center" }, captureTitle: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: c.ink }, captureHint: { fontFamily: f.regular, fontSize: 12, color: "#698066" }, errorBox: { borderRadius: 9, backgroundColor: "#FFF5F0", padding: 13, gap: 12, marginTop: 15 },
  preview: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 25, gap: 21 }, previewPhoto: { width: "100%", height: 240, borderRadius: 14, overflow: "hidden", backgroundColor: c.subtle }, changePhoto: { position: "absolute", right: 10, top: 10, minHeight: 36, paddingHorizontal: 10, borderRadius: 7, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "#FFFFFFE8", borderWidth: 1, borderColor: "#E0E5D7" }, changeText: { fontFamily: f.regular, fontSize: 10, color: "#3B5A42" }, photoLabel: { position: "absolute", bottom: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "#FFFEF5EE", borderRadius: 6, paddingHorizontal: 9, paddingVertical: 7 }, categories: { flexDirection: "row", gap: 6 }, category: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderColor: "#D7E2D6", borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 }, activeCategory: { backgroundColor: "#EDF4E9", borderColor: "#9DBB9D" }, categoryText: { fontFamily: f.regular, fontSize: 11, color: "#59705E" }, previewCopy: { fontFamily: f.regular, fontSize: 12, lineHeight: 19, textAlign: "center", color: "#607365" }, previewFooter: { borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 20, paddingTop: 13, paddingBottom: 14, gap: 7 }, manual: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }, manualText: { fontFamily: f.regular, fontSize: 12, color: c.accent },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingBottom: 70 }, loadingPhoto: { width: 194, height: 194, padding: 8, borderRadius: 26, backgroundColor: "#F1F3E7", marginBottom: 52 }, loadingImage: { width: "100%", height: "100%", borderRadius: 19 }, spinner: { position: "absolute", bottom: -23, alignSelf: "center", width: 62, height: 62, borderRadius: 32, backgroundColor: c.paper, borderWidth: 1, borderColor: "#E2E8D9", alignItems: "center", justifyContent: "center" }, statusTitle: { fontFamily: f.semibold, fontSize: 23, lineHeight: 31, color: c.ink, textAlign: "center", letterSpacing: -0.5 }, statusCopy: { fontFamily: f.regular, fontSize: 13, lineHeight: 21, textAlign: "center", color: "#607466", marginTop: 13 }, waitHint: { fontFamily: f.regular, fontSize: 11, color: "#708369", marginTop: 27 }, failure: { flex: 1, padding: 25, alignItems: "center", justifyContent: "center", gap: 12, paddingBottom: 65 },
  confirmation: { flexGrow: 1, padding: 23, paddingBottom: 65, justifyContent: "center", alignItems: "center", gap: 17 }, confirmationMark: { width: 73, height: 73, borderRadius: 24, backgroundColor: "#EAF3E3", alignItems: "center", justifyContent: "center", marginBottom: 6 }, confirmationTitle: { fontFamily: f.semibold, fontSize: 27, lineHeight: 35, letterSpacing: -0.8, color: c.ink, textAlign: "center" }, draftCard: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12, padding: 13, borderWidth: 1, borderColor: "#DBE5D3", borderRadius: 12, marginTop: 10 }, draftChip: { fontFamily: f.medium, fontSize: 10, color: "#657E5B", borderRadius: 5, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: "#F0F4EB" },
});
