import { isRunningInExpoGo } from "expo";
import { getCameraPermissionsAsync, requestCameraPermissionsAsync } from "expo-image-picker";
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from "expo-tracking-transparency";
import { Linking, Platform } from "react-native";

import { mapExpoPermission } from "./mapExpoPermission";
import type { PermissionKind, PermissionsService, PermissionStatus } from "./types";

export function createExpoPermissionsService(): PermissionsService {
  const inExpoGo = isRunningInExpoGo();

  async function update(kind: PermissionKind, request: boolean): Promise<PermissionStatus> {
    switch (kind) {
      case "camera":
        return mapExpoPermission(
          await (request ? requestCameraPermissionsAsync() : getCameraPermissionsAsync()),
        );
      case "tracking":
        if (inExpoGo || Platform.OS !== "ios") return "unavailable";
        return mapExpoPermission(
          await (request ? requestTrackingPermissionsAsync() : getTrackingPermissionsAsync()),
        );
      case "notifications": {
        if (inExpoGo) return "unavailable";
        const notifications = await import("expo-notifications");
        return mapExpoPermission(
          await (request ? notifications.requestPermissionsAsync() : notifications.getPermissionsAsync()),
        );
      }
    }
  }

  return {
    check: (kind) => update(kind, false),
    request: (kind) => update(kind, true),
    openSettings: () => Linking.openSettings(),
  };
}
