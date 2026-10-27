// Escape every public text field; email content contains one recipient's opt-in links and no follower roster/contact list.
const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function promoterEmail(input: {
  promoter: string;
  kind: string;
  title: string;
  body: string;
  url: string;
  unsubscribeUrl: string;
}) {
  const kind =
    input.kind === "tournament"
      ? "New tournament"
      : input.kind === "event"
        ? "Community event"
        : "Promoter update";
  const subject = `${input.promoter}: ${input.title}`
    .replace(/[\r\n]/g, " ")
    .slice(0, 220);
  const text = `${kind} from ${input.promoter}\n\n${input.title}\n\n${input.body}\n\nView the update: ${input.url}\n\nYou received this because you follow ${input.promoter} on Arm Wrestling Hub.\nStop these updates: ${input.unsubscribeUrl}`;
  const html = `<!doctype html><html><body style="margin:0;background:#f3f3fa;font-family:Arial,sans-serif;color:#202c3b"><main style="max-width:600px;margin:30px auto;background:white;padding:36px;border-radius:16px"><p style="color:#6050bd;font-weight:bold;letter-spacing:1px">ARM WRESTLING HUB</p><p>${escape(kind)} · ${escape(input.promoter)}</p><h1 style="font-size:26px">${escape(input.title)}</h1><p style="line-height:1.8;white-space:pre-wrap">${escape(input.body)}</p><p style="margin:30px 0"><a style="padding:14px 20px;border-radius:8px;background:#6050bd;color:white;text-decoration:none" href="${escape(input.url)}">View the update</a></p><hr style="border:0;border-top:1px solid #e1e1ed"><p style="font-size:12px;line-height:1.7;color:#657087">You follow ${escape(input.promoter)} on Arm Wrestling Hub.<br><a href="${escape(input.unsubscribeUrl)}">Stop these email updates</a></p></main></body></html>`;
  return { subject, text, html };
}
