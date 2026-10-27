"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type SessionView = { id: string; supportId?: string } | null;
const SessionContext = createContext<SessionView>(null);
export function SessionProvider({
  identity,
  children,
}: {
  identity: SessionView;
  children: ReactNode;
}) {
  return (
    <SessionContext.Provider value={identity}>
      {children}
    </SessionContext.Provider>
  );
}
// Non-secret intent headers prevent a stale support tab from silently submitting as its restored administrator.
export function useIdentityHeaders(): Record<string, string> {
  const actor = useContext(SessionContext);
  return actor
    ? { "X-Acting-User": actor.id, "X-Support-Session": actor.supportId ?? "" }
    : {};
}
export function SupportBanner({
  subject,
  administrator,
  expiresAt,
  reason,
}: {
  subject?: string;
  administrator?: string;
  expiresAt?: string;
  reason?: string;
}) {
  const [remaining, setRemaining] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!expiresAt) return;
    const update = () => {
      const seconds = Math.ceil(
        (new Date(expiresAt).getTime() - Date.now()) / 1000,
      );
      if (seconds <= 0) {
        window.location.reload();
        return;
      }
      setRemaining(`${Math.ceil(seconds / 60)} min remaining`);
    };
    update();
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  return (
    <section
      className="support-banner"
      aria-label="Administrator support session"
    >
      <div>
        <strong>
          {subject
            ? `Acting as ${subject} · actions enabled`
            : "Support session expired or revoked"}
        </strong>
        <small>
          {subject
            ? `${administrator} · ${remaining}. Reason: ${reason}`
            : "End support to return to your administrator account."}
        </small>
        <small>
          Account security and platform-role changes are unavailable during
          support.
        </small>
      </div>
      <button
        className="button"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          try {
            const response = await fetch("/api/v1/support/end", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}",
            });
            if (!response.ok) throw new Error();
            // Replace the whole page so no stale effective-identity state survives the boundary.
            window.location.replace(
              new URL("/users", window.location.origin).href,
            );
          } catch {
            setError("Unable to end support. Try again.");
            setPending(false);
          }
        }}
      >
        {pending ? "Ending…" : "End support session"}
      </button>
      {error && <span role="alert">{error}</span>}
    </section>
  );
}
