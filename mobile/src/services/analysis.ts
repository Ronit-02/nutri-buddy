import Constants from "expo-constants";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";
import { validAnalysisResponse } from "../nutrition";
import type { AnalysisResponse, FoodRecord } from "../nutrition";
import bundledCatalog from "../data/food-catalog.json";
import { configuredAnalysisConnection } from "./analysis-connection";

export const offlineFoodCatalog: FoodRecord[] = bundledCatalog.foods;

function serviceConnection() {
  const configured = configuredAnalysisConnection(process.env.EXPO_PUBLIC_ANALYSIS_URL, process.env.EXPO_PUBLIC_ANALYSIS_TEST_TOKEN, __DEV__);
  if (configured) return configured;
  if (!__DEV__) throw new Error("Meal analysis isn’t available in this app build yet. You can still save your photo.");
  const headers = { "Content-Type": "application/json" };
  if (Platform.OS === "web") return { origin: `${window.location.protocol}//${window.location.hostname}:3001`, headers };
  const host = Constants.expoConfig?.hostUri;
  if (!host) throw new Error("Connect to the local development server to analyze a meal, or save the photo for later.");
  return { origin: `http://${new URL(`http://${host}`).hostname}:3001`, headers };
}

export async function loadFoodCatalog(signal: AbortSignal): Promise<FoodRecord[]> {
  if (signal.aborted) { const error = new Error("Food search canceled."); error.name = "AbortError"; throw error; }
  return offlineFoodCatalog;
}

export async function analyzeMealPhoto(uri: string, signal: AbortSignal): Promise<AnalysisResponse> {
  const connection = serviceConnection();
  const canceled = () => { const error = new Error("Analysis canceled."); error.name = "AbortError"; return error; };
  if (signal.aborted) throw canceled();
  let prepared;
  try {
    const context = ImageManipulator.manipulate(uri, { maxWidth: 1280, maxHeight: 1280 });
    const image = await context.renderAsync();
    prepared = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  } catch { throw new Error("This photo couldn’t be prepared for analysis. Choose another image, or save the photo without nutrition."); }
  if (signal.aborted) throw canceled();
  if (!prepared.base64 || prepared.base64.length > 5.6 * 1024 * 1024) throw new Error("This photo is too large to analyze. Choose a smaller image.");
  let response: Response;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) controller.abort();
  const timeout = setTimeout(abort, 55000);
  try {
    response = await fetch(`${connection.origin}/analyze`, {
      method: "POST", headers: connection.headers,
      body: JSON.stringify({ mimeType: "image/jpeg", imageBase64: prepared.base64 }),
      signal: controller.signal,
    });
  } catch {
    if (signal.aborted) throw canceled();
    throw new Error("Couldn’t reach meal analysis. Check your connection and that the analysis service is running, or save the photo for later.");
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const messages: Record<string, string> = {
      PROVIDER_QUOTA: "The analysis limit has been reached. Try later, or save your photo without nutrition.",
      PROVIDER_BUSY: "Gemini is busy or temporarily unavailable. Try again shortly, or add foods manually.",
      LOCAL_LIMIT: "Meal analysis is busy or its local limit has been reached. Try later, or save the photo.",
      NO_FOOD: "No meal was identified. Try a clearer photo, or save this photo without nutrition.",
      INVALID_IMAGE: "This image couldn’t be read. Choose another meal photo.",
      SANDBOX_ACCESS_REQUIRED: "Private meal analysis access has expired or isn’t configured. Update the app’s testing token and reload.",
    };
    throw new Error(messages[result?.code] ?? "Meal analysis could not finish. Try again, or save the photo for later.");
  }
  if (!validAnalysisResponse(result)) throw new Error("The meal suggestions were incomplete. Try again, or save the photo without nutrition.");
  return result;
}
