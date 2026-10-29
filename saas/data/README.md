# Local sample promoter profiles

`sample-promoters.json` curates the 28 profiles supplied by the owner in `additional_AW_data/promoters.csv`, originally from [AERS](https://www.aersarm.com/promoters). Standard JSON contains public names/descriptions, locations, social navigation URLs and local logo paths; it deliberately excludes external IDs, `owned`/`requestPending` claims and private account contacts. It creates no user accounts or permissions.

The 25 supplied logo files are copied unchanged into `public/promoter-logos/`, matching by slug because CSV `logoFile` names differ from the supplied filenames. Three profiles use the initials fallback. Brands remain their owners' marks; these are labeled sample profiles, not verified affiliations or claimed memberships.

Run `npm run db:seed:promoters` explicitly in local development. The script rejects hosted databases and preserves existing slugs/grants. Real hosted profile publication and production data imports remain separate deliberate operations. Raw supplied data remains ignored and unchanged.


As of v0.8.1 the separate event catalog is retired. The sample importer accepts only ignored puller JSON (`--pullers`); `--events` fails and a database trigger rejects stale event inserts/updates. Puller references remain distinct from accounts and operational tournaments. See guide 33 for the owner-authorized cleanup.
