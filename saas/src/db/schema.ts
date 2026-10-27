import {
  pgSchema,
  uuid,
  text,
  boolean,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";

// Typed projections complement the reviewed SQL migration; migrations remain authoritative for RLS/grants.
export const app = pgSchema("app");
export const users = app.table("users", {
  id: uuid("id").primaryKey(),
  displayName: text("display_name").notNull(),
  status: text("status").notNull(),
  isPlatformAdmin: boolean("is_platform_admin").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});
export const organizations = app.table("organizations", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});
export const memberships = app.table(
  "organization_memberships",
  {
    organizationId: uuid("organization_id").notNull(),
    userId: uuid("user_id").notNull(),
    role: text("role").notNull(),
    status: text("status").notNull(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.userId] })],
);
