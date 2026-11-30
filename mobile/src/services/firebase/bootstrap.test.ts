import { getBackendFunctions } from "./bootstrap";

jest.mock("@/lib/env", () => ({
  EMULATOR_PORTS: { functions: 5001 },
  FUNCTIONS_REGION: "us-central1",
  runtimeEnv: { useEmulator: true, emulatorHost: "127.0.0.1" },
}));

it("registers Functions with the same Firebase app and reuses the emulator client", () => {
  const functions = getBackendFunctions();
  expect(functions.app.options.projectId).toBe("demo-lumio");
  expect(getBackendFunctions()).toBe(functions);
});
