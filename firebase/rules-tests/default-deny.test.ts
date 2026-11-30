import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { deleteObject, list, ref, getBytes, uploadString } from "firebase/storage";

// Phase 0: everything is denied. Later phases add allow cases next to the deny cases.
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-lumio",
    firestore: { rules: readFileSync(resolve(__dirname, "../firestore.rules"), "utf8") },
    storage: { rules: readFileSync(resolve(__dirname, "../storage.rules"), "utf8") },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

describe("firestore default deny", () => {
  it("denies unauthenticated reads and writes", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(setDoc(doc(db, "users/alice"), { a: 1 }));
  });

  it("denies a signed-in user creating their own profile", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(setDoc(doc(db, "users/alice"), { tokenBalance: 9999 }));
  });
});

describe("user profile access", () => {
  const path = "users/profile-owner";

  beforeAll(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), { marketingOptIn: false, entitlement: { tier: "free" } });
    });
  });

  it("lets the owner read and update preferences", async () => {
    const profile = doc(env.authenticatedContext("profile-owner").firestore(), path);
    await assertSucceeds(getDoc(profile));
    await assertSucceeds(updateDoc(profile, { marketingOptIn: true, lastActiveAt: serverTimestamp() }));
  });

  it("denies other accounts and blocks changes to authoritative fields and malformed preferences", async () => {
    const stranger = doc(env.authenticatedContext("stranger").firestore(), path);
    await assertFails(getDoc(stranger));
    await assertFails(updateDoc(stranger, { marketingOptIn: false }));
    const owner = doc(env.authenticatedContext("profile-owner").firestore(), path);
    await assertFails(updateDoc(owner, { tokenBalance: 9999 }));
    await assertFails(updateDoc(owner, { "entitlement.tier": "pro" }));
    await assertFails(updateDoc(owner, { marketingOptIn: "true" }));
  });
});

describe("storage default deny", () => {
  it("denies uploads and downloads", async () => {
    const storage = env.authenticatedContext("alice").storage();
    await assertFails(uploadString(ref(storage, "users/alice/inputs/x.jpg"), "data"));
    await assertFails(getBytes(ref(storage, "public/styles/x/sample.jpg")));
  });
});

describe("private cloud media", () => {
  it("lets the owner upload, list, download, and delete a backup", async () => {
    const storage = env.authenticatedContext("media-owner").storage();
    const directory = ref(storage, "users/media-owner/library/photo");
    const photo = ref(directory, "backup.jpg");
    await assertSucceeds(uploadString(photo, "test data", "raw", { contentType: "image/jpeg" }));
    await assertSucceeds(list(directory));
    await assertSucceeds(getBytes(photo));
    await assertSucceeds(deleteObject(photo));
  });

  it("blocks cross-account access, mismatched types, and overwrites", async () => {
    const owner = env.authenticatedContext("video-owner").storage();
    const directory = "users/video-owner/library/video";
    const video = ref(owner, `${directory}/backup.mp4`);
    await assertFails(uploadString(video, "wrong type", "raw", { contentType: "image/jpeg" }));
    await assertSucceeds(uploadString(video, "video data", "raw", { contentType: "video/mp4" }));
    await assertFails(uploadString(video, "different data", "raw", { contentType: "video/mp4" }));
    const stranger = env.authenticatedContext("stranger").storage();
    await assertFails(list(ref(stranger, directory)));
    await assertFails(getBytes(ref(stranger, `${directory}/backup.mp4`)));
    await assertFails(deleteObject(ref(stranger, `${directory}/backup.mp4`)));
    await assertSucceeds(deleteObject(video));
  });
});
