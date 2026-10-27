import pg from "pg";
import { randomBytes, createHash } from "node:crypto";
import { promoterEmail } from "../src/domain/promoter-email";

// This adapter is intentionally local-only. Hosted delivery requires a separately configured sender and worker deployment.
export function localNotificationConfig() {
  const connectionString = process.env.MIGRATION_DATABASE_URL ?? "",
    origin = process.env.APP_ORIGIN ?? "",
    mailbox = process.env.LOCAL_MAILPIT_URL ?? "http://127.0.0.1:54324";
  try {
    for (const value of [connectionString, origin, mailbox])
      if (!["127.0.0.1", "localhost"].includes(new URL(value).hostname))
        throw new Error();
  } catch {
    throw new Error(
      "Local notifications require loopback database, app and mailbox URLs.",
    );
  }
  const inbox = new URL(mailbox);
  if (
    inbox.protocol !== "http:" ||
    inbox.username ||
    inbox.password ||
    inbox.pathname !== "/" ||
    inbox.search
  )
    throw new Error("Use the local mailbox origin only.");
  return {
    connectionString,
    origin: new URL(origin).origin,
    mailbox: inbox.origin,
  };
}
// SKIP LOCKED serializes each delivery across workers. Network attempts are bounded; retries retain a stable message ID.
export async function dispatchLocalPromoterEmails(
  maximum = 25,
  eventIds?: string[],
) {
  const config = localNotificationConfig(),
    db = new pg.Client({ connectionString: config.connectionString });
  await db.connect();
  const totals = { sent: 0, cancelled: 0, retried: 0, failed: 0 };
  try {
    if (
      !(await db.query("select private.follow_emails_enabled() enabled"))
        .rows[0].enabled
    )
      return { ...totals, paused: true };
    for (let i = 0; i < Math.min(100, maximum); i++) {
      await db.query("begin");
      try {
        const row = (
          await db.query(
            "select d.id,d.event_id,d.user_id,d.generation,d.attempts,e.kind,e.source_id,e.title,e.body,e.organization_id,p.slug,o.name,a.email,(u.status='active' and a.email_confirmed_at is not null and f.active and f.generation=d.generation and p.listed and o.status='active') eligible from private.promoter_email_deliveries d join private.promoter_notification_events e on e.id=d.event_id join app.promoter_profiles p on p.organization_id=e.organization_id join app.organizations o on o.id=p.organization_id join app.users u on u.id=d.user_id join auth.users a on a.id=u.id left join app.promoter_follows f on f.user_id=d.user_id and f.organization_id=e.organization_id where d.status='pending' and d.available_at<=now() and ($1::uuid[] is null or d.event_id=any($1::uuid[])) order by d.available_at,d.id limit 1 for update of d skip locked",
            [eventIds ?? null],
          )
        ).rows[0];
        if (!row) {
          await db.query("commit");
          break;
        }
        const publicTournament =
          row.kind !== "tournament" ||
          (
            await db.query(
              "select exists(select 1 from app.tournaments where id=$1 and visibility='public' and private.public_event(id)) allowed",
              [row.source_id],
            )
          ).rows[0].allowed;
        if (!row.eligible || !row.email || !publicTournament) {
          await db.query(
            "update private.promoter_email_deliveries set status='cancelled' where id=$1",
            [row.id],
          );
          totals.cancelled++;
          await db.query("commit");
          continue;
        }
        const token = randomBytes(32).toString("base64url"),
          unsubscribeUrl = `${config.origin}/email-preferences/${token}`;
        await db.query(
          "insert into private.promoter_email_optouts(token_hash,organization_id,user_id) values($1,$2,$3)",
          [
            createHash("sha256").update(token).digest("hex"),
            row.organization_id,
            row.user_id,
          ],
        );
        const mail = promoterEmail({
          promoter: row.name,
          kind: row.kind,
          title: row.title,
          body: row.body,
          url:
            row.kind === "tournament"
              ? `${config.origin}/t/${row.source_id}`
              : `${config.origin}/promoters/${row.slug}#update-${row.source_id}`,
          unsubscribeUrl,
        });
        // Mailpit stores messages locally; this path never invokes its external SMTP-release endpoint.
        let delivered = false;
        try {
          const response = await fetch(`${config.mailbox}/api/v1/send`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              From: {
                Email: "updates@arm-wrestling.local",
                Name: "Arm Wrestling Hub",
              },
              To: [{ Email: row.email }],
              Subject: mail.subject,
              Text: mail.text,
              HTML: mail.html,
              Headers: {
                "Message-ID": `<${row.id}@arm-wrestling.local>`,
                "List-Unsubscribe": `<${unsubscribeUrl}>`,
              },
              Tags: ["promoter-update"],
            }),
            signal: AbortSignal.timeout(8000),
          });
          delivered = response.ok;
        } catch {
          /* Provider/recipient diagnostics are deliberately excluded from logs. */
        }
        if (delivered) {
          await db.query(
            "update private.promoter_email_deliveries set status='sent',attempts=attempts+1,sent_at=now() where id=$1",
            [row.id],
          );
          totals.sent++;
        } else {
          const failed = row.attempts >= 4;
          await db.query(
            "update private.promoter_email_deliveries set status=$2,attempts=attempts+1,available_at=now()+make_interval(secs=>$3) where id=$1",
            [
              row.id,
              failed ? "failed" : "pending",
              Math.min(3600, 30 * 2 ** row.attempts),
            ],
          );
          if (failed) totals.failed++;
          else totals.retried++;
        }
        await db.query("commit");
      } catch (error) {
        await db.query("rollback");
        throw error;
      }
    }
  } finally {
    await db.end();
  }
  return { ...totals, paused: false };
}
