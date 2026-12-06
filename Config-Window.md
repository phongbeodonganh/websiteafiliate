# Database-driven Integration Dashboard

## Role

Act as a senior full-stack engineer and software architect. Analyze the existing repository and implement a centralized integration management dashboard inside the existing admin panel.

You are responsible for repository analysis, architecture decisions, implementation, migration, testing, and documentation.

## Objectives

The website currently has manually configured Resend and Google integrations. Some settings, credentials, domain names, and feature flags may be stored in environment variables or hardcoded in the source code.

Refactor these integrations so that:

- All integration-specific settings are managed through the admin dashboard.
- The database becomes the single source of truth.
- Integration settings can be changed at runtime without rebuilding or restarting the application.
- A fresh installation works without configuring external integrations.
- The source code can be transferred to another owner without requiring changes to integration-related environment variables or source code.
- Existing functionality and business logic are preserved.

## 1. Mandatory tools and token efficiency

Use Serena MCP and RTK throughout the implementation.

### Serena

- Check availability and activate the current project.
- Use semantic search, symbol overview, symbol lookup, and reference lookup.
- Trace configuration values to their actual consumers.
- Prefer targeted symbol-level reads and edits.
- Avoid reading entire files unless necessary.
- Reuse existing Serena project memories when relevant.
- Fall back to native tools when semantic tools are unsupported or insufficient.

### RTK

- Check availability before starting.
- Use RTK for supported terminal commands, Git inspection, directory inspection, build output, lint output, and test output.
- Use unfiltered output only when necessary for debugging.
- Never allow output compression to hide relevant errors or test failures.
- Report actual token savings if RTK provides reliable statistics.

### Context management

- Do not scan dependencies, generated files, build artifacts, or unrelated directories.
- Do not repeatedly explore the same files.
- Avoid unnecessary subagents.
- Do not generate excessive documentation.
- Never print credentials or secret values.
- Maintain compact persistent checkpoints.
- If Serena or RTK is unavailable, report the limitation and use safe fallback tools.

## 2. M0 — Repository analysis and planning

Analyze the existing implementation before modifying any application code.

Identify:

- Application framework and architecture.
- Database, ORM, and migration mechanisms.
- Existing admin dashboard, authentication, and authorization.
- Existing configuration and settings infrastructure.
- Resend initialization and all runtime consumers.
- Email sending, receiving, forwarding, and webhook flows.
- Existing domain verification and DNS configuration.
- Google Search Console integration.
- Google Analytics and Google Tag Manager integrations, if present.
- All relevant environment variable names and hardcoded configuration.
- Existing caching, rendering, deployment, and testing mechanisms.

Trace the complete lifecycle of each integration from configuration to runtime execution.

Do not assume Google Search Console and Google Analytics are the same service.

Create:

- `docs/integrations/PLAN.md`
- `docs/integrations/PROGRESS.md`

PLAN.md must contain:

- Current architecture.
- Existing integration flows.
- Configuration dependencies.
- Proposed database schema.
- Proposed runtime configuration architecture.
- Migration strategy.
- Security considerations.
- Implementation milestones.
- Acceptance criteria.

Reuse existing infrastructure whenever possible.

Do not introduce unnecessary abstractions or replace the existing technology stack.

## 3. M1 — Database and configuration infrastructure

Implement database-backed integration configuration using the existing database and ORM.

Support:

- Integration type.
- Enabled state.
- Configuration values.
- Encrypted credentials.
- Validation status.
- Provisioning status.
- Last validation timestamp.
- Sanitized error information.
- Creation and update timestamps.

Use an appropriate schema based on the existing project architecture.

Implement a server-side configuration service that:

- Reads integration configuration from the database.
- Validates required fields.
- Handles missing and disabled integrations.
- Supports runtime updates.
- Invalidates cached configuration when necessary.
- Prevents stale configuration from being used after an update.

### Security

- Encrypt API keys and sensitive credentials at rest using authenticated encryption.
- Keep the encryption master key outside the database.
- Never expose decrypted credentials to the frontend.
- Return masked credential values or credential-presence indicators.
- Preserve existing credentials when an admin leaves a secret field unchanged.
- Enforce server-side admin authorization.
- Prevent XSS, SSRF, secret leakage, and unauthorized configuration changes.
- Do not accept arbitrary executable scripts.

