import { REMOTE_CONFIG_DEFAULTS, type RawRemoteConfig } from "@/config/appConfig";

import { StorageKeys, type KeyValueStore } from "./storage/types";
import type { RemoteConfigService } from "./types";

function parseConfig(data: unknown): RawRemoteConfig {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const values = data as Record<string, unknown>;
  const config: RawRemoteConfig = {};
  for (const key of Object.keys(REMOTE_CONFIG_DEFAULTS)) {
    const value = values[key];
    if (typeof value === "string" || typeof value === "boolean") config[key] = String(value);
  }
  return config;
}

export function createRemoteConfig(storage: KeyValueStore, url: string | undefined): RemoteConfigService {
  return {
    async load({ timeoutMs }) {
      if (!url?.startsWith("https://")) return {};
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      const cacheKey = `${StorageKeys.remoteConfig}:${url}`;
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`Configuration returned ${response.status}`);
        const config = parseConfig(await response.json());
        storage.set(cacheKey, JSON.stringify(config));
        return config;
      } catch {
        try {
          return parseConfig(JSON.parse(storage.getString(cacheKey) ?? "{}"));
        } catch {
          return {};
        }
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}
