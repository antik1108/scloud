import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { SafeAreaProvider } from "react-native-safe-area-context";

import TabsLayout from "@/app/(tabs)/_layout";
import MagicAiTab from "@/app/(tabs)/magic-ai";
import PhotosTab from "@/app/(tabs)/photos";
import SettingsTab from "@/app/(tabs)/settings";
import VideosTab from "@/app/(tabs)/videos";
import RootLayout from "@/app/_layout";
import DesignGallery from "@/app/design-system";
import DevTools from "@/app/dev-tools";
import EntryRoute from "@/app/index";
import WelcomeRoute from "@/app/welcome";
import { t } from "@/i18n";

jest.mock("expo", () => ({ ...jest.requireActual("expo"), isRunningInExpoGo: () => true }));
jest.mock("expo-sqlite/kv-store", () => {
  const items = new Map<string, string>();
  return {
    getItemSync: (key: string) => items.get(key) ?? null,
    setItemSync: (key: string, value: string) => items.set(key, value),
    removeItemSync: (key: string) => items.delete(key),
  };
});

afterEach(() => jest.useRealTimers());

it("opens Lumio in Expo Go, reaches the media tabs, and remembers onboarding after reopening", async () => {
  const routes = {
    _layout: () => (
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 47, left: 0, right: 0, bottom: 34 },
        }}
      >
        <RootLayout />
      </SafeAreaProvider>
    ),
    index: EntryRoute,
    welcome: WelcomeRoute,
    "(tabs)/_layout": TabsLayout,
    "(tabs)/photos": PhotosTab,
    "(tabs)/videos": VideosTab,
    "(tabs)/magic-ai": MagicAiTab,
    "(tabs)/settings": SettingsTab,
    "design-system": DesignGallery,
    "dev-tools": DevTools,
  };
  const app = await renderRouter(routes);

  await fireEvent.press(await screen.findByRole("button", { name: t("welcome.getStarted") }));
  expect(await screen.findByRole("button", { name: t("media.choosePhoto") })).toBeTruthy();
  expect(app.getPathname()).toBe("/photos");

  await fireEvent.press(screen.getByRole("tab", { name: t("tabs.videos") }));
  expect(await screen.findByRole("button", { name: t("media.chooseVideo") })).toBeTruthy();
  expect(app.getPathname()).toBe("/videos");

  await fireEvent.press(screen.getByRole("tab", { name: t("tabs.settings") }));
  expect(await screen.findByRole("button", { name: t("account.retry") })).toBeTruthy();
  expect(app.getPathname()).toBe("/settings");

  await app.unmount();
  const reopened = await renderRouter(routes);
  expect(await screen.findByRole("button", { name: t("media.choosePhoto") })).toBeTruthy();
  expect(reopened.getPathname()).toBe("/photos");
  expect(screen.queryByRole("button", { name: t("welcome.getStarted") })).toBeNull();
});
