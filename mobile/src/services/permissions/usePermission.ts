import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { useServices } from "../ServicesProvider";
import type { PermissionKind, PermissionStatus } from "./types";

/**
 * Current status of one permission, re-checked whenever the app returns to the foreground
 * (e.g. after the user flips the switch in Settings). `status` is null until the first check.
 */
export function usePermission(kind: PermissionKind) {
  const { permissions } = useServices();
  const [status, setStatus] = useState<PermissionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const actionPending = useRef(false);
  const checkVersion = useRef(0);

  useEffect(() => {
    let active = true;
    const check = async () => {
      // A foreground event can fire before a native permission prompt resolves.
      if (actionPending.current) return;
      const version = ++checkVersion.current;
      try {
        const next = await permissions.check(kind);
        if (!active || version !== checkVersion.current) return;
        setStatus(next);
        setFailed(false);
      } catch {
        if (!active || version !== checkVersion.current) return;
        setStatus((current) => current ?? "undetermined");
        setFailed(true);
      }
    };
    void check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [kind, permissions]);

  const runAction = useCallback(async (action: () => Promise<PermissionStatus | void>) => {
    if (actionPending.current) return;
    actionPending.current = true;
    checkVersion.current++;
    setBusy(true);
    setFailed(false);
    try {
      const next = await action();
      if (next) setStatus(next);
    } catch {
      setFailed(true);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }, []);

  return {
    status,
    busy,
    failed,
    request: () => runAction(() => permissions.request(kind)),
    openSettings: () => runAction(() => permissions.openSettings()),
  };
}
