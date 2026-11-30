/** Service interfaces used by features. Implementations live in services/firebase etc.; fakes in services/fakes. */
import type { RawRemoteConfig } from "@/config/appConfig";

import type { PermissionsService } from "./permissions/types";
import type { KeyValueStore } from "./storage/types";

export type PingResult = {
  ok: true;
  env: "emulator" | "dev" | "prod";
  uid: string | null;
  serverTime: string;
};

export interface BackendHealthService {
  ping(): Promise<PingResult>;
}

export type AccountSession = { uid: string; email: string | null; isAnonymous: boolean };

export type SignInProvider = "apple" | "google";

export interface AccountService {
  providers: readonly SignInProvider[];
  signIn(provider: SignInProvider, linkGuest: boolean): Promise<AccountSession>;
  emailEnabled: boolean;
  requestEmailCode(email: string): Promise<void>;
  signInWithEmailCode(email: string, code: string, linkGuest: boolean): Promise<AccountSession>;
  openSession(): Promise<AccountSession>;
  signOut(): Promise<AccountSession>;
}

export interface RemoteConfigService {
  /**
   * Reads public configuration within `timeoutMs`. Offline, returns cached overrides or an empty object.
   */
  load(options: { timeoutMs: number }): Promise<RawRemoteConfig>;
}

export type CloudMediaKind = "photo" | "video";
export type CloudMediaItem = { id: string; name: string; createdAt: string };
export type CloudMediaPage = { items: CloudMediaItem[]; nextPageToken?: string };

export interface CloudMediaService {
  backup(kind: CloudMediaKind, uri: string): Promise<void>;
  list(kind: CloudMediaKind, pageToken?: string): Promise<CloudMediaPage>;
  download(kind: CloudMediaKind, item: CloudMediaItem): Promise<string>;
  remove(kind: CloudMediaKind, item: CloudMediaItem): Promise<void>;
}

export type Services = {
  cloudMedia: CloudMediaService;
  account: AccountService;
  backendHealth: BackendHealthService;
  remoteConfig: RemoteConfigService;
  permissions: PermissionsService;
  storage: KeyValueStore;
};
