"use client";
import { useState } from "react";
import { DataForm, options, reasonField, usePost } from "./data-form";
import { ManagedPasswordReset } from "./managed-password-reset";

export type ManagedUser = {
  id: string;
  display_name: string;
  email: string;
  status: string;
  is_platform_admin: boolean;
  authority_version: number;
};
// Administrators can search and change current authority; no credential, token, or password is returned by this UI.
export function UserDirectory({
  initial,
  promoters,
}: {
  initial: ManagedUser[];
  promoters: { id: string; name: string }[];
}) {
  const [users, setUsers] = useState(initial),
    [selected, setSelected] = useState<ManagedUser | null>(null),
    [search, setSearch] = useState(""),
    [offset, setOffset] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const post = usePost();
  async function load(start: number) {
    setLoading(true);
    setSelected(null);
    try {
      const result = await post("/api/v1/users/search", {
        search,
        offset: start,
      });
      setUsers(result.users as ManagedUser[]);
      setOffset(start);
      setSelected(null);
      setError("");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="stack">
      <section className="card">
        <h2>All users</h2>
        <div className="toolbar">
          <label htmlFor="user-search">Search names or emails</label>
          <input
            id="user-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={100}
          />
          <button
            className="button primary"
            disabled={loading}
            onClick={() => load(0)}
          >
            Search users
          </button>
          <button
            className="button"
            disabled={!offset}
            onClick={() => load(Math.max(0, offset - 50))}
          >
            Previous page
          </button>
          <button
            className="button"
            disabled={users.length < 50}
            onClick={() => load(offset + 50)}
          >
            Next page
          </button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Account</th>
                <th>Platform role</th>
                <th>Manage</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.display_name}</td>
                  <td>{user.email}</td>
                  <td>{user.status}</td>
                  <td>
                    {user.is_platform_admin ? "Administrator" : "Standard user"}
                  </td>
                  <td>
                    <button
                      className="button quiet"
                      disabled={loading}
                      aria-label={`Manage ${user.display_name} · ${user.email}`}
                      onClick={() => setSelected(user)}
                    >
                      Manage {user.display_name}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <div className="grid two">
          <section className="card">
            <h2>Manage {selected.display_name}</h2>
            <p className="muted">
              {selected.email}. Deactivation removes access without deleting
              tournament history.
            </p>
            <DataForm
              key={selected.id}
              fields={[
                {
                  name: "displayName",
                  label: "Display name",
                  value: selected.display_name,
                  maxLength: 100,
                },
                {
                  name: "status",
                  label: "Account status",
                  options: options(["active", "deactivated"]),
                  value: selected.status,
                },
                {
                  name: "isPlatformAdmin",
                  label: "Full platform administrator",
                  type: "checkbox",
                  value: selected.is_platform_admin,
                },
                reasonField,
              ]}
              label="Save user access"
              onSubmit={async (values) => {
                const reply = await post(`/api/v1/users/${selected.id}`, {
                  ...values,
                  expectedVersion: selected.authority_version,
                });
                await load(offset);
                return reply;
              }}
            />
          </section>
          <ManagedPasswordReset key={selected.id} user={selected} />
          <section className="card">
            <h2>Promoter membership</h2>
            <p className="muted">
              Roles apply only to the selected promoter. Assign another owner
              before removing the last active owner.
            </p>
            <DataForm
              key={selected.id}
              fields={[
                {
                  name: "organizationId",
                  label: "Promoter",
                  options: promoters.map((p) => ({
                    value: p.id,
                    label: p.name,
                  })),
                },
                {
                  name: "role",
                  label: "Promoter role",
                  options: options([
                    "scorekeeper",
                    "director",
                    "admin",
                    "owner",
                  ]),
                },
                {
                  name: "status",
                  label: "Membership status",
                  options: options(["active", "revoked"]),
                },
                reasonField,
              ]}
              label="Save promoter role"
              onSubmit={(values) =>
                post("/api/v1/memberships", { ...values, userId: selected.id })
              }
            />
          </section>
          <section className="card">
            <h2>Impersonate for testing</h2>
            {!selected.is_platform_admin && selected.status === "active" ? (
              <>
                <p className="muted">
                  A 15-minute session uses this user’s current permissions.
                  Actions are enabled and attributed to you. Password,
                  account-security and platform-role changes are blocked.
                </p>
                <DataForm
                  fields={[reasonField]}
                  label={`Start support as ${selected.display_name}`}
                  onSubmit={(values) =>
                    post("/api/v1/support/start", {
                      userId: selected.id,
                      reason: values.reason,
                    })
                  }
                />
              </>
            ) : (
              <p className="notice">
                Support sessions can target active standard users. Administrator
                accounts cannot be impersonated.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
