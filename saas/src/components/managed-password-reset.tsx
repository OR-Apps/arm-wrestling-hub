"use client";

import { useState, type FormEvent } from "react";
import { useFormReady } from "./use-form-ready";
import { useIdentityHeaders } from "./session-context";
import type { ManagedUser } from "./user-directory";

// Keep passwords in native masked inputs. Switching users remounts this form;
// reset requests never enter the general command retry buffer.
export function ManagedPasswordReset({ user }: { user: ManagedUser }) {
  const ready = useFormReady(),
    headers = useIdentityHeaders();
  const [method, setMethod] = useState<"email" | "direct">("email"),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    setMessage("");
    const form = event.currentTarget,
      fields = new FormData(form);
    if (
      method === "direct" &&
      fields.get("password") !== fields.get("confirmation")
    ) {
      setError("The passwords must match.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch(
        "/api/v1/users/" + user.id + "/password-reset",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({
            method,
            expectedVersion: user.authority_version,
            reason: fields.get("reason"),
            ...(method === "direct"
              ? { password: fields.get("password") }
              : {}),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "The password reset could not be completed.",
        );
      form.reset();
      setMessage(result.message);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to confirm the reset. Check the account before retrying.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="card">
      <h2>Password reset</h2>
      <p>
        {user.display_name} · {user.email}
      </p>
      {user.status === "active" ? (
        <form method="post" className="action-form" onSubmit={submit}>
          <fieldset disabled={!ready || pending} className="action-fields">
            <label>
              Reset method
              <select
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value === "direct" ? "direct" : "email");
                  setMessage("");
                  setError("");
                }}
              >
                <option value="email">Email a reset link</option>
                <option value="direct">Set a new password</option>
              </select>
            </label>
            {method === "direct" && (
              <>
                <label>
                  New password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </label>
                <small>
                  Use at least 12 characters. The new password takes effect
                  immediately.
                </small>
              </>
            )}
            <label>
              Reason for password reset
              <input name="reason" minLength={8} maxLength={500} required />
            </label>
            <small>The reason is recorded in the audit history.</small>
            <button type="submit" className="button primary">
              {pending
                ? "Submitting…"
                : method === "email"
                  ? "Send reset email"
                  : "Set new password"}
            </button>
          </fieldset>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <p role="status">{message}</p>
        </form>
      ) : (
        <p>Password resets are available for active accounts.</p>
      )}
    </section>
  );
}
