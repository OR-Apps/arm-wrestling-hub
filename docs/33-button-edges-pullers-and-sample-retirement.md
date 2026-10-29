# Button edges, Pullers and sample-event retirement

The owner requested this patch on 28 October 2026 using TerraShade CSS and button screenshots. Candidate **v0.8.1** fixes gradient edges, changes tournament-facing Entrants labels to **Pullers**, and retires the independent sample-event catalog. Production remains v0.8.0 until the checked release is published. The owner separately and explicitly chose to move the completed DEMO rehearsal to recoverable Trash.

## Buttons and terminology

The primary gradient previously used the default padding-box origin with a transparent 1px border and repeating background. Its opposite endpoint repeated into that border: the leftmost pixel was violet next to cyan, and the rightmost pixel was cyan next to violet. The supplied reference resets its button border, avoiding that condition. Shared gradients now paint once across the border box (`no-repeat border-box`), including primary/hover actions, selected pills, navigation, tabs and small scoring controls. The approved palette, geometry, dark default, saved light appearance, readable text and keyboard focus stay intact.

Tournament tabs and registration/review copy now say Pullers. Internal entrant identifiers and existing `/entrants` links remain compatible. This presentation change grants no permission and changes no registration or bracket command. The browser regression compares actual adjacent edge pixels at rest and on hover in both themes; it would detect the reported swapped endpoint colors.

## Retired catalog and preserved records

The discovery page no longer offers Browse sample events. `/events` redirects to `/tournaments`; old `/events/{sample-id}` links return 404 rather than mapping sample identities into real events. The application has no sample-event query path. Clearly labeled puller reference samples and promoter profiles remain available.

New immutable migration `20261029041045_retire_sample_event_catalog.sql` deletes only `app.sample_events`, after refusing unexpected foreign-key dependencies, and records the deleted count in the audit trail. Real tournaments, entries, matches, profiles, contact data and sample pullers live separately and are untouched. The retained table has a false SELECT policy so the previous app version can read an empty catalog during rollout. A fixed-search-path trigger rejects future inserts/updates, including older operator imports. The new importer accepts puller files only and rejects `--events`. Raw ignored source folders are preserved, never committed or silently rewritten.

The local ledger contains 23 migrations. Hosted application remains at its previous baseline until the reviewed operator rollout; that transaction requires all 22 exact prior migration fingerprints, records the new fingerprint and audits the operation. No applied migration or published tag is edited. This catalog has no public REST endpoint; the tournament API and its existing contracts are unchanged.

## Explicitly authorized DEMO cleanup

The owner answered “Also move the DEMO tournament to Trash.” The existing administrator used the normal attributed, revision-checked application command, with confirmation and an idempotency key. The exact completed rehearsal from [guide 28](28-render-tournament-rehearsal.md) is now in Trash: revision **45 → 46**, completed status retained, **10 entries and two brackets preserved**. Its normal snapshot returns 404 and it is absent from active lists. It can be restored through the existing guarded Trash workflow; no permanent tournament deletion occurred.

A fresh app-authorized baseline verifies that the other real tournament's status, revision, divisions, entries and bracket hashes are unchanged. Historical references to the DEMO being active/unlisted at revision 45 describe the earlier rehearsal, superseded by this explicit cleanup. No other tournament or account was changed. Private snapshots, request intent and browser artifacts remain ignored.

## Validation and rollout

Local production build, types, lint, format and SQL lint pass. Unit checks pass **206 cases**, including **132 frozen Flask graphs**. Database acceptance passes **134 checks plus historical imports**, including puller-only imports, homonym preservation, unchanged sources, retired anonymous reads and rejected catalog writes. All 21 browser flows pass, including rest/hover pixel checks in dark/light themes, Pullers tabs, retired routes, retained puller samples and both-arm tournament operations. Hosted public baseline confirms 292 sample events and 113 sample pullers; the operator dry run proposes only the one reviewed catalog cleanup. Hosted rollout and release checks remain pending.

Follow emails, MFA and signup confirmation remain deferred. The separately blocked pending signup remains untouched. No credential, Auth setting, administrator grant, framework or package dependency was changed. Package/lock JSON changes only the patch version and cannot contain comments. Real-event cutover, physical event-day, load/concurrency and restore acceptance remain separate gates.
