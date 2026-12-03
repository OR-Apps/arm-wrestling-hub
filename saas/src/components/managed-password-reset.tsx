"use client";

import { useState, type FormEvent } from "react";
import { useFormReady } from "./use-form-ready";
import { minimumPasswordLength } from "../contracts/password-policy";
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
            {/* The shared field layout keeps labels above controls, including on phones. */}
            <div className="field">
              <label htmlFor="managed-reset-method">Reset method</label>
              <select
                id="managed-reset-method"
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
            </div>
            {method === "direct" && (
              <>
                <div className="field">
                  <label htmlFor="managed-reset-password">New password</label>
                  <input
                    id="managed-reset-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={minimumPasswordLength}
                    maxLength={128}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="managed-reset-confirmation">
                    Confirm new password
                  </label>
                  <input
                    id="managed-reset-confirmation"
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    minLength={minimumPasswordLength}
                    maxLength={128}
                    required
                  />
                </div>
                <small>
                  Use at least {minimumPasswordLength} characters. The new
                  password takes effect immediately.
                </small>
              </>
            )}
            <div className="field">
              <label htmlFor="managed-reset-reason">
                Reason for password reset
              </label>
              <input
                id="managed-reset-reason"
                name="reason"
                minLength={8}
                maxLength={500}
                aria-describedby="managed-reset-reason-hint"
                required
              />
              <small id="managed-reset-reason-hint">
                The reason is recorded in the audit history.
              </small>
            </div>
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
