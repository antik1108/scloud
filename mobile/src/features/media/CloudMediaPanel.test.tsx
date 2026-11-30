import { fireEvent, screen } from "@testing-library/react-native";

import { AccountProvider } from "@/features/account/AccountProvider";
import { t } from "@/i18n";
import { createFakeServices } from "@/services/fakes";
import { renderWithProviders } from "@/test-utils";

import { CloudMediaPanel } from "./CloudMediaPanel";

it("backs up a selected video and opens a private backup from the library", async () => {
  const item = { id: "clip.mp4", name: "clip.mp4", createdAt: "2026-01-01T00:00:00Z" };
  const backup = jest.fn().mockResolvedValue(undefined);
  const list = jest.fn().mockResolvedValue({ items: [item] });
  const download = jest.fn().mockResolvedValue("file:///restored.mp4");
  const restore = jest.fn();
  const services = createFakeServices({ cloudMedia: { backup, list, download, remove: jest.fn() } });

  await renderWithProviders(
    <AccountProvider>
      <CloudMediaPanel kind="video" uri="file:///original.mp4" restore={restore} />
    </AccountProvider>,
    { services },
  );

  await fireEvent.press(screen.getByRole("button", { name: t("cloud.backup") }));
  expect(backup).toHaveBeenCalledWith("video", "file:///original.mp4");
  expect(await screen.findByText(t("cloud.backedUp"))).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: t("cloud.open") }));
  expect(await screen.findByText(item.name)).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: t("cloud.restore") }));
  expect(download).toHaveBeenCalledWith("video", item);
  expect(restore).toHaveBeenCalledWith("file:///restored.mp4");
});
