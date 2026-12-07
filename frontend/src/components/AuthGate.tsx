"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { getSession } from "@/lib/auth/session";

// sessionStorage has no change events within a tab; the gate only needs the value on load.
const subscribe = () => () => {};
const hasSession = () => getSession() !== null;
const serverSnapshot = () => false;

/**
 * Client-side gate: a static export has no server to check sessions, so the
 * page renders nothing until the browser confirms a session, and sends the
 * user to the login page otherwise.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const signedIn = useSyncExternalStore(subscribe, hasSession, serverSnapshot);

  useEffect(() => {
    if (!hasSession()) router.replace("/login/");
  }, [router]);

  return signedIn ? <>{children}</> : null;
}
