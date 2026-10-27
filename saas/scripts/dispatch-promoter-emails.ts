import {
  dispatchLocalPromoterEmails,
  localNotificationConfig,
} from "./promoter-mailer";

// Operator-only local mailbox pump. The web process never receives a migration/owner connection.
try {
  localNotificationConfig();
  const watch = process.argv.includes("--watch");
  do {
    const totals = await dispatchLocalPromoterEmails();
    if (totals.paused) {
      console.log("Follow emails are in the backlog; no deliveries processed.");
      break;
    }
    if (!watch || Object.values(totals).some(Boolean))
      console.log(JSON.stringify({ localMailbox: true, ...totals }));
    if (watch) await new Promise((resolve) => setTimeout(resolve, 5000));
  } while (watch);
} catch {
  console.error(
    "Local notification dispatch failed; private connection and recipient details suppressed.",
  );
  process.exitCode = 1;
}
