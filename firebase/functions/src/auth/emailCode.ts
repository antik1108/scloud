import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";

import { REGION } from "../lib/env.js";
import { createUserProfile } from "./onUserCreated.js";

const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";
const hashKey = defineSecret("EMAIL_CODE_HASH_KEY");
const resendKey = defineSecret("RESEND_API_KEY");
const fromAddress = defineString("EMAIL_CODE_FROM", { default: "" });
const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const verifySchema = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/), linkGuest: z.boolean() });
const sharedOptions = {
  region: REGION,
  enforceAppCheck: !isEmulator,
  maxInstances: 3,
  timeoutSeconds: 20,
};

const minute = 60_000;
const hour = 60 * minute;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const sign = (email: string, uid: string, code: string) =>
  createHmac("sha256", isEmulator ? "local-emulator-email-code" : hashKey.value())
    .update(JSON.stringify([email, uid, code]))
    .digest();

type Rate = { windowStart?: number; count?: number; nextAllowed?: number };

function nextRate(previous: Rate | undefined, now: number, max: number): Rate {
  const windowStart = previous?.windowStart ?? 0;
  const sameWindow = now - windowStart < hour;
  const count = sameWindow ? previous?.count ?? 0 : 0;
  if ((previous?.nextAllowed ?? 0) > now || count >= max) {
    throw new HttpsError("resource-exhausted", "Wait before requesting another code.");
  }
  return { windowStart: sameWindow ? windowStart : now, count: count + 1, nextAllowed: now + minute };
}

async function sendEmail(email: string, code: string) {
  if (isEmulator) {
    // Emulator log only. Do not print the recipient or log production codes.
    logger.info("Lumio emulator sign-in code", { code });
    return;
  }
  const from = fromAddress.value().trim();
  if (!from) throw new HttpsError("failed-precondition", "Email delivery is unavailable.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey.value()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Your Lumio sign-in code",
      text: `Your Lumio sign-in code is ${code}. It expires in 10 minutes. If you didn’t request it, ignore this message.`,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new HttpsError("unavailable", "Could not send the code. Try again later.");
}

export const requestEmailCode = onCall(
  { ...sharedOptions, secrets: isEmulator ? [] : [hashKey, resendKey] },
  async ({ auth, data }) => {
    if (!auth) throw new HttpsError("unauthenticated", "Connect your account first.");
    const parsed = z.object({ email: emailSchema }).safeParse(data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter a valid email address.");
    const { email } = parsed.data;
    const db = getFirestore();
    const challenge = db.collection("emailCodes").doc(hash(email));
    const userRate = db.collection("emailCodeLimits").doc(hash(auth.uid));
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const now = Date.now();

    await db.runTransaction(async (tx) => {
      const [previous, limit] = await tx.getAll(challenge, userRate);
      const emailRate = nextRate(previous?.get("rate") as Rate | undefined, now, 4);
      const accountRate = nextRate(limit?.data() as Rate | undefined, now, 8);
      tx.set(userRate, accountRate);
      tx.set(challenge, {
        uid: auth.uid,
        digest: sign(email, auth.uid, code).toString("hex"),
        expiresAt: Timestamp.fromMillis(now + 10 * minute),
        attempts: 0,
        rate: emailRate,
      });
    });

    await sendEmail(email, code);
    return { sent: true };
  },
);

export const verifyEmailCode = onCall(
  { ...sharedOptions, secrets: isEmulator ? [] : [hashKey] },
  async ({ auth, data }) => {
    if (!auth) throw new HttpsError("unauthenticated", "Connect your account first.");
    const parsed = verifySchema.safeParse(data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter the six-digit code.");
    const { email, code, linkGuest } = parsed.data;
    const db = getFirestore();
    const challenge = db.collection("emailCodes").doc(hash(email));
    const supplied = sign(email, auth.uid, code);

    const valid = await db.runTransaction(async (tx) => {
      const snap = await tx.get(challenge);
      const value = snap.data();
      if (!value || value.uid !== auth.uid || value.consumed || value.attempts >= 5 ||
          !(value.expiresAt instanceof Timestamp) || value.expiresAt.toMillis() <= Date.now()) return false;
      const expected = Buffer.from(String(value.digest), "hex");
      const matches = expected.length === supplied.length && timingSafeEqual(expected, supplied);
      tx.update(challenge, { attempts: FieldValue.increment(1), ...(matches ? { consumed: true } : {}) });
      return matches;
    });
    if (!valid) throw new HttpsError("invalid-argument", "The code is invalid or expired.");

    const admin = getAuth();
    async function findAccount() {
      try {
        return await admin.getUserByEmail(email);
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "auth/user-not-found") return undefined;
        throw error;
      }
    }
    let account = await findAccount();
    if (account && account.uid !== auth.uid && linkGuest) {
      throw new HttpsError("already-exists", "This email belongs to an existing account.");
    }
    if (!account) {
      if (linkGuest && auth.token.firebase.sign_in_provider !== "anonymous") {
        throw new HttpsError("failed-precondition", "Only a guest session can be linked.");
      }
      account = linkGuest
        ? await admin.updateUser(auth.uid, { email, emailVerified: true })
        : await admin.createUser({ email, emailVerified: true });
    }
    if (!account.emailVerified) {
      // An unverified provider account must authenticate with its original provider before linking.
      throw new HttpsError("failed-precondition", "Sign in with your original provider first.");
    }
    await createUserProfile(account);
    await db.collection("users").doc(account.uid).set({
      email,
      providers: FieldValue.arrayUnion("email-code"),
    }, { merge: true });
    return { token: await admin.createCustomToken(account.uid) };
  },
);
