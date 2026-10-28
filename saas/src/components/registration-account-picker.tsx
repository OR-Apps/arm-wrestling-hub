"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useIdentityHeaders } from "./session-context";
import type { RegistrationAccount } from "../contracts/registration-workflow";

// Search only this event's authorized name projection. Selection uses its opaque ID, never the typed name.
export function RegistrationAccountPicker({
  eventId,
  selected,
  onSelect,
}: {
  eventId: string;
  selected: RegistrationAccount | null;
  onSelect: (account: RegistrationAccount | null) => void;
}) {
  const id = useId(),
    headers = useIdentityHeaders(),
    controller = useRef<AbortController | null>(null);
  const [query, setQuery] = useState(""),
    [searched, setSearched] = useState("");
  const [accounts, setAccounts] = useState<RegistrationAccount[]>([]),
    [offset, setOffset] = useState(0),
    [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => () => controller.current?.abort(), []);
  async function search(page = 0) {
    const term = page === 0 ? query.trim() : searched;
    if (term.length < 2) {
      setError("Enter at least 2 characters of a first or last name.");
      return;
    }
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    setAccounts([]);
    setHasMore(false);
    try {
      const response = await fetch(
        `/api/v1/tournaments/${eventId}/registration-accounts/search`,
        {
          method: "POST",
          cache: "no-store",
          signal: request.signal,
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ query: term, offset: page }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Account search failed.");
      if (!request.signal.aborted) {
        setAccounts(result.accounts);
        setHasMore(result.hasMore);
        setOffset(page);
        setSearched(term);
      }
    } catch (failure) {
      if (!request.signal.aborted) setError((failure as Error).message);
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="account-picker" aria-label="Existing account selection">
      {selected ? (
        <div className="notice">
          <strong>Selected account: {selected.displayName}</strong>
          <p>
            {selected.participantId
              ? "Already in this tournament. Add classes to the same competitor."
              : "This registration will be linked to their account."}
          </p>
          <button
            className="button quiet"
            type="button"
            onClick={() => onSelect(null)}
          >
            Choose another account
          </button>
        </div>
      ) : (
        <>
          <div className="field">
            <label htmlFor={id}>Search existing accounts</label>
            <input
              id={id}
              name="accountSearch"
              type="search"
              autoComplete="off"
              value={query}
              maxLength={80}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!busy) void search();
                }
              }}
            />
            <small>
              Search by first or last name. Private contact details are never
              shown. Reference samples do not have login accounts.
            </small>
          </div>
          <button
            type="button"
            className="button"
            disabled={busy || query.trim().length < 2}
            onClick={() => void search()}
          >
            {busy ? "Searching…" : "Search accounts"}
          </button>
          {searched && (
            <p role="status">
              {accounts.length
                ? `Accounts matching “${searched}”`
                : `No eligible accounts found for “${searched}”.`}
            </p>
          )}
          <ul className="account-results">
            {accounts.map((account) => (
              <li key={account.selectionId}>
                <button
                  type="button"
                  className="account-result"
                  onClick={() => onSelect(account)}
                >
                  <strong>{account.displayName}</strong>
                  <span>
                    {[account.nickname, account.state, account.country]
                      .filter(Boolean)
                      .join(" · ") || "Account profile"}
                  </span>
                  {account.participantId && (
                    <span className="tag">Already in this tournament</span>
                  )}
                  {accounts.filter(
                    (item) => item.displayName === account.displayName,
                  ).length > 1 && (
                    <small>
                      Account reference {account.selectionId.slice(-6)}
                    </small>
                  )}
                  <span className="text-link">Select account</span>
                </button>
              </li>
            ))}
          </ul>
          {(offset > 0 || hasMore) && (
            <div className="toolbar">
              <button
                type="button"
                className="button"
                disabled={busy || offset === 0}
                onClick={() => void search(Math.max(0, offset - 20))}
              >
                Previous accounts
              </button>
              <button
                type="button"
                className="button"
                disabled={busy || !hasMore || offset >= 5000}
                onClick={() => void search(offset + 20)}
              >
                More accounts
              </button>
            </div>
          )}
          <small>
            Names can match. Confirm the correct account with the puller; share
            the self-registration link if you are unsure.
          </small>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
