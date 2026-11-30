import { randomUUID } from "expo-crypto";
import { File, Paths } from "expo-file-system";
import { fetch } from "expo/fetch";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import {
  connectStorageEmulator,
  deleteObject,
  getMetadata,
  getStorage,
  list,
  ref,
  type FirebaseStorage,
} from "firebase/storage";

import { EMULATOR_PORTS, runtimeEnv } from "@/lib/env";

import type { CloudMediaKind, CloudMediaService } from "../types";
import { firebaseAccount, getBackendAuth } from "./account";
import { getBackendApp } from "./bootstrap";

const MiB = 1024 * 1024;
const VIDEO_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  m4v: "video/x-m4v",
  "3gp": "video/3gpp",
};
let storage: FirebaseStorage | undefined;

async function access(kind: CloudMediaKind) {
  const { uid } = await firebaseAccount.openSession();
  const user = getBackendAuth().currentUser;
  if (!user || user.uid !== uid) throw new Error("Account changed");
  const app = getBackendApp();
  const bucket = app.options.storageBucket;
  if (!bucket) throw new Error("Cloud Storage is not configured");
  if (!storage) {
    storage = getStorage(app);
    if (runtimeEnv.useEmulator)
      connectStorageEmulator(storage, runtimeEnv.emulatorHost, EMULATOR_PORTS.storage);
  }
  const origin = runtimeEnv.useEmulator
    ? `http://${runtimeEnv.emulatorHost}:${EMULATOR_PORTS.storage}`
    : "https://firebasestorage.googleapis.com";
  return {
    files: storage,
    directory: `users/${uid}/library/${kind}`,
    bucketUrl: `${origin}/v0/b/${encodeURIComponent(bucket)}/o`,
    authorization: `Firebase ${await user.getIdToken()}`,
    uid,
  };
}

function requireSameUser(uid: string): void {
  if (getBackendAuth().currentUser?.uid !== uid) throw new Error("Account changed");
}

async function preparePhoto(uri: string) {
  const context = ImageManipulator.manipulate(uri);
  try {
    let image = await context.renderAsync();
    try {
      if (Math.max(image.width, image.height) > 2048) {
        const resize = image.width >= image.height ? { width: 2048 } : { height: 2048 };
        const resized = await context.resize(resize).renderAsync();
        image.release();
        image = resized;
      }
      return new File((await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })).uri);
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

async function fetchWithTimeout(url: string, options: Parameters<typeof fetch>[1], ms: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function sendFile(
  bucketUrl: string,
  authorization: string,
  path: string,
  file: File,
  contentType: string,
  displayName: string,
) {
  const start = await fetchWithTimeout(
    `${bucketUrl}?name=${encodeURIComponent(path)}`,
    {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(file.size),
        "X-Goog-Upload-Header-Content-Type": contentType,
      },
      body: JSON.stringify({ contentType, metadata: { displayName } }),
    },
    15_000,
  );
  const uploadUrl = start.headers.get("X-Goog-Upload-URL");
  const trustedOrigin = bucketUrl.slice(0, bucketUrl.indexOf("/v0/"));
  if (!start.ok || !uploadUrl?.startsWith(`${trustedOrigin}/`)) {
    throw new Error("Could not start upload");
  }
  const response = await fetchWithTimeout(
    uploadUrl,
    {
      method: "POST",
      body: file,
      headers: {
        Authorization: authorization,
        "Content-Type": contentType,
        "X-Goog-Upload-Command": "upload, finalize",
        "X-Goog-Upload-Offset": "0",
      },
    },
    180_000,
  );
  if (!response.ok || response.headers.get("X-Goog-Upload-Status") !== "final") {
    throw new Error("Could not complete upload");
  }
}

export const firebaseCloudMedia: CloudMediaService = {
  async backup(kind, uri) {
    const { directory, bucketUrl, authorization, uid } = await access(kind);
    const original = new File(uri);
    const extension = kind === "photo" ? "jpg" : original.extension.slice(1).toLowerCase();
    const contentType = kind === "photo" ? "image/jpeg" : VIDEO_TYPES[extension];
    if (!contentType) throw new Error("Unsupported file type");
    const file = kind === "photo" ? await preparePhoto(uri) : original;
    try {
      const maxSize = (kind === "photo" ? 20 : 200) * MiB;
      if (file.size <= 0 || file.size > maxSize) throw new Error("Unsupported file size");
      const displayName = original.name.replace(/[\r\n]/g, " ").slice(0, 120);
      requireSameUser(uid);
      await sendFile(
        bucketUrl,
        authorization,
        `${directory}/${randomUUID()}.${extension}`,
        file,
        contentType,
        displayName,
      );
    } finally {
      if (kind === "photo" && file.exists) file.delete();
    }
  },

  async list(kind, pageToken) {
    const { directory, files, uid } = await access(kind);
    const result = await list(ref(files, directory), { maxResults: 24, pageToken });
    const items = await Promise.all(
      result.items.map(async (file) => {
        const metadata = await getMetadata(file);
        return {
          id: file.name,
          name: metadata.customMetadata?.displayName || file.name,
          createdAt: metadata.timeCreated,
        };
      }),
    );
    requireSameUser(uid);
    return { items, nextPageToken: result.nextPageToken };
  },

  async download(kind, item) {
    const { directory, bucketUrl, authorization, uid } = await access(kind);
    const destination = new File(Paths.cache, `cloud-${randomUUID()}-${item.id}`);
    try {
      const result = await File.downloadFileAsync(
        `${bucketUrl}/${encodeURIComponent(`${directory}/${item.id}`)}?alt=media`,
        destination,
        { headers: { Authorization: authorization } },
      );
      requireSameUser(uid);
      return result.uri;
    } catch (error) {
      if (destination.exists) destination.delete();
      throw error;
    }
  },

  async remove(kind, item) {
    const { directory, files } = await access(kind);
    await deleteObject(ref(files, `${directory}/${item.id}`));
  },
};