Infrastructure-level environment variables such as database connection strings, authentication secrets, and encryption master keys may remain.

Integration-specific environment variables must not be required after migration.

## 4. M2 — Resend and Cloudflare

Refactor the existing Resend implementation to use database-backed configuration.

Cloudflare is the mandatory DNS provider.

### Required configuration

The admin must provide all applicable required fields:

- Resend API key.
- Cloudflare API token.
- Receiving domain.
- Sending domain, if required by the existing implementation.
- Sender email or sender identity, if required.
- Webhook configuration and signing secret, if required.

Automatically discover the Cloudflare Zone ID where possible. Otherwise, require a valid Zone ID.

Do not allow the integration to be enabled if any required configuration is missing.

### Automated provisioning

Implement the following workflow:

1. Validate Resend credentials and permissions.
2. Validate Cloudflare credentials and permissions.
3. Resolve the correct Cloudflare zone.
4. Find or create the corresponding Resend domain.
5. Enable receiving capabilities when required.
6. Retrieve required DNS records directly from Resend.
7. Compare required records with existing Cloudflare records.
8. Generate a DNS change preview.
9. Apply explicitly approved DNS changes.
10. Request domain verification.
11. Check verification status.
12. Configure or reuse webhooks where applicable.
13. Persist configuration and provisioning state.
14. Allow activation after all required checks succeed.

Use official provider APIs and verify their current contracts before implementation.

### DNS safety

- Do not hardcode provider-generated DNS records.
- Do not overwrite existing MX records silently.
- Detect conflicts involving MX, SPF, DKIM, TXT, and CNAME records.
- Preserve unrelated DNS records.
- Require explicit confirmation for conflicting or destructive changes.
- Make provisioning idempotent.
- Track records created by the application.
- Support safe retries after partial failures.
- Do not delete external resources when disabling an integration.

### Runtime behavior

- Preserve existing email sending and receiving behavior.
- Preserve forwarding logic, templates, and business rules.
- Preserve webhook signature verification.
- Prevent duplicate webhook processing where applicable.
- Allow credentials and domain settings to change without restarting the application.
- Handle disabled or unconfigured integrations gracefully.

Do not modify live DNS or create production resources during development.

## 5. M3 — Google integrations

Inspect the existing Google integration before making changes.

Distinguish between:

- Google Search Console.
- Google Analytics 4.
- Google Tag Manager.

### Google Search Console

Support database-backed configuration for:

- Website domain or URL.
- Property type.
- Verification method.
- Verification token.
- Enabled state.

For URL-prefix properties:

- Support HTML meta tag verification.
- Render the verification tag in the actual public HTML head.
- Apply configuration changes without rebuilding the application.

For Domain properties:

- Support DNS verification through Cloudflare.
- Provision the required DNS verification record safely.
- Preserve existing unrelated records.

Do not claim ownership verification has succeeded unless it has been confirmed through an authorized mechanism.

If manual confirmation is required in Google Search Console, provide clear instructions in the dashboard.

### Google Analytics and Tag Manager

If these integrations already exist:

- Preserve their existing behavior.
- Migrate their configuration to the database.
- Provide independent enable and disable controls.
- Accept validated Measurement IDs or Container IDs.
- Generate the appropriate tracking scripts from structured configuration.
- Prevent duplicate tracking script injection.
- Preserve existing consent mechanisms.

Do not introduce new analytics services that are unrelated to the existing implementation.

## 6. M4 — Admin dashboard

Add an Integrations page to the existing admin panel.

Reuse existing:

- Navigation.
- Layout.
- Design system.
- Form components.
- Notifications.
- Authentication and authorization.
- API conventions.

Create separate integration sections for:

- Resend and Cloudflare.
- Google Search Console.
- Google Analytics, if already present.
- Google Tag Manager, if already present.

Each applicable integration must support:

- Configure.
- Update.
- Enable.
- Disable.
- Validate.
- Display current status.
- Display last validation time.
- Display actionable errors.

Use appropriate states:

