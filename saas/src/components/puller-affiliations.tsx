"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataForm, usePost } from "./data-form";
import type { Affiliation } from "../domain/pullers";

// Public athlete associations and private staff grants are different capabilities; this component never grants event access.
export function PullerAffiliations({
  items,
  choices,
  administrator,
}: {
  items: Affiliation[];
  choices: { organization_id: string; name: string }[];
  administrator: boolean;
}) {
  const post = usePost(),
    router = useRouter(),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  async function decide(item: Affiliation, action: string, reason?: string) {
    setBusy(item.id);
    setError("");
    try {
      const result = await post("/api/v1/affiliations", {
        action,
        id: item.id,
        expectedRevision: item.revision,
        ...(reason ? { reason } : {}),
      });
      router.refresh();
      return result;
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="card affiliation-panel">
      <h2>Pullers & promoters</h2>
      <p>
        Request a public association with your promoter. Approval adds the
        association to both profiles. It grants no staff permissions.
      </p>
      {error && (
        <p role="alert" className="form-message error">
          {error}
        </p>
      )}
      {choices.length > 0 && (
        <details>
          <summary>Request a promoter affiliation</summary>
          <DataForm
            fields={[
              {
                name: "organizationId",
                label: "Choose a promoter",
                options: choices.map((p) => ({
                  value: p.organization_id,
                  label: p.name,
                })),
              },
            ]}
            label="Request affiliation"
            onSubmit={async (v) => {
              const r = await post("/api/v1/affiliations", {
                action: "request",
                organizationId: v.organizationId,
                expectedRevision: 0,
              });
              router.refresh();
              return r;
            }}
          />
          <p className="muted">
            Your public profile is used for this request. Sample promoters are
            excluded.
          </p>
        </details>
      )}
      {items.map((item) => (
        <article className="affiliation-request" key={item.id}>
          <div>
            <h3>{item.own ? item.name : item.puller_name}</h3>
            <p>
              {item.own
                ? "Your affiliation request"
                : `Wants to associate with ${item.name}`}{" "}
              · <strong>{item.status}</strong>
            </p>
            {item.status === "approved" && (
              <Link href={`/promoters/${item.slug}`} className="text-link">
                Promoter profile
              </Link>
            )}
          </div>
          {item.own && ["pending", "approved"].includes(item.status) && (
            <button
              className="button"
              disabled={!!busy}
              onClick={() => {
                void decide(
                  item,
                  "withdraw",
                  administrator
                    ? "Withdraw my own promoter affiliation"
                    : undefined,
                ).catch(() => {});
              }}
            >
              Withdraw affiliation
            </button>
          )}
          {item.can_manage && ["pending", "approved"].includes(item.status) && (
            <DataForm
              fields={[
                ...(item.status === "pending"
                  ? [
                      {
                        name: "decision",
                        label: "Affiliation decision",
                        options: [
                          { value: "approve", label: "Approve" },
                          { value: "decline", label: "Decline" },
                        ],
                      },
                    ]
                  : []),
                ...(administrator
                  ? [
                      {
                        name: "reason",
                        label: "Reason for affiliation decision",
                        maxLength: 500,
                      },
                    ]
                  : []),
              ]}
              label={
                item.status === "pending"
                  ? "Save affiliation decision"
                  : "Remove affiliation"
              }
              onSubmit={(v) =>
                decide(
                  item,
                  item.status === "pending" ? String(v.decision) : "revoke",
                  String(
                    v.reason || "Promoter reviewed this athlete affiliation",
                  ),
                )
              }
            >
              <p className="muted">Athlete association only.</p>
            </DataForm>
          )}
        </article>
      ))}
      {!items.length && <p className="muted">No affiliation requests yet.</p>}
      <Link className="text-link" href="/organizations#promoter-application">
        Apply to create a promoter profile
      </Link>
    </section>
  );
}
