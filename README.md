# Arm Wrestling Hub

A planned tournament management platform for independent promoters and athletes, preserving the full functionality of the original local Flask application.

This repository currently contains discovery, architecture, requirements, an interactive design preview and bounded verification evidence. The production SaaS application, live account creation and hosted tournament registration are not implemented yet.

## Review the current work

- [Documentation index](docs/README.md)
- [Implementation roadmap and next milestone](docs/08-implementation-roadmap.md)
- [Legacy feature inventory and audit](docs/01-existing-project-audit.md)
- [Tenant permissions and security design](docs/05-rbac-and-tenant-security.md)
- [Registration links, QR codes and printable flyers](docs/15-registration-sharing.md)
- [Actual verification results and remaining checks](docs/10-testing-strategy.md)

Open `docs/design-preview/index.html` in a browser after cloning. The preview uses sample data and local assets; it needs no installation or account. The Create an account and Event control views demonstrate the latest signup, brackets and sharing designs.

The preview defaults to dark mode and uses **Ozark Mountain Arm Wrestling** as the first demo promoter. Social choices appear above email signup. Email/password is the nonsocial sign-in method; cell numbers are private contact information. MFA is deferred.

The sharing preview can copy/share a registration address, download PNG/SVG QR images and print a flyer. Its default address is clearly marked as an example and is not live. To generate a usable QR, enter an existing published HTTPS registration URL in the sharing panel.

## Repository boundaries

The supplied `Armwrestling_V34_1_Fixed_Download/` and `example-project-tsm-manager-hub-main/` source trees, plus their ZIP archives, are excluded from version control. They remain unchanged in the original local workspace. The audit records their file hashes; selected audit scripts require those source folders to be supplied separately at the documented locations. A fresh clone does not contain the old applications.

The `bracket-screenshots/` and `docs/evidence/references/` folders contain design references supplied for this review. Third-party library licenses and asset attribution accompany the preview dependencies. No blanket license is granted over supplied reference materials or third-party assets.

Secrets, database files, local event data, browser profiles and dependency caches are excluded. Keep this repository private while the product is being developed. No deployment or cloud infrastructure is configured by this initial commit.

## Next milestone

Phase 2A builds the styled identity and two-organization security foundation in a new `saas/` directory. Its scope and acceptance criteria are in the roadmap. Later milestones add tournament operations, full legacy parity and online registration, including promoter/director sharing tools.
