import { createExpoPermissionsService } from "../permissions/expoPermissions";
import { createRemoteConfig } from "../remoteConfig";
import { sqliteStore } from "../storage/sqlite";
import type { Services } from "../types";
import { firebaseAccount } from "./account";
import { firebaseCloudMedia } from "./cloudMedia";
import { firebaseBackendHealth } from "./backendHealth";

export function createLiveServices(): Services {
  return {
    account: firebaseAccount,
    cloudMedia: firebaseCloudMedia,
    backendHealth: firebaseBackendHealth,
    remoteConfig: createRemoteConfig(sqliteStore, process.env.EXPO_PUBLIC_APP_CONFIG_URL),
    permissions: createExpoPermissionsService(),
    storage: sqliteStore,
  };
}
