# Arm Wrestling Hub

A planned tournament management platform for independent promoters and athletes, preserving the full functionality of the original local Flask application.

This repository now includes the runnable **0.1.0 account and administration foundation** in [`saas/`](saas/README.md), plus discovery, architecture, an interactive design preview and verification evidence. Local accounts, private profiles, promoter applications, administrator review and organization controls are functional. Hosted infrastructure must be configured before Render accounts work. Tournament registration and competition operations remain later milestones.

Start with the [working app setup](saas/README.md), [implementation checkpoint](docs/16-implementation-log.md) and [tagged releases/Render configuration](docs/17-release-and-render.md). Feature branches and PR checks precede a published version release; Render Auto-Deploy must be Off. Credentials remain in ignored local files or protected service secrets.

## Review the current work

- [Documentation index](docs/README.md)
- [Implementation roadmap and next milestone](docs/08-implementation-roadmap.md)
- [Legacy feature inventory and audit](docs/01-existing-project-audit.md)
- [Tenant permissions and security design](docs/05-rbac-and-tenant-security.md)
- [Registration links, QR codes and printable flyers](docs/15-registration-sharing.md)
- [Actual verification results and remaining checks](docs/10-testing-strategy.md)

Open `docs/design-preview/index.html` in a browser after cloning. The preview uses sample data and local assets; it needs no installation or account. The Create an account and Event control views demonstrate the latest signup, brackets and sharing designs.

The working app and preview default to dark mode and use **Ozark Mountain Arm Wrestling** as the first local demo promoter. Social choices appear above email signup; the working app keeps them disabled until actual providers are configured. Email/password is the nonsocial sign-in method; cell numbers are private contact information. MFA is deferred.

The sharing preview can copy/share a registration address, download PNG/SVG QR images and print a flyer. Its default address is clearly marked as an example and is not live. To generate a usable QR, enter an existing published HTTPS registration URL in the sharing panel.

## Repository boundaries

The supplied `Armwrestling_V34_1_Fixed_Download/` and `example-project-tsm-manager-hub-main/` source trees, plus their ZIP archives, are excluded from version control. They remain unchanged in the original local workspace. The audit records their file hashes; selected audit scripts require those source folders to be supplied separately at the documented locations. A fresh clone does not contain the old applications.

The `bracket-screenshots/` and `docs/evidence/references/` folders contain design references supplied for this review. Third-party library licenses and asset attribution accompany the preview dependencies. No blanket license is granted over supplied reference materials or third-party assets.

Secrets, database files, local event data, browser profiles and dependency caches are excluded. Keep this repository private while the product is being developed. Release automation and a reference Render blueprint are provided; no hosted database or paid cloud infrastructure is provisioned by this code.

## Next milestone

The first Phase 2A foundation increment is implemented in `saas/`; remaining invitation, lifecycle and hosted-provider acceptance gates are recorded in the implementation log. Later milestones add tournament operations, full legacy parity and online registration, including promoter/director sharing tools.
