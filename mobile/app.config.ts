import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Environment-driven Expo config. APP_ENV=dev|prod selects the app name and bundle ID.
 */
type AppEnv = "dev" | "prod";

const APP_ENV: AppEnv = process.env.APP_ENV === "prod" ? "prod" : "dev";
const IS_PROD = APP_ENV === "prod";
const BUNDLE_ID = IS_PROD ? "com.lumio.app" : "com.lumio.app.dev";
const BACKGROUND = "#0E0E10";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: IS_PROD ? "Lumio" : "Lumio Dev",
  slug: "lumio",
  scheme: IS_PROD ? "lumio" : "lumio-dev",
  platforms: ["ios", "android"],
  version: "0.1.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "dark",
  backgroundColor: BACKGROUND,
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: BACKGROUND,
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    "expo-router",
    "expo-status-bar",
    ["expo-splash-screen", { backgroundColor: BACKGROUND, image: "./assets/splash-icon.png", imageWidth: 120 }],
    [
      "expo-build-properties",
      {
        ios: { deploymentTarget: "17.0" },
        android: { minSdkVersion: 26 },
      },
    ],
    "expo-localization",
    "expo-web-browser",
    [
      "expo-image-picker",
      {
        photosPermission: "Lumio uses the system picker so you can choose photos and videos to preview.",
        cameraPermission: "Lumio uses the camera so you can take a selfie to edit.",
        microphonePermission: false,
      },
    ],
    [
      "expo-tracking-transparency",
      {
        userTrackingPermission:
          "Your data is used to measure our ads and offer you relevant promotions. You can change this anytime in Settings.",
      },
    ],
    "expo-notifications",
    "expo-sqlite",
    "expo-video",
    "expo-sharing",
    "expo-apple-authentication",
  ],
  experiments: { typedRoutes: true },
  extra: {
    appEnv: APP_ENV,
    eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined,
  },
});
