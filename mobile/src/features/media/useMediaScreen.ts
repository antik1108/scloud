import {
  CameraType,
  getCameraPermissionsAsync,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  VideoExportPreset,
} from "expo-image-picker";
import { useRef, useState } from "react";
import { Linking } from "react-native";

export type MediaKind = "photo" | "video";

export function useMediaScreen(kind: MediaKind) {
  const [uri, setUri] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"picker" | "cameraDenied" | "cameraBlocked">();
  const picking = useRef(false);

  async function pick(camera: boolean) {
    if (picking.current) return;
    picking.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (camera) {
        let permission = await getCameraPermissionsAsync();
        if (!permission.granted && permission.canAskAgain) permission = await requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(permission.canAskAgain ? "cameraDenied" : "cameraBlocked");
          return;
        }
      }
      const result = camera
        ? await launchCameraAsync({ mediaTypes: ["images"], cameraType: CameraType.front })
        : await launchImageLibraryAsync({
            mediaTypes: [kind === "photo" ? "images" : "videos"],
            // Import a playable copy on iOS without requesting broad library access.
            videoExportPreset: VideoExportPreset.HighestQuality,
          });
      if (!result.canceled && result.assets[0]?.uri) setUri(result.assets[0].uri);
    } catch {
      setError("picker");
    } finally {
      picking.current = false;
      setBusy(false);
    }
  }

  return {
    uri,
    restore: setUri,
    busy,
    error,
    choose: () => pick(false),
    takePhoto: () => pick(true),
    openSettings: () => void Linking.openSettings().catch(() => setError("picker")),
    clear: () => setUri(undefined),
  };
}
