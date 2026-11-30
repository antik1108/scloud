import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

type LumioVision = { blurBackground(uri: string): Promise<string> };

const vision = Platform.OS === "android" ? requireOptionalNativeModule<LumioVision>("LumioVision") : null;

export function isBackgroundBlurAvailable(): boolean {
  return vision !== null;
}

export function blurBackground(uri: string): Promise<string> {
  if (!vision)
    return Promise.reject(new Error("Background blur requires an Android build with Lumio Vision"));
  return vision.blurBackground(uri);
}
