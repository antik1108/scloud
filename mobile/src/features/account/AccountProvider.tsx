import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import { toUserMessage } from "@/lib/errors";
import { useServices } from "@/services/ServicesProvider";
import type { AccountSession, SignInProvider } from "@/services/types";

type AccountState =
  { status: "loading" } | { status: "ready"; session: AccountSession } | { status: "error"; message: string };

const AccountContext = createContext<{
  state: AccountState;
  retry: () => void;
  providers: readonly SignInProvider[];
  signIn: (provider: SignInProvider, linkGuest: boolean) => void;
  emailEnabled: boolean;
  requestEmailCode: (email: string) => Promise<void>;
  signInWithEmailCode: (email: string, code: string, linkGuest: boolean) => Promise<void>;
  signOut: () => void;
} | null>(null);

export function AccountProvider({ children }: PropsWithChildren) {
  const { account } = useServices();
  const [state, setState] = useState<AccountState>({ status: "loading" });
  const pending = useRef(false);

  const run = useCallback(async (action: () => Promise<AccountSession>) => {
    if (pending.current) return;
    pending.current = true;
    try {
      setState({ status: "ready", session: await action() });
    } catch (error) {
      setState({ status: "error", message: toUserMessage(error) });
    } finally {
      pending.current = false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(() => {
      if (mounted) return run(() => account.openSession());
    });
    return () => {
      mounted = false;
    };
  }, [account, run]);

  function start(action: () => Promise<AccountSession>) {
    if (pending.current) return;
    setState({ status: "loading" });
    void run(action);
  }

  return (
    <AccountContext.Provider
      value={{
        state,
        retry: () => start(() => account.openSession()),
        providers: account.providers,
        signIn: (provider, linkGuest) => start(() => account.signIn(provider, linkGuest)),
        emailEnabled: account.emailEnabled,
        requestEmailCode: (email) => account.requestEmailCode(email),
        signInWithEmailCode: async (email, code, linkGuest) => {
          if (pending.current) throw new Error("Account request in progress");
          pending.current = true;
          try {
            setState({ status: "ready", session: await account.signInWithEmailCode(email, code, linkGuest) });
          } finally {
            pending.current = false;
          }
        },
        signOut: () => start(() => account.signOut()),
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount must be used inside <AccountProvider>");
  return account;
}
