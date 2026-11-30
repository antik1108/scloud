import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectFunctionsEmulator, getFunctions, type Functions } from "firebase/functions";

import { EMULATOR_PORTS, FUNCTIONS_REGION, runtimeEnv } from "@/lib/env";

let functions: Functions | undefined;

export function getBackendApp(): FirebaseApp {
  const { useEmulator } = runtimeEnv;
  const projectId = useEmulator ? "demo-lumio" : process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const apiKey = useEmulator ? "demo-lumio" : process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim();
  const appId = useEmulator
    ? "1:123456789000:web:0000000000000000"
    : process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim();
  if (!projectId || !apiKey || !appId) {
    throw Object.assign(new Error("Firebase client config is missing"), { code: "backend/not-configured" });
  }

  const storageBucket = useEmulator ? "demo-lumio.appspot.com" : process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  const name = useEmulator ? "lumio-emulator" : "lumio-cloud";
  return (
    getApps().find((candidate) => candidate.name === name) ??
    initializeApp({ projectId, apiKey, appId, storageBucket }, name)
  );
}

/** Local features can start without a Firebase account or a network connection. */
export function getBackendFunctions(): Functions {
  if (functions) return functions;
  const client = getFunctions(getBackendApp(), FUNCTIONS_REGION);
  if (runtimeEnv.useEmulator) connectFunctionsEmulator(client, runtimeEnv.emulatorHost, EMULATOR_PORTS.functions);
  functions = client;
  return client;
}
