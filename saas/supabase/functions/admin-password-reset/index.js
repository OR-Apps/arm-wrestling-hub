// This isolated Auth worker accepts a single-use, server-issued ticket. The broad
// Auth administration key stays inside Supabase and is never sent to the web app.
Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  try {
    const ticket = request.headers.get("X-Reset-Ticket") || "";
    if (!/^[a-f0-9]{64}$/.test(ticket))
      return new Response(null, { status: 403 });
    const origin = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const headers = {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    };
    const hash = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ticket)),
    );
    const claim = await fetch(
      origin + "/rest/v1/rpc/claim_direct_password_reset",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          ticket_digest: Array.from(hash, (b) =>
            b.toString(16).padStart(2, "0"),
          ).join(""),
        }),
      },
    );
    const id = claim.ok && (await claim.json());
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
      return new Response(null, { status: 403 });
    const { password } = await request.json();
    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128
    )
      return new Response(null, { status: 400 });
    const result = await fetch(origin + "/auth/v1/admin/users/" + id, {
      method: "PUT",
      headers,
      body: JSON.stringify({ password }),
    });
    return new Response(null, { status: result.ok ? 204 : result.status });
  } catch {
    return new Response(null, { status: 503 });
  }
});
