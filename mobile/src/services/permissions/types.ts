export type PermissionKind = "camera" | "notifications" | "tracking";

/**
 * - undetermined: never asked — show our explanation, then the system prompt.
 * - granted / limited: usable (limited = iOS/Android selected-photos access).
 * - denied: refused but the system prompt can still be shown again (Android).
 * - blocked: refused permanently — only Settings can change it.
 */
export type PermissionStatus = "undetermined" | "granted" | "limited" | "denied" | "blocked" | "unavailable";

export interface PermissionsService {
  check(kind: PermissionKind): Promise<PermissionStatus>;
  request(kind: PermissionKind): Promise<PermissionStatus>;
  openSettings(): Promise<void>;
}
