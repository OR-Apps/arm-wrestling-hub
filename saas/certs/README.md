# Supabase database trust

`supabase-root-2021.crt` is a public CA certificate, not a private key. Source: https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt . Subject: Supabase Root 2021 CA; expires 26 April 2031. SHA-256 fingerprint: `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`.

The server loads this trust root only for Supabase database/pooler hostnames. Remote connections always verify the chain and hostname. Other providers use Node's system trust. URI SSL parameters are removed before passing explicit verified TLS settings to pg, whose URI parser otherwise replaces the CA. Local loopback connections retain their existing isolated development configuration. See [Supabase SSL documentation](https://supabase.com/docs/guides/platform/ssl-enforcement).
