import { httpsCallable } from "firebase/functions";

import type { BackendHealthService, PingResult } from "../types";
import { getBackendFunctions } from "./bootstrap";

export const firebaseBackendHealth: BackendHealthService = {
  async ping() {
    const ping = httpsCallable<Record<string, never>, PingResult>(getBackendFunctions(), "ping", { timeout: 5000 });
    const result = await ping({});
    return result.data;
  },
};
