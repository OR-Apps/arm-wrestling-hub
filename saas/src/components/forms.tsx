"use client";
import { BirthDateField } from "./birth-date-input";
import { birthDateIso } from "../domain/birth-date";
import { useId, useState } from "react";
import { useFormReady } from "./use-form-ready";
import type { FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useIdentityHeaders } from "./session-context";
import { ContactPhone } from "./contact-phone";
import { normalizeContactPhone } from "@/domain/contact-phone";
import type { CountryCode } from "libphonenumber-js/min";

export type Field = {
  name: string;
  label: string;
  type?: string;
  value?: string;
  required?: boolean;
  hint?: string;
  minLength?: number;
  maxLength?: number;
  autoComplete?: string;
  options?: (string | { value: string; label: string })[];
};

// Shared accessible forms keep pending, validation and server failures consistent across account/admin screens.
export function ActionForm({
  endpoint,
  fields,
  label,
  fixed = {},
  refresh = false,
}: {
  endpoint: string;
  fields: Field[];
  label: string;
  fixed?: Record<string, unknown>;
  refresh?: boolean;
}) {
  const prefix = useId();
  const ready = useFormReady();
  const identityHeaders = useIdentityHeaders();
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setMessage("");
    setFailed(false);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (
      values.confirmPassword !== undefined &&
      values.password !== values.confirmPassword
    ) {
      setMessage("Passwords must match.");
      setFailed(true);
      setPending(false);
      return;
    }
    delete values.confirmPassword;
    try {
      // Keep the existing private API date format while users type digits instead of operating a date picker.
      for (const field of fields.filter((item) => item.type === "birth-date"))
        values[field.name] = birthDateIso(String(values[field.name] ?? ""));
      // Country selectors are presentation helpers; the API still receives only an optional private E.164 contact.
      for (const field of fields.filter((item) => item.type === "phone")) {
        try {
          values[field.name] = normalizeContactPhone(
            String(values[field.name] ?? ""),
            String(values[`${field.name}Country`]) as CountryCode,
          );
          delete values[`${field.name}Country`];
        } catch (error) {
          const input = form.elements.namedItem(field.name) as HTMLInputElement;
          input.setCustomValidity(
            error instanceof Error ? error.message : "Check your phone number.",
          );
          input.reportValidity();
          throw error;
        }
      }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...identityHeaders },
        body: JSON.stringify({ ...values, ...fixed }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to complete this request.");
      setMessage(result.message || "Saved.");
      if (result.redirect) window.location.assign(result.redirect);
      else if (refresh) window.location.reload();
    } catch (error) {
      setFailed(true);
      setMessage(
        error instanceof Error
          ? error.message
          : "Connection failed. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="action-form">
      <fieldset className="action-fields" disabled={!ready}>
        {fields.map((field) => (
          <div className="field" key={field.name}>
            {field.type !== "phone" && (
              <label htmlFor={`${prefix}-${field.name}`}>{field.label}</label>
            )}
            {field.type === "birth-date" ? (
              <BirthDateField
                id={`${prefix}-${field.name}`}
                name={field.name}
                value={String(field.value ?? "")}
                required={field.required ?? false}
              />
            ) : field.type === "phone" ? (
              <ContactPhone
                id={`${prefix}-${field.name}`}
                name={field.name}
                value={field.value}
                required={field.required ?? false}
                hintId={field.hint ? `${prefix}-${field.name}-hint` : undefined}
              />
            ) : field.type === "textarea" ? (
              <textarea
                id={`${prefix}-${field.name}`}
                name={field.name}
                defaultValue={field.value}
                required={field.required ?? true}
                minLength={field.minLength}
                maxLength={field.maxLength ?? 2000}
                rows={4}
              />
            ) : field.options ? (
              <select
                id={`${prefix}-${field.name}`}
                name={field.name}
                defaultValue={field.value}
              >
                {field.options.map((option) => {
                  const value =
                    typeof option === "string" ? option : option.value;
                  return (
                    <option key={value} value={value}>
                      {typeof option === "string" ? option : option.label}
                    </option>
                  );
                })}
              </select>
            ) : (
              <input
                id={`${prefix}-${field.name}`}
                name={field.name}
                type={field.type || "text"}
                defaultValue={field.value}
                required={field.required ?? true}
                minLength={field.minLength}
                maxLength={field.maxLength ?? 254}
                autoComplete={field.autoComplete}
                aria-describedby={
                  field.hint ? `${prefix}-${field.name}-hint` : undefined
                }
              />
            )}
            {field.hint && (
              <small id={`${prefix}-${field.name}-hint`}>{field.hint}</small>
            )}
          </div>
        ))}
        <button
          className="button primary"
          disabled={pending || !ready}
          type="submit"
        >
          {pending ? "Please wait…" : label}
        </button>
      </fieldset>
      <p
        className={failed ? "form-message error" : "form-message"}
        role={failed ? "alert" : "status"}
        aria-live="polite"
      >
        {message}
      </p>
    </form>
  );
}

// Token handling stays on the server; social redirects are obtained through the same origin-checked adapter.
export function SocialButtons({
  enabled,
  nextDestination = "/dashboard",
}: {
  enabled: string[];
  nextDestination?: string;
}) {
  const [error, setError] = useState("");
  async function start(provider: string) {
    setError("");
    try {
      const response = await fetch("/api/v1/auth/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, next: nextDestination }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.assign(data.redirect);
    } catch {
      setError("Unable to start social sign-in. Please try email sign-in.");
    }
  }
  return (
    <div className="social-options">
      {[
        { code: "google", name: "Google", icon: "google.svg" },
        { code: "facebook", name: "Facebook", icon: "facebook.svg" },
        { code: "azure", name: "Microsoft", icon: "microsoft.svg" },
      ].map((provider) => (
        <button
          key={provider.code}
          type="button"
          className="button social"
          disabled={!enabled.includes(provider.code)}
          onClick={() => start(provider.code)}
        >
          <Image
            src={`/brands/${provider.icon}`}
            width={20}
            height={20}
            alt=""
            unoptimized
          />
          Continue with {provider.name}
          {!enabled.includes(provider.code) && <small>Coming soon</small>}
        </button>
      ))}
      {!enabled.length && (
        <small>Social sign-in is coming soon. Continue with email below.</small>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

// Explicit sign-out deletes the server session cookies and returns to the public sign-in page.
export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const router = useRouter();
  return (
    <button
      className="button quiet"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          const response = await fetch("/api/v1/auth/sign-out", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          });
          if (!response.ok) throw new Error();
          router.push("/sign-in");
          router.refresh();
        } catch {
          setPending(false);
          window.alert("Unable to sign out. Please try again.");
        }
      }}
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

// Appearance is the only browser-persisted preference; it contains no account or session data.
export function ThemeToggle() {
  return (
    <button
      className="button icon-button"
      aria-label="Toggle light or dark appearance"
      onClick={() => {
        const light = document.documentElement.dataset.theme !== "light";
        document.documentElement.dataset.theme = light ? "light" : "dark";
        try {
          localStorage.setItem("hub-appearance", light ? "light" : "dark");
        } catch {
          /* Appearance works without browser storage. */
        }
      }}
    >
      ◐
    </button>
  );
}
