import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { UserRecord } from "firebase-admin/auth";
import { region } from "firebase-functions/v1";

import { REGION } from "../lib/env.js";

export async function createUserProfile(user: UserRecord): Promise<void> {
  const db = getFirestore();
  const profile = db.collection("users").doc(user.uid);
  const providers = [...new Set(user.providerData.map((provider) => provider.providerId))];

  await db.runTransaction(async (transaction) => {
    if ((await transaction.get(profile)).exists) return;
    transaction.create(profile, {
      ...(user.email ? { email: user.email } : {}),
      providers: providers.length > 0 ? providers : ["anonymous"],
      createdAt: FieldValue.serverTimestamp(),
      lastActiveAt: FieldValue.serverTimestamp(),
      marketingOptIn: false,
      settings: { emailTips: false, autoCleanup: true, dontShareData: true },
      entitlement: { tier: "free" },
    });
  });
}

// Firebase Authentication account events use first-generation triggers.
export const onUserCreated = region(REGION).runWith({ failurePolicy: true }).auth.user().onCreate(createUserProfile);
