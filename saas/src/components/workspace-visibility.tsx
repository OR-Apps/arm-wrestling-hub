"use client";

import { useActionState } from "react";
import { changeWorkspaceVisibility } from "@/server/navigation-actions";

// Each switch saves one explicit value so editing Promoters cannot overwrite a concurrent Pullers change.
export function WorkspaceVisibility({
  operator,
  path,
  label,
  visible,
}: {
  operator: string;
  path: string;
  label: string;
  visible: boolean;
}) {
  const [message, action, pending] = useActionState(
    changeWorkspaceVisibility.bind(null, operator, path, !visible),
    "",
  );
  return (
    <form action={action} className="toolbar">
      <button
        type="submit"
        role="switch"
        aria-checked={visible}
        aria-label={label}
        disabled={pending}
        className="button day-mode-switch"
      >
        <span className="day-switch-track" aria-hidden="true" />
        {label} · {visible ? "Shown" : "Hidden"}
      </button>
      <span role="status" className="muted">
        {pending ? "Saving…" : message}
      </span>
    </form>
  );
}
