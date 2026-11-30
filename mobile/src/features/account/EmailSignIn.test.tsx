import { fireEvent, screen } from "@testing-library/react-native";

import { t } from "@/i18n";
import { createFakeServices } from "@/services/fakes";
import { renderWithProviders } from "@/test-utils";

import { AccountProvider } from "./AccountProvider";
import { EmailSignIn } from "./EmailSignIn";

it("requests a code and verifies it against the current guest session", async () => {
  const services = createFakeServices();
  const request = jest.spyOn(services.account, "requestEmailCode");
  const verify = jest.spyOn(services.account, "signInWithEmailCode");

  await renderWithProviders(
    <AccountProvider>
      <EmailSignIn />
    </AccountProvider>,
    { services },
  );
  await fireEvent.changeText(screen.getByLabelText(t("account.email")), "guest@example.com");
  await fireEvent.press(screen.getByRole("button", { name: t("account.sendCode") }));
  expect(request).toHaveBeenCalledWith("guest@example.com");

  await fireEvent.changeText(await screen.findByLabelText(t("account.code")), "012345");
  await fireEvent.press(screen.getByRole("button", { name: t("account.checkCode") }));
  expect(verify).toHaveBeenCalledWith("guest@example.com", "012345", true);
});
