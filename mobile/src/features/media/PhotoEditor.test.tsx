import { fireEvent, screen } from "@testing-library/react-native";
import { ImageManipulator } from "expo-image-manipulator";
import { shareAsync } from "expo-sharing";

import { t } from "@/i18n";
import { blurBackground, isBackgroundBlurAvailable } from "@/services/vision/portraitEffects";
import { renderWithProviders } from "@/test-utils";

import { PhotoEditor } from "./PhotoEditor";

jest.mock("expo-image-manipulator", () => ({
  FlipType: { Horizontal: "horizontal" },
  SaveFormat: { PNG: "png" },
  ImageManipulator: { manipulate: jest.fn() },
}));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/services/vision/portraitEffects", () => ({
  blurBackground: jest.fn(),
  isBackgroundBlurAvailable: jest.fn().mockReturnValue(false),
}));

beforeEach(() => jest.clearAllMocks());

it("replays edits from the original, shares the result, and undoes the last change", async () => {
  const source = "file:///source.jpg";
  const context = {
    rotate: jest.fn(),
    flip: jest.fn(),
    release: jest.fn(),
    renderAsync: jest.fn().mockResolvedValue({
      saveAsync: jest.fn().mockResolvedValue({ uri: "file:///edited.png" }),
      release: jest.fn(),
    }),
  };
  jest
    .mocked(ImageManipulator.manipulate)
    .mockReturnValue(context as unknown as ReturnType<typeof ImageManipulator.manipulate>);
  await renderWithProviders(<PhotoEditor uri={source} />);
  expect(screen.queryByRole("button", { name: t("media.backgroundBlur") })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: t("media.rotate") }));
  await fireEvent.press(screen.getByRole("button", { name: t("media.flip") }));
  expect(ImageManipulator.manipulate).toHaveBeenNthCalledWith(2, source);
  expect(context.rotate).toHaveBeenCalledTimes(2);
  expect(context.flip).toHaveBeenCalledWith("horizontal");

  await fireEvent.press(screen.getByRole("button", { name: t("media.showOriginal") }));
  await fireEvent.press(screen.getByRole("button", { name: t("media.sharePhoto") }));
  expect(shareAsync).toHaveBeenCalledWith("file:///edited.png");

  await fireEvent.press(screen.getByRole("button", { name: t("media.undo") }));
  await fireEvent.press(screen.getByRole("button", { name: t("media.undo") }));
  expect(screen.queryByRole("button", { name: t("media.undo") })).toBeNull();
  expect(context.release).toHaveBeenCalledTimes(3);
});

it("runs blur on an oriented copy and lets the user share or undo it", async () => {
  const source = "file:///portrait.jpg";
  const normalized = "file:///portrait-normalized.png";
  const processed = "file:///portrait-blurred.jpg";
  jest.mocked(isBackgroundBlurAvailable).mockReturnValueOnce(true).mockReturnValue(true);
  jest.mocked(blurBackground).mockResolvedValueOnce(processed);
  const context = {
    release: jest.fn(),
    renderAsync: jest.fn().mockResolvedValue({
      saveAsync: jest.fn().mockResolvedValue({ uri: normalized }),
      release: jest.fn(),
    }),
  };
  jest
    .mocked(ImageManipulator.manipulate)
    .mockReturnValue(context as unknown as ReturnType<typeof ImageManipulator.manipulate>);
  await renderWithProviders(<PhotoEditor uri={source} />);

  await fireEvent.press(screen.getByRole("button", { name: t("media.backgroundBlur") }));
  expect(ImageManipulator.manipulate).toHaveBeenCalledWith(source);
  expect(blurBackground).toHaveBeenCalledWith(normalized);
  expect(await screen.findByRole("button", { name: t("media.showOriginal") })).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: t("media.showOriginal") }));
  await fireEvent.press(screen.getByRole("button", { name: t("media.sharePhoto") }));
  expect(shareAsync).toHaveBeenCalledWith(processed);

  await fireEvent.press(screen.getByRole("button", { name: t("media.undo") }));
  expect(screen.queryByRole("button", { name: t("media.undo") })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: t("media.sharePhoto") }));
  expect(shareAsync).toHaveBeenLastCalledWith(source);
  jest.mocked(isBackgroundBlurAvailable).mockReturnValue(false);
});

it("keeps the original available when the model finds no subject", async () => {
  const source = "file:///landscape.jpg";
  jest.mocked(isBackgroundBlurAvailable).mockReturnValue(true);
  jest
    .mocked(blurBackground)
    .mockRejectedValueOnce(Object.assign(new Error("missing subject"), { code: "ERR_NO_SUBJECT" }));
  const context = {
    release: jest.fn(),
    renderAsync: jest.fn().mockResolvedValue({
      saveAsync: jest.fn().mockResolvedValue({ uri: "file:///landscape-normalized.png" }),
      release: jest.fn(),
    }),
  };
  jest
    .mocked(ImageManipulator.manipulate)
    .mockReturnValue(context as unknown as ReturnType<typeof ImageManipulator.manipulate>);
  await renderWithProviders(<PhotoEditor uri={source} />);
  await fireEvent.press(screen.getByRole("button", { name: t("media.backgroundBlur") }));
  expect(await screen.findByText(t("media.blurNoSubject"))).toBeTruthy();
  expect(screen.queryByRole("button", { name: t("media.undo") })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: t("media.sharePhoto") }));
  expect(shareAsync).toHaveBeenCalledWith(source);
  jest.mocked(isBackgroundBlurAvailable).mockReturnValue(false);
});
