// FAKE authentication (KAN-6): any non-empty email and password "signs in".
// It only gates the UI and protects nothing. This module is the swap point for
// real auth: signIn() will call the backend and getSession() will read the real
// session. Callers (LoginForm, AuthGate) should not need to change.

export const SESSION_KEY = "prelegal.session";

export type Session = { email: string };

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export async function signIn(email: string, password: string): Promise<Session> {
  const trimmed = email.trim();
  if (!trimmed || !password) throw new Error("Enter your email and password.");
  const session: Session = { email: trimmed };
  window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}
