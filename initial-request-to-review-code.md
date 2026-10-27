# Codex Master Prompt: Arm Wrestling Tournament SaaS Platform

## ROLE AND OBJECTIVE

You are a principal software architect, senior full-stack engineer, database architect, security engineer, and SaaS product designer.

Your assignment is to evaluate and modernize an existing local arm-wrestling tournament management application into a production-ready, multi-tenant SaaS platform.

This platform should enable independent promoters to create, organize, manage, and execute arm-wrestling tournaments while allowing athletes to create a single account and register for tournaments hosted by different promoters.

The platform must prioritize:

1. Excellent user experience and straightforward tournament operations.
2. Security, tenant isolation, and robust role-based access control.
3. Reliable tournament bracket and match management.
4. Scalability without premature architectural complexity.
5. Straightforward cloud hosting and deployment.
6. API-first design and maintainable, well-tested business logic.
7. Backups, disaster recovery, data portability, and auditability.
8. Reuse of valuable functionality from the existing application.

Approach this as a commercial software product rather than a local application's cosmetic redesign.

---

## 1. EXISTING PROJECTS TO INSPECT

### Primary existing application

`D:\Projects\Arm-Wrestling-Project\Armwrestling_V34_1_Fixed_Download\`

This is the existing arm-wrestling tournament management application.

Perform a comprehensive read-only review of the source code.

Determine:

- Current programming languages, frameworks, dependencies, and versions.
- Existing database technology and schema.
- Existing tournament creation and administration functionality.
- Bracket generation, match scheduling, advancement, and scoring logic.
- Weight classes, age groups, gender categories, and hand divisions.
- Existing business rules and assumptions.
- Current user experience and navigation.
- Authentication, authorization, and security implementation.
- Local file dependencies, application state, and deployment assumptions.
- Reusable modules, algorithms, components, and data models.
- Technical debt, security weaknesses, and scalability limitations.

Document what the existing application actually supports. Do not assume a feature exists merely because it is expected in tournament management software.

### Secondary reference application

`D:\Projects\Arm-Wrestling-Project\example-project-tsm-manager-hub-main\tsm-manager-hub-main\`

Review this application separately.

Evaluate its:

- Frontend and backend technologies.
- TypeScript and React architecture, if present.
- UI component system.
- Database and authentication approach.
- API implementation.
- Project organization.
- Build and deployment processes.
- Dependency health.
- Test infrastructure.
- Suitability as the foundation for a multi-tenant SaaS application.

Determine whether its technology stack and architectural patterns should be adopted, adapted, or rejected for the new tournament platform.

Do not assume the reference project's existing code quality or security is sufficient.

### Required audit deliverable

Create:

`docs/01-existing-project-audit.md`

Include a feature inventory, source-code findings, reusable components, limitations, risks, and recommended migration strategy.

---

## 2. TECH STACK EVALUATION

My preferred starting architecture is:

- Next.js with TypeScript.
- React.
- Tailwind CSS and shadcn/ui.
- PostgreSQL.
- Supabase for managed database, authentication, and potentially real-time capabilities.
- Drizzle ORM or Prisma, selected based on evidence.
- Vercel for initial application hosting.
- A modular monolith architecture.
- RESTful, versioned application APIs.
- Vitest and Playwright for automated testing.
- GitHub Actions for CI/CD.
- Stripe for optional billing and registration payments.

These are preferences, not mandatory implementation decisions.

Compare the proposed stack against the technology used in the two existing repositories.

Evaluate:

1. Long-term maintainability.
2. Hosting simplicity.
3. Operational costs.
4. Development speed.
5. Scalability under simultaneous tournaments.
6. Real-time update capabilities.
7. Database reliability.
8. Authentication and authorization support.
9. Ease of future mobile application development.
10. Risks of vendor lock-in.

Recommend a production architecture and explain trade-offs. Favor conventional, proven technologies and minimize unnecessary services.

Keep the architecture compatible with local development on Windows 11.

Create:

`docs/02-technical-architecture.md`

Do not automatically rewrite an existing working application merely to change frameworks.

---

## 3. MULTI-TENANT SAAS REQUIREMENTS

The application will serve multiple independent promoters and tournament organizations.

Example:

- Promoter A runs a tournament in Missouri.
- Promoter B runs another tournament in Texas.
- Both tournaments operate at the same time.
- Each promoter independently manages their own tournament information and staff.
- Athletes can participate in tournaments from both promoters using one account.

Design a tenant model based on promoter organizations.

### Requirements

- Every tournament belongs to one promoter organization.
- One promoter organization can manage multiple tournaments.
- Organizations may have several users and staff members.
- One user may belong to more than one organization.
- A user may have different roles in different organizations.
- An athlete may register for tournaments hosted by different organizations.
- Global athlete identities must remain separate from promoter-specific administrative data.
- Promoters cannot access private information belonging to other organizations.
- Public tournaments may be discoverable without authentication.
- Platform administrators can manage all organizations through appropriately audited privileged actions.

Use strong database constraints and tenant-aware authorization.

Evaluate PostgreSQL row-level security for defense in depth.

All tenant-scoped queries and mutations must have explicit authorization boundaries.

Include automated cross-tenant security tests.

Never rely on frontend filtering to enforce tenant isolation.

---

## 4. AUTHENTICATION AND ACCOUNTS

Provide user account creation and secure authentication.

Support:

- Email and password.
- Google OAuth.
- Facebook OAuth.
- Microsoft OAuth.
- Password recovery.
- Email verification.
- Account profile updates.
- Secure session management.
- Account deactivation.
- Invitation-based promoter and staff access.
- Multi-factor authentication for privileged users, if supported appropriately.

Users should maintain a single identity even when they participate in different organizations or tournaments.

Where supported, provide safe identity linking to prevent accidental duplicate accounts.

OAuth provider secrets must not be committed to the repository.

---

## 5. ROLE-BASED ACCESS CONTROL

Design a flexible authorization model supporting both global and organization-scoped roles.

Initial roles:

**Platform Super Admin**
- Manage the platform and promoter organizations.
- Approve, suspend, or revoke promoter access.
- Inspect platform operations and audited actions.
- Manage global platform configuration.

**Promoter Owner**
- Create and manage their organization.
- Create and manage tournaments.
- Invite staff.
- Manage organization settings.
- Manage billing and payments where enabled.

**Promoter Admin**
- Manage assigned organization operations.
- Create tournaments based on permissions.
- Configure divisions and registration.
- Assign tournament staff.

**Tournament Director**
- Manage event operations.
- Configure brackets.
- Handle tournament check-in.
- Assign matches and approve results.

**Scorekeeper / Referee**
- Access assigned tournament operations.
- Record match outcomes.
- Perform only authorized result changes.

**Athlete**
- Maintain a personal profile.
- Discover tournaments.
- Register for eligible divisions.
- View registrations, brackets, and results.

**Public Viewer**
- View published events, brackets, schedules, and standings.

Use permissions rather than hard-coded UI-only role checks.

Support organization-scoped and tournament-scoped assignments as needed.

Define a permission matrix and test it.

---

## 6. PROMOTER ONBOARDING

Provide an understandable workflow for becoming a promoter.

A normal user should be able to apply for promoter status or create an organization through a controlled onboarding process.

Support:

- Organization name.
- Promoter contact information.
- Organization description.
- Location and time zone.
- Organization branding.
- Public promoter profile.
- Administrative approval where required.
- Invitations for additional organization members.
- Suspension and restoration of promoter privileges.

Do not grant elevated permissions solely because a user submits an application.

Design the workflow to support future self-service billing and subscription provisioning.

---

## 7. ATHLETE PROFILES

Athletes should create reusable profiles.

Potential fields include:

- Display name and legal name where required.
- Contact information.
- Home city, state, and country.
- Date of birth when needed for age eligibility.
- Preferred weight class.
- Left-hand and right-hand participation.
- Club or team affiliation.
- Registration history.
- Tournament results.
- Optional profile photo.

Treat personal information as private by default.

Separate public athlete information from sensitive registration or eligibility data.

Support organizer-assisted registration for participants without accounts and a safe process to claim those records later.

Do not expose date of birth, private contact details, or other sensitive information on public leaderboards.

---

## 8. TOURNAMENT CREATION AND MANAGEMENT

Promoters should create and publish tournaments with:

- Tournament name.
- Location and venue details.
- Event time zone.
- Event date and schedule.
- Registration deadlines.
- Event description.
- Branding and cover image.
- Registration capacity.
- Public/private visibility.
- Rules and event policies.
- Tournament status.
- Available divisions.
- Registration pricing where applicable.
- Check-in and weigh-in schedule.
- Tournament staff assignments.

Suggested lifecycle:

Draft → Published → Registration Open → Registration Closed → Check-in → In Progress → Completed → Archived

Ensure that tournament status transitions are validated and auditable.

Support cancellation, postponement, and amendments without silently corrupting registrations or published results.

---

## 9. TOURNAMENT DIVISIONS

Design a configurable division system.

Potential dimensions:

- Left hand / right hand.
- Gender category.
- Age group.
- Junior, adult, masters, and other event-defined age categories.
- Weight class.
- Skill or experience class.
- Open-weight division.
- Custom promoter-defined divisions.

Do not hard-code one specific arm-wrestling federation's rules as universal.

Tournament organizers should be able to select a predefined ruleset or configure supported rules for their event.

Support validation of eligibility and clear registration messages.

Consider optional weigh-in results and organizer-authorized movement between divisions.

---

## 10. BRACKETS AND MATCH ENGINE

This is one of the most critical components of the product.

Investigate the existing application's bracket generation and advancement algorithms before designing replacements.

Initially evaluate support for:

- Double elimination.
- Single elimination.
- Round robin as an optional format.
- Manual and randomized seeding.
- Byes.
- Odd numbers of competitors.
- Winner and loser advancement.
- Forfeits.
- Disqualifications.
- Bracket resets where required by competition rules.
- Match corrections.
- Athlete withdrawals.
- Division completion.
- Final standings.

Treat bracket management as a deterministic domain engine separate from the UI.

### Critical engineering requirements

- Persist bracket state in PostgreSQL.
- Use transactional match advancement.
- Prevent a competitor from advancing twice.
- Prevent conflicting results from being accepted silently.
- Validate legal match and bracket state transitions.
- Support optimistic concurrency control or equivalent safeguards.
- Make retries idempotent.
- Maintain an audit history of match results and corrections.
- Prevent unauthorized bracket changes once results are finalized.
- Allow authorized administrators to correct mistakes through explicit, audited operations.

Create unit tests for edge cases including 2, 3, 4, 5, 8, 16, and 32 competitors, as well as larger fields and unusual elimination scenarios.

Compare generated brackets against the existing application's behavior and documented competition rules.

Do not replace the legacy bracket algorithm without regression tests.

---

## 11. LIVE EVENT OPERATIONS

Optimize the interface for actual tournament-day use.

Provide dedicated workflows for:

- Athlete check-in.
- Weigh-ins.
- Division assignments.
- Bracket generation.
- Calling the next match.
- Recording winners.
- Viewing completed and pending matches.
- Managing multiple competition tables.
- Showing current and upcoming matches.
- Handling no-shows.
- Correcting administrative mistakes.
- Publishing results.

Consider a table-specific staff interface.

The application should work well on desktop, laptop, and tablet screens.

### Real-time capabilities

Investigate an appropriate real-time system for:

- Match results.
- Bracket progression.
- Current matches.
- Queue changes.
- Public event displays.
- Staff coordination.

The database must remain the authoritative source of tournament state.

Design for reconnects, duplicate submissions, concurrent staff changes, and stale browser sessions.

Evaluate offline requirements separately; do not assume complete offline operation is provided automatically by a PWA.

---

## 12. ATHLETE REGISTRATION

Athletes should be able to:

1. Discover published tournaments.
2. View tournament details and eligible divisions.
3. Log in or create an account.
4. Register for one or more divisions.
5. Review registration requirements.
6. Pay registration fees when enabled.
7. Receive confirmation.
8. View and manage permitted registrations.
9. View check-in status.
10. View brackets and final results.

Support configurable registration policies:

- Open and closed registration.
- Division capacity.
- Waitlists, if enabled.
- Registration cancellations.
- Refund rules where applicable.
- Administrative registration.
- Duplicate registration prevention.
- Waiver acceptance.
- Guardian consent workflows when required.

Use explicit registration states and enforce valid state transitions.

---

## 13. API-FIRST ARCHITECTURE

Design a well-documented, versioned API.

Example resources:

`/api/v1/organizations`

`/api/v1/tournaments`

`/api/v1/tournaments/{id}/divisions`

`/api/v1/tournaments/{id}/registrations`

`/api/v1/tournaments/{id}/brackets`

`/api/v1/matches/{id}`

`/api/v1/athletes`

`/api/v1/permissions`

`/api/v1/exports`

Use REST conventions unless the existing architecture demonstrates a compelling alternative.

Requirements:

- Request and response validation.
- Consistent errors.
- Authentication and authorization.
- Tenant isolation.
- Pagination, sorting, and filtering.
- Rate limiting.
- Idempotency for sensitive mutations.
- Versioning.
- OpenAPI documentation.
- Appropriate structured logging.
- Automated API tests.

Keep business rules in reusable domain/application services rather than embedding them directly in page components or API handlers.

Design APIs with future native mobile applications and external integrations in mind.

---

## 14. DATA MODEL AND DATABASE

Propose a normalized PostgreSQL schema.

Potential entities:

- users
- athlete_profiles
- organizations
- organization_memberships
- roles
- permissions
- promoter_applications
- tournaments
- tournament_staff
- rulesets
- divisions
- tournament_registrations
- registration_divisions
- weigh_ins
- brackets
- bracket_entries
- matches
- match_results
- competition_tables
- payments
- waiver_acceptances
- audit_events
- export_jobs

These are conceptual suggestions, not mandatory exact table names.

Identify relationships, unique constraints, indexes, foreign keys, tenant ownership, and cascade policies.

Use database transactions for critical operations.

Include migration scripts, example seed data, and realistic test fixtures.

Evaluate whether a shared database with tenant-scoped tables and row-level security is the appropriate starting point.

Avoid a separate database per promoter unless there is a demonstrated requirement.

---

## 15. DATA BACKUPS, EXPORTS, AND DISASTER RECOVERY

The platform must provide reliable data recovery and portability.

Design:

- Automated database backups.
- Point-in-time recovery where supported.
- Encrypted backup storage.
- Backup retention policies.
- Restoration procedures.
- Periodic restore verification.
- Monitoring of failed backup jobs.
- Deployment rollback procedures.
- Application-level export capabilities.

Promoters should be able to export their authorized tournament data in formats such as CSV and JSON.

Evaluate PDF exports for brackets and event reports.

Distinguish portable promoter exports from actual database backups.

Exports must be permission-checked, appropriately scoped, and protected from exposing another tenant's information.

Document recovery point objectives and recovery time objectives for production operations.

---

## 16. SECURITY REQUIREMENTS

Apply sound SaaS security practices.

Include:

- Secure authentication.
- Server-side authorization.
- Tenant-scoped data access.
- PostgreSQL row-level security where appropriate.
- Input validation.
- Protection against common web vulnerabilities.
- Safe file uploads.
- Rate limiting and abuse prevention.
- Secure secret management.
- Session security.
- Audit logs for privileged operations.
- Least-privilege database access.
- Dependency vulnerability scanning.
- Appropriate privacy and retention policies.

Do not expose privileged service credentials in browser code.

Do not rely on obscured URLs or client-side checks for security.

Include threat modeling for cross-tenant data leakage, promoter privilege escalation, fraudulent registrations, payment manipulation, and conflicting match results.

---

## 17. USER EXPERIENCE AND DESIGN

Build a modern, straightforward platform.

Separate the user experience into four major areas:

**Public Website**
- Tournament discovery.
- Upcoming event listings.
- Tournament details.
- Public brackets and results.
- Promoter profiles.

**Athlete Portal**
- Profile management.
- Available tournaments.
- Registration and payments.
- My tournaments.
- Brackets and results history.

**Promoter Dashboard**
- Organization management.
- Tournament creation.
- Division configuration.
- Registration management.
- Staff invitations.
- Live event operations.
- Reporting and exports.

**Platform Administration**
- Organization management.
- Promoter approvals.
- Platform-wide oversight.
- User and role administration.
- Audit and operational monitoring.

Favor functional, accessible, mobile-responsive interfaces.

Use clear confirmation dialogs for destructive operations and high-risk match corrections.

Minimize clicks during live tournament operations.

---

## 18. HOSTING AND DEPLOYMENT

The platform should be easy to deploy and maintain.

Evaluate Vercel for the web application and Supabase for PostgreSQL, authentication, and related services.

Consider alternatives only where they offer a meaningful operational or cost benefit.

Required capabilities:

- Local Windows development.
- Environment-based configuration.
- Development, staging, and production environments.
- Automated database migrations.
- Git-based deployments.
- CI/CD.
- Secrets management.
- Health checks and monitoring.
- HTTPS and custom domain support.
- Rollback processes.
- Documented backup and restore procedures.

Provide instructions for going from a clean repository to a deployed staging environment.

Do not provision paid infrastructure, create cloud resources, incur expenses, or deploy publicly without explicit approval.

---

## 19. TESTING AND QUALITY

Create automated tests covering:

- Authentication and session management.
- RBAC.
- Cross-tenant isolation.
- Tournament creation.
- Registration eligibility.
- Duplicate registrations.
- Division configuration.
- Bracket generation.
- Match advancement.
- Concurrency conflicts.
- Result corrections.
- Data exports.
- API behavior.
- Core browser workflows.

Prioritize rigorous testing of bracket logic and state transitions.

Use a realistic test fixture with at least two promoters in different states, multiple tournaments running concurrently, and athletes registered with both promoters.

Every milestone must pass the relevant tests and build checks before being considered complete.

---

## 20. IMPLEMENTATION STRATEGY

Do not attempt to generate the entire application in one uncontrolled coding pass.

Work in phases.

### Phase 0 — Discovery and audit

Review both existing applications.

Deliver:
- Codebase audit.
- Existing feature inventory.
- Tech stack comparison.
- Reuse/migration strategy.
- Known risks and missing requirements.

### Phase 1 — Product and architecture design

Deliver:
- Architecture decision record.
- Database and tenant model.
- RBAC permission matrix.
- API specification.
- Tournament domain model.
- Bracket engine design.
- Initial UI navigation structure.
- Prioritized implementation backlog.

### Phase 2 — Application foundation

Implement:
- Project structure.
- Database migrations.
- Authentication.
- User profiles.
- Promoter organizations.
- RBAC.
- Tenant isolation.
- Foundational tests.

### Phase 3 — Tournament management

Implement:
- Tournament creation.
- Tournament publishing.
- Division configuration.
- Registration management.
- Athlete portal.

### Phase 4 — Competition engine

Implement:
- Bracket generation.
- Match management.
- Result entry.
- Advancement and standings.
- Correction workflows.
- Comprehensive rule tests.

### Phase 5 — Live tournament operations

Implement:
- Check-in and weigh-in workflows.
- Real-time bracket updates.
- Table assignment.
- Staff interfaces.
- Public tournament display.

### Phase 6 — Commercial and operational features

Implement according to approved scope:
- Payments and subscriptions.
- Notifications.
- Tournament reporting.
- Data exports.
- Operational monitoring.
- Backup verification.

### Phase 7 — Production readiness

Deliver:
- Security review.
- Performance tests.
- End-to-end tests.
- Deployment runbook.
- Restore/recovery runbook.
- Staging validation.
- Release checklist.

---

## 21. REQUIRED DOCUMENTATION

Maintain the following documents:

- `docs/01-existing-project-audit.md`
- `docs/02-technical-architecture.md`
- `docs/03-product-requirements.md`
- `docs/04-data-model.md`
- `docs/05-rbac-and-tenant-security.md`
- `docs/06-tournament-engine.md`
- `docs/07-api-specification.md`
- `docs/08-implementation-roadmap.md`
- `docs/09-deployment-and-operations.md`
- `docs/10-testing-strategy.md`
- `docs/11-open-decisions.md`

Write documentation based on verified code and explicit design decisions.

Document assumptions and unresolved business rules.

---

## 22. CODEX OPERATING INSTRUCTIONS

1. Begin with a read-only audit of both provided directories.
2. Verify that both directories exist and are accessible. If not, report the exact access blocker.
3. Do not modify either original project during discovery.
4. Prefer a new application workspace for modernization unless there is a strong reason to upgrade in place.
5. Do not delete or overwrite existing data or source code without approval.
6. Do not invent undocumented features or tournament rules.
7. Preserve working business logic where technically sound.
8. Favor incremental, testable changes.
9. Avoid premature microservices and unnecessary dependencies.
10. Keep all security-sensitive checks on the server.
11. Explain important architectural trade-offs.
12. Write maintainable, well-structured TypeScript and SQL where selected.
13. Run builds, tests, linting, and type checks when the necessary environment is available.
14. Report exact test outcomes, including any tests that could not be run.
15. Keep a concise decision log and milestone checklist.
16. Do not commit secrets or credentials.
17. Do not deploy, purchase services, or perform destructive migrations without approval.
18. Use explicit, audited workflows for match-result corrections.
19. Ask for clarification when an unresolved tournament rule would materially change bracket correctness.
20. Do not begin a large implementation until the initial architecture and migration strategy have been reviewed.

---

## 23. FIRST EXECUTION

Start now with **Phase 0 and Phase 1 only**.

Inspect both repositories thoroughly and identify:

1. What the existing arm-wrestling application does today.
2. How its existing tournament and bracket logic works.
3. Which parts should be retained, refactored, or replaced.
4. Whether the reference application provides a suitable modern stack.
5. The recommended target architecture.
6. The proposed PostgreSQL tenant-aware schema.
7. The RBAC model.
8. The primary risks and open product decisions.
9. The prioritized development roadmap.
10. The fastest safe path to a working, hosted SaaS MVP.

Create the relevant documentation and summarize your conclusions.

Do not implement the full platform yet.

Finish by recommending the exact next development milestone, its acceptance criteria, and the files/modules it will require.