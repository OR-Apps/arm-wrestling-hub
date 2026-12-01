"use client";
import { useEffect, useState } from "react";
import { ReadyMatchList } from "./ready-match-list";
import type { ReadyBoard } from "../domain/ready-matches";

// Poll committed revisions independently of the manager window. Keep the last readable
// queue during network outages, and clear it if the event is no longer accessible.
export function ReadyMatchDisplay({
  initial,
  endpoint,
}: {
  initial: ReadyBoard;
  endpoint: string;
}) {
  const [board, setBoard] = useState<ReadyBoard | null>(initial);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const lifetime = new AbortController();
    let tag = "",
      running = false;
    async function update() {
      if (running || document.hidden) return;
      running = true;
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          credentials: "omit",
          headers: tag ? { "If-None-Match": tag } : {},
          signal: AbortSignal.any([
            lifetime.signal,
            AbortSignal.timeout(10000),
          ]),
        });
        if (lifetime.signal.aborted) return;
        if ([401, 403, 404, 410].includes(response.status)) {
          tag = "";
          setBoard(null);
        } else if (response.status !== 304) {
          if (!response.ok) throw new Error();
          const next: ReadyBoard = await response.json();
          if (lifetime.signal.aborted) return;
          setBoard(next);
          tag = response.headers.get("ETag") ?? "";
        }
        setOffline(false);
      } catch {
        if (!lifetime.signal.aborted) setOffline(true);
      } finally {
        running = false;
      }
    }
    void update();
    const timer = window.setInterval(update, 2500);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      lifetime.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [endpoint]);
  return (
    <main className="ready-match-display">
      {board && <p className="muted">{board.tournament}</p>}
      <h1>Upcoming &amp; ready matches</h1>
      <div role="status">
        {offline && "Connection lost. Waiting to reconnect."}
        {!offline && !board && "This tournament display is unavailable."}
      </div>
      {board && <ReadyMatchList matches={board.matches} />}
    </main>
  );
}
