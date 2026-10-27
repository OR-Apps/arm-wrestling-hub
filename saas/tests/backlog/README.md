# Deferred follow-email regression suite

The owner explicitly moved follow emails to Backlog on27October2026. The default application/SQL/worker gate is off, and ordinary CI tests prove it stays off. The previous delivery suite is preserved here; it is outside the default integration runner and never runs automatically.

For a future explicitly requested local regression run, create fresh synthetic base fixtures using `tests/integration/security.ts`, then run this file with pinned Node24, `--conditions=react-server --env-file=.env.local --import tsx` and `--allow-backlog-email-test`. It refuses remote endpoints, temporarily enables only the local database flag and restores its previous value in `finally`. Do not run it against owner data or use it as authorization to enable hosted delivery. Source history also retains the old email browser flow.
