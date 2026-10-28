"use client";
import { useFormReady } from "./use-form-ready";
import { useId, useRef, useState, type FormEvent } from "react";
import { useIdentityHeaders } from "./session-context";

export type InputField = {
  name: string;
  label: string;
  type?: string;
  value?: string | number | boolean;
  required?: boolean;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: string;
  hint?: string;
  maxLength?: number;
  readOnly?: boolean;
};
export type Reply = {
  message?: string;
  redirect?: string;
  revision?: number;
  [key: string]: unknown;
};
// Keep the same request key for an identical retry after a lost acknowledgement.
export class ClientRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export function usePost() {
  const identityHeaders = useIdentityHeaders(),
    retry = useRef<{ body: string; key: string } | null>(null);
  return async (endpoint: string, payload: unknown): Promise<Reply> => {
    const body = JSON.stringify(payload);
    if (retry.current?.body !== endpoint + body)
      retry.current = { body: endpoint + body, key: crypto.randomUUID() };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": retry.current.key,
        ...identityHeaders,
      },
      body,
    });
    const result = await response.json();
    if (!response.ok)
      throw new ClientRequestError(
        result.error ?? "Unable to complete this request.",
        response.status,
      );
    retry.current = null;
    return result;
  };
}
// Accessible, compact forms share error handling; each feature supplies its own typed command construction.
export function DataForm({
  fields,
  label,
  onSubmit,
  children,
  onFieldChange,
}: {
  fields: InputField[];
  label: string;
  onSubmit: (values: Record<string, string | boolean>) => Promise<Reply | void>;
  children?: React.ReactNode;
  onFieldChange?: (name: string, value: string | boolean) => void;
}) {
  const ready = useFormReady();
  const id = useId(),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setFailed(false);
    const raw = new FormData(event.currentTarget),
      values: Record<string, string | boolean> = {};
    for (const [key, value] of raw) values[key] = String(value);
    for (const field of fields)
      if (field.type === "checkbox") values[field.name] = raw.has(field.name);
    try {
      const result = await onSubmit(values);
      setMessage(result?.message ?? "Saved.");
      if (result?.redirect) window.location.assign(result.redirect);
    } catch (error) {
      setFailed(true);
      setMessage((error as Error).message || "Connection failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form method="post" className="action-form" onSubmit={submit}>
      <fieldset className="action-fields" disabled={!ready}>
        {fields.map((field) => (
          <div
            className={`field${field.type === "checkbox" ? " checkbox-field" : ""}`}
            key={field.name}
          >
            {field.type === "checkbox" ? (
              <label>
                <input
                  type="checkbox"
                  name={field.name}
                  defaultChecked={Boolean(field.value)}
                  onChange={(event) =>
                    onFieldChange?.(field.name, event.target.checked)
                  }
                  required={field.required ?? false}
                />
                {field.label}
              </label>
            ) : (
              <>
                <label htmlFor={`${id}-${field.name}`}>{field.label}</label>
                {field.options ? (
                  <select
                    id={`${id}-${field.name}`}
                    name={field.name}
                    defaultValue={String(field.value ?? "")}
                    onChange={(event) =>
                      onFieldChange?.(field.name, event.target.value)
                    }
                    required={field.required ?? true}
                  >
                    {field.options.map((option) => (
                      <option value={option.value} key={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    id={`${id}-${field.name}`}
                    name={field.name}
                    defaultValue={String(field.value ?? "")}
                    rows={4}
                    onChange={(event) =>
                      onFieldChange?.(field.name, event.target.value)
                    }
                    maxLength={field.maxLength ?? 4000}
                    required={field.required ?? true}
                  />
                ) : (
                  <input
                    id={`${id}-${field.name}`}
                    name={field.name}
                    type={field.type ?? "text"}
                    readOnly={field.readOnly}
                    onChange={(event) =>
                      onFieldChange?.(field.name, event.target.value)
                    }
                    defaultValue={String(field.value ?? "")}
                    required={field.required ?? true}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    maxLength={field.maxLength ?? 254}
                  />
                )}
              </>
            )}
            {field.hint && <small>{field.hint}</small>}
          </div>
        ))}
        {children}
        <button className="button primary" disabled={pending}>
          {pending ? "Please wait…" : label}
        </button>
      </fieldset>
      <p
        className={failed ? "form-message error" : "form-message"}
        role={failed ? "alert" : "status"}
      >
        {message}
      </p>
    </form>
  );
}
export const options = (values: readonly string[]) =>
  values.map((value) => ({ value, label: value.replaceAll("_", " ") }));
export const reasonField: InputField = {
  name: "reason",
  label: "Reason for this action",
  maxLength: 500,
  hint: "Recorded in the audit history; at least 8 characters.",
};
