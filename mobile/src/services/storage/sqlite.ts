import Storage from "expo-sqlite/kv-store";

import type { KeyValueStore } from "./types";

function get(key: string): unknown {
  const raw = Storage.getItemSync(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export const sqliteStore: KeyValueStore = {
  getString(key) {
    const value = get(key);
    return typeof value === "string" ? value : undefined;
  },
  getBoolean(key) {
    const value = get(key);
    return typeof value === "boolean" ? value : undefined;
  },
  set: (key, value) => Storage.setItemSync(key, JSON.stringify(value)),
  remove: (key) => Storage.removeItemSync(key),
};
