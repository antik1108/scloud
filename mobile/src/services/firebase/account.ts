import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import Storage from "expo-sqlite/kv-store";
import * as firebaseAuth from "firebase/auth";
import { httpsCallable } from "firebase/functions";

import { EMULATOR_PORTS, runtimeEnv } from "@/lib/env";

import type { AccountService, AccountSession } from "../types";
import { getBackendApp, getBackendFunctions } from "./bootstrap";
import { appleCredential, googleCredential } from "./providerCredentials";

// The React Native entry point exports this helper; the SDK's common declarations omit it.
const { getReactNativePersistence } = firebaseAuth as typeof firebaseAuth & {
  getReactNativePersistence?: (
    storage: Pick<typeof Storage, "getItem" | "setItem" | "removeItem">,
  ) => firebaseAuth.Persistence;
};

let instance: firebaseAuth.Auth | undefined;
let pendingSession: Promise<AccountSession> | undefined;

export function getBackendAuth(): firebaseAuth.Auth {
  if (instance) return instance;
  const auth = firebaseAuth.initializeAuth(getBackendApp(), {
    persistence: getReactNativePersistence?.(Storage),
  });
  if (runtimeEnv.useEmulator) {
    firebaseAuth.connectAuthEmulator(auth, `http://${runtimeEnv.emulatorHost}:${EMULATOR_PORTS.auth}`, {
      disableWarnings: true,
    });
  }
  instance = auth;
  return auth;
}

async function loadSession(): Promise<AccountSession> {
  const auth = getBackendAuth();
  await auth.authStateReady();
  const { uid, email, isAnonymous } = auth.currentUser ?? (await firebaseAuth.signInAnonymously(auth)).user;
  return { uid, email, isAnonymous };
}

function openSession(): Promise<AccountSession> {
  pendingSession ??= loadSession().finally(() => {
    pendingSession = undefined;
  });
  return pendingSession;
}

const emailEnabled = runtimeEnv.useEmulator || process.env.EXPO_PUBLIC_ENABLE_EMAIL_CODE === "1";

const providers: AccountService["providers"] = isRunningInExpoGo()
  ? []
  : [
      ...(Platform.OS === "ios" && process.env.EXPO_PUBLIC_ENABLE_APPLE_SIGN_IN === "1"
        ? ["apple" as const]
        : []),
      ...(Platform.OS === "android" && process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim()
        ? ["google" as const]
        : []),
    ];

export const firebaseAccount: AccountService = {
  openSession,
  providers,
  emailEnabled,
  async signIn(provider, linkGuest) {
    if (!providers.includes(provider)) throw new Error("Sign-in provider unavailable");
    await pendingSession;
    const auth = getBackendAuth();
    await auth.authStateReady();
    const credential = provider === "apple" ? await appleCredential() : await googleCredential();
    if (!credential) return openSession();

    const guest = auth.currentUser;
    const { user } =
      guest?.isAnonymous && linkGuest
        ? await firebaseAuth.linkWithCredential(guest, credential)
        : await firebaseAuth.signInWithCredential(auth, credential);
    return { uid: user.uid, email: user.email, isAnonymous: user.isAnonymous };
  },
  async requestEmailCode(email) {
    if (!emailEnabled) throw new Error("Email sign-in is unavailable");
    await openSession();
    const request = httpsCallable<{ email: string }, { sent: boolean }>(
      getBackendFunctions(),
      "requestEmailCode",
      { timeout: 15_000 },
    );
    await request({ email });
  },
  async signInWithEmailCode(email, code, linkGuest) {
    if (!emailEnabled) throw new Error("Email sign-in is unavailable");
    await openSession();
    const verify = httpsCallable<{ email: string; code: string; linkGuest: boolean }, { token: string }>(
      getBackendFunctions(),
      "verifyEmailCode",
      { timeout: 15_000 },
    );
    const result = await verify({ email, code, linkGuest });
    await firebaseAuth.signInWithCustomToken(getBackendAuth(), result.data.token);
    return openSession();
  },
  async signOut() {
    await pendingSession;
    await firebaseAuth.signOut(getBackendAuth());
    return openSession();
  },
};
