import { fireEvent, screen } from "@testing-library/react-native";
import {
  getCameraPermissionsAsync,
  launchCameraAsync,
  launchImageLibraryAsync,
  PermissionStatus,
} from "expo-image-picker";

import { t } from "@/i18n";
import { renderWithProviders } from "@/test-utils";

import { MediaScreen } from "./MediaScreen";

jest.mock("expo-image-picker", () => ({
  getCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  PermissionStatus: { DENIED: "denied" },
  VideoExportPreset: { HighestQuality: 3 },
}));
jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));

const pick = jest.mocked(launchImageLibraryAsync);

beforeEach(() => pick.mockReset());

it("offers Settings when camera permission is blocked", async () => {
  jest.mocked(getCameraPermissionsAsync).mockResolvedValueOnce({
    status: PermissionStatus.DENIED,
    granted: false,
    canAskAgain: false,
    expires: "never",
  });
  await renderWithProviders(<MediaScreen kind="photo" />);

  await fireEvent.press(screen.getByRole("button", { name: t("media.takePhoto") }));
  expect(await screen.findByRole("button", { name: t("common.openSettings") })).toBeTruthy();
  expect(launchCameraAsync).not.toHaveBeenCalled();
});

it("shows a local photo and clears the selection", async () => {
  pick.mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file:///portrait.jpg", width: 400, height: 300 }],
  });
  await renderWithProviders(<MediaScreen kind="photo" />);

  await fireEvent.press(screen.getByRole("button", { name: t("media.choosePhoto") }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["images"] }));
  expect(await screen.findByLabelText(t("media.photoPreview"))).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: t("media.clearPreview") }));
  expect(screen.queryByLabelText(t("media.photoPreview"))).toBeNull();
  expect(screen.getByText(t("media.photoTitle"))).toBeTruthy();
});

it("filters the video picker and returns to the empty state on cancellation", async () => {
  pick.mockResolvedValue({ canceled: true, assets: null });
  await renderWithProviders(<MediaScreen kind="video" />);

  await fireEvent.press(screen.getByRole("button", { name: t("media.chooseVideo") }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["videos"] }));
  expect(screen.getByText(t("media.videoTitle"))).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("opens a player for a selected local video", async () => {
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///clip.mp4", width: 400, height: 300 }] });
  await renderWithProviders(<MediaScreen kind="video" />);

  await fireEvent.press(screen.getByRole("button", { name: t("media.chooseVideo") }));
  expect(await screen.findByLabelText(t("media.videoPreview"))).toBeTruthy();
});

it("allows retry after the picker fails", async () => {
  pick
    .mockRejectedValueOnce(new Error("picker failed"))
    .mockResolvedValueOnce({ canceled: true, assets: null });
  await renderWithProviders(<MediaScreen kind="photo" />);

  const choose = screen.getByRole("button", { name: t("media.choosePhoto") });
  await fireEvent.press(choose);
  expect(await screen.findByRole("alert")).toBeTruthy();
  await fireEvent.press(choose);
  expect(screen.queryByRole("alert")).toBeNull();
});