- Not configured.
- Disabled.
- Validating.
- Pending verification.
- Active.
- Error.

### Resend setup UI

Provide a clear configuration workflow:

1. Enter required credentials and domain.
2. Validate credentials.
3. Preview DNS changes.
4. Confirm provisioning.
5. Check verification status.
6. Enable integration.

All required fields must be validated on both the frontend and backend.

Never expose plaintext stored credentials to the browser.

### Google setup UI

Provide structured inputs for domain, verification method, verification token, and existing tracking identifiers.

Display clear instructions for any required manual verification steps.

Configuration changes must be reflected in the public website without requiring a new deployment.

## 7. M5 — Legacy migration

Identify all integration-related environment variables and hardcoded values.

Implement an explicit and idempotent migration mechanism.

Requirements:

- Securely import existing configuration into the database.
- Never log secret values.
- Never overwrite existing database settings without approval.
- Preserve existing functionality during migration.
- Remove legacy runtime environment-variable fallbacks after successful migration.
- Remove obsolete integration-specific configuration from `.env.example`.
- Update deployment documentation.
- Do not automatically modify or delete real environment secrets.

Document the exact migration procedure and which environment variables can safely be removed afterward.

A fresh installation must start with integrations disabled or unconfigured.

## 8. M6 — Testing and security review

Use the existing testing framework.

Test:

- Fresh installation without integration settings.
- Required-field validation.
- Invalid credentials.
- Unauthorized admin access.
- Credential encryption and masking.
- Database persistence.
- Runtime configuration changes.
- Cache invalidation.
- Integration enable and disable behavior.
- Resend domain creation and reuse.
- Cloudflare zone discovery.
- DNS conflict detection.
- Idempotent provisioning.
- Partial failures and safe retries.
- Existing email functionality.
- Webhook signature verification where applicable.
- Google verification tag rendering.
- Existing tracking behavior.
- Legacy configuration migration.

Mock external APIs during automated tests.

Run relevant:

- Lint.
- Typecheck.
- Unit tests.
- Integration tests.
- Production build.

Use RTK for supported commands.

Review the final implementation for security vulnerabilities, regressions, unnecessary dependencies, and obsolete configuration paths.

Do not claim that live provider integration works unless it has actually been verified.

## 9. Execution and checkpoint protocol

Execute milestones sequentially.

At the end of every milestone:

1. Run relevant verification commands.
2. Fix failures caused by the implementation.
3. Update `docs/integrations/PROGRESS.md`.
4. Record completed work, changed files, decisions, verification results, blockers, and the exact next action.

Keep progress documentation concise.

When resuming from a new session:

- Read PLAN.md and PROGRESS.md first.
- Inspect only relevant changed files.
- Continue from the exact next action.
- Do not repeat completed repository analysis.

Proceed autonomously through all safe milestones.

Stop and request approval only when:

- Production resources must be modified.
- Existing DNS records require destructive changes.
- Real credentials are required for live acceptance testing.
- An irreversible migration is necessary.
- A critical architecture decision cannot be derived from the repository.

Do not commit, push, deploy, or modify production resources without explicit authorization.

Preserve existing uncommitted user changes.

## 10. Definition of done

The implementation is complete when:

- A functional Integrations page exists in the admin dashboard.
- Resend and mandatory Cloudflare DNS configuration can be managed through the dashboard.
- Missing required fields prevent activation.
- Google Search Console can be configured through the dashboard.
- Existing Google tracking integrations remain functional and configurable.
- All integration-specific settings are stored in the database.
- Sensitive credentials are encrypted.
- Runtime integrations no longer depend on integration-specific environment variables.
- Configuration changes do not require rebuilding or restarting the application.
- Existing website functionality is preserved.
- Automated tests and production build pass.
- Migration and setup instructions are documented.

## Start

Begin with M0.

Check Serena and RTK availability, inspect repository instructions, activate the project, and analyze the existing integration architecture.

Create the implementation plan and checkpoint files, then proceed through subsequent milestones without waiting for approval unless a safety gate requires it.

At completion, provide a concise report containing implementation results, test evidence, remaining limitations, migration instructions, and manual acceptance checks.