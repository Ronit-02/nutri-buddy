import React, { useEffect } from "react";
import { Platform, View } from "react-native";
import {
  useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BrandMark } from "./src/components/BrandMark";
import { colors } from "./src/theme";
import AppShell from "./src/AppShell";
import { DialogHost } from "./src/components/DialogHost";

export default function App() {
  const [loaded, error] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });
  useEffect(() => {
    if (Platform.OS !== "web") return;
    document.title = "Nutri Buddy | Nutrition tracker";
    // Pointer activation must not inherit a keyboard focus ring after editing a field.
    const root = document.documentElement;
    root.dataset.inputModality = "keyboard";
    const usePointerFocus = () => { root.dataset.inputModality = "pointer"; };
    const useKeyboardFocus = (event: KeyboardEvent) => {
      if (!event.altKey && !event.ctrlKey && !event.metaKey) root.dataset.inputModality = "keyboard";
    };
    document.addEventListener("pointerdown", usePointerFocus, true);
    document.addEventListener("keydown", useKeyboardFocus, true);
    const style = document.createElement("style");
    style.textContent = `
      html,body,#root{height:100%;margin:0;background:${colors.background}}
      body{-webkit-font-smoothing:antialiased;overscroll-behavior:none}
      *{box-sizing:border-box}
      ::-webkit-scrollbar{width:5px;height:3px}
      ::-webkit-scrollbar-thumb{background:#d8e1db;border-radius:3px}
      ::-webkit-scrollbar-track{background:transparent}
      :focus{outline:none}
      html[data-input-modality="keyboard"] :focus-visible:not(input):not(textarea),
      html[data-input-modality="keyboard"] input:is([type="checkbox"],[type="radio"],[type="range"],[type="button"],[type="submit"],[type="reset"]):focus-visible{
        outline:2px solid ${colors.accent};outline-offset:3px
      }
      html[data-input-modality="pointer"] :focus{outline:none}
      /* React Native Web adds its own inline halo to the switch thumb. */
      :has(> input[role="switch"]:focus) > [style*="box-shadow"]{
        box-shadow:0px 1px 3px rgba(0,0,0,0.5)!important
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.removeEventListener("pointerdown", usePointerFocus, true);
      document.removeEventListener("keydown", useKeyboardFocus, true);
      delete root.dataset.inputModality;
      style.remove();
    };
  }, []);
  if (!loaded && !error)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <BrandMark size={42} />
      </View>
    );
  return (
    <SafeAreaProvider>
      <DialogHost><AppShell /></DialogHost>
    </SafeAreaProvider>
  );
}
