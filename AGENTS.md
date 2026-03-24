# Personalized Operating System Builder

This project is set up to build a personalized operating system for a small business owner. A personalized OS is an all-in-one piece of software which is tailored to the specific needs of the business owner and consolidates all the different tools and services they use into a single, unified platform. The project spec is located in the `SPEC.md` file - this is the source of truth for the project structure and functionality and should be used as the primary reference for the project.

## Design Decisions

This project is going to be a production application used in the day to day operations of a small business. At the same time, it will be built with significant assistance from coding agents. Consequently, we want to focus on functionality, simplicity, and maintainability of code. We are not optimizing for performance or scalability at this stage.

## Development Guidelines

### Before starting any coding work

- IMPORTANT: Always first read the project spec in the `SPEC.md` file for the most up to date information on the project structure, tech stack, and functionality before starting any work.
- Additionally, read any relevant existing code before starting any work.
- When building, focus on simplicity, readability, and maintainability of code. Make sure the code works and is easy to understand - avoid one-off workarounds and instead focus on building the simplest, functional solution possible.
- If working with any external APIs or providers, always read the most recent API documentation and references to understand the API and how to use it.
- The project spec also includes references to useful files about the project. Read the descriptions of the references before starting a task, then read the reference files if relevant.

### Before completing any coding work

- Update README.md if there are any changes to developer local setup or production deployment instructions.
- When adding new environment variables, always add them to the .env.example file along with a description of the variable and a comment explaining how to get the value.
- IMPORTANT: After completing a coding task, always make sure the project lints, formats, typechecks, builds, and passes all tests.
- IMPORTANT: Run `pnpm format:check` before completing a coding task and fix any Prettier issues.
- IMPORTANT: After completing a coding task, always update SPEC.md if there is any significant new functionality or changes to the project structure.

### Full stack guidelines

- Any API endpoint exposed by the backend should have a corresponding typed api interface in the `shared` package for both the request and response, including any potential error responses. This should be accompanied by Zod validation helpers.
- When the frontend sends a request or receives a response, it should use the corresponding typed api interface.
- When the backend receives a request or sends a response, it should use the corresponding typed api interface and run it through the Zod validation helpers.
- Avoid putting business logic in the frontend. Do not use Next.js API routes. The backend should handle all business logic, integrations, etc. whenever possible.
- Write comments only if functionality is complex or non-obvious. Do not overuse comments.
- Use prettier for formatting and eslint for linting.

### Backend guidelines

- The backend should handle errors gracefully within the API routes and return appropriate error responses to the client. Errors should not be exposed to the client or crash the application - instead, they should be logged and handled appropriately.
- To keep things simple, we use database for most state, and storage buckets for images, files, and other binary data. We do not use Redis, event queues, or other distributed systems for state management.
- Do use node-cron for cron jobs that need to be run on a schedule.
- Backend functionality should primarily be implemented within api routes. Only when we have complex business logic that can be abstracted as a pure function should we implement it as a standalone function.
- Write JSDoc documentation for all API routes, including request and response types, and any potential error responses.
- Write JSDoc documentation for any pure helper functions. Write documentation before implementing the functionality whenever possible.
- Write tests for any pure helper functions as well as api routes. Write tests before implementing the functionality whenever possible.
- External utilities (ex: Resend for emails, pino for logging, etc.) should belong in their own file in the `lib` directory (ex: `lib/email.ts`, `lib/logging.ts`, etc.).
- IMPORTANT: When updating database models, always create a migration file. This can be done by running `pnpm prisma migrate dev --name <migration-name>`.
- IMPORTANT: When updating database models, always check if the seed script (`apps/api/prisma/seed.ts`) needs to be updated to reflect the new or changed fields.

### Frontend guidelines

- The web and mobile apps should primarily be for viewing data and submitting actions to the backend. Minimize business logic in the frontend.
- To keep things simple, we avoid complex state management, instead having components fetch data from the backend and pass it down as props.
- Frontend pages should contain most of the state and frontend logic. Do not overoptimize in abstracting out frontend logic into custom hooks. Only do so when logic is reused across multiple pages. However, do refactor resued stateless UI components into their own files as much as possible.
- The UI used by the web app vs mobile app should be separate, we do not want to share code between the two.
- Use shadcn/ui + tailwind css for styling the web app.
- Use NativeWind + react-native-reusables for styling the mobile app.
- Mobile app styling should be optimized for use on both phone and tablet devices.
- Aim to create stateless, reusable components whenever possible. Do not make components reusable across the web/mobile app.
- IMPORTANT: Always reuse existing standard stateless UI components (from `apps/web/src/components/ui/` or `apps/pwa/src/components/ui/`) when implementing new UI. Never build one-off styled elements when a shared component already exists. Read the existing shared components before building any new UI to understand what is available.
- Aim to have design tokens in a single file for the web app and a single file for the mobile app. Components should use these design tokens for styling so we can easily update the design system across the app.
- Use an aesthetic, clean, visually pleasing, and consistent design system for the web and mobile apps.

### Shared UI components (web app)

IMPORTANT: Always use the shared UI components from `apps/web/src/components/ui/` instead of raw HTML elements. Never introduce raw HTML elements when a shared component exists. This ensures visual consistency, design system compliance, and maintainability.

| HTML Element              | Shared Component                   | Import Path                                                     |
| ------------------------- | ---------------------------------- | --------------------------------------------------------------- |
| `<button>`                | `<Button>`                         | `@/components/ui/button`                                        |
| `<input type="text">`     | `<Input>`                          | `@/components/ui/input`                                         |
| `<input type="date">`     | `<DateInput>`                      | `@/components/ui/date-input`                                    |
| `<input type="checkbox">` | `<Checkbox>`                       | `@/components/ui/checkbox`                                      |
| `<select>`                | `<Select>` or `<SearchableSelect>` | `@/components/ui/select` or `@/components/ui/searchable-select` |
| `<textarea>`              | `<Textarea>`                       | `@/components/ui/textarea`                                      |
| `<table>`                 | `<Table>`                          | `@/components/ui/table`                                         |
| Tab navigation buttons    | `<Tabs>` or `<TabBar>`             | `@/components/ui/tabs`                                          |
| Modal/dialog              | `<Dialog>`                         | `@/components/ui/dialog`                                        |
| Delete confirmation       | `<ConfirmDialog>`                  | `@/components/ui/confirm-dialog`                                |
| Three-dot action menu     | `<ActionMenu>`                     | `@/components/ui/action-menu`                                   |
| Status/label pill         | `<Badge>`                          | `@/components/ui/badge`                                         |
| File upload               | `<FileUpload>`                     | `@/components/ui/file-upload`                                   |
| Card container            | `<Card>`                           | `@/components/ui/card`                                          |

Additional rules:

- For inline text actions (Edit, Remove, Clear, etc.), use `<Button variant="ghost" size="sm">` with appropriate text color classes.
- For icon-only buttons (navigation arrows, close buttons, etc.), use `<Button variant="ghost" size="sm">` with custom padding.
- For tab-style navigation, use `<TabBar>` (controlled) or `<Tabs>` (uncontrolled with content).
- Delete actions should always be behind a `<ConfirmDialog>` and placed inside an `<ActionMenu>`, not as standalone prominent buttons.
- The only acceptable exception for raw `<button>` is highly specialized interactive elements like calendar day grid cells or custom canvas controls where the Button component's styling would conflict.
- When adding a new UI pattern not covered by existing components, create a new shared component in `components/ui/` rather than using raw HTML with inline Tailwind classes.
- Fields with enumerated/fixed values (e.g. status, type, yes/no) must always use a `<Select>` dropdown with the allowed options — never a free-text `<Input>`. This prevents user errors from invalid values.
- All creation and edit forms must have clear, inline, field-level validation errors that tell the user which fields are wrong and why. Use the `error` prop on form components (`<Input>`, `<Select>`, `<DateInput>`, `<SearchableSelect>`, `<NumericInput>`, etc.) to display errors below each field. Avoid relying solely on toast messages for validation — toasts should only be used for API-level or general submission errors, not field-level validation.

### Web and PWA feature parity

IMPORTANT: When implementing functionality that exists in both the web app and PWA, always ensure the functionality matches across both apps unless explicitly told otherwise. This includes:

- New pages/features added to the web app should also be added to the PWA (and vice versa)
- Bug fixes in shared functionality (timesheets, approvals, time entries, etc.) must be applied to both apps
- Business logic changes (validation, filtering, display rules) must be consistent across both apps
- UI patterns will differ (web uses tables/sidebar, PWA uses cards/bottom tabs) but the underlying functionality and data must match

The web app (`apps/web`, port 3001) is the office/management dashboard. The PWA (`apps/pwa`, port 3002) is the field-employee and tablet app. Both share the same backend API and should support the same features for users with appropriate permissions.

## Auth

Use BetterAuth for authentication (login, signup, sessions, password reset). Authorization is handled by a custom permission system using the `EmployeePermission` table.

- There is no `packages/auth` package — the BetterAuth server instance lives in `apps/api/src/lib/auth.ts`, and auth clients live in each app's lib directory (`apps/web/src/lib/auth-client.ts`, `apps/mobile/lib/auth-client.ts`). Permission constants and types live in `packages/shared/src/permissions.ts`.
- IMPORTANT: The BetterAuth handler must be mounted at `/api/auth/*` BEFORE `express.json()` middleware — placing `express.json()` before the BetterAuth handler will cause auth requests to hang.
- BetterAuth requires ESM (`"type": "module"` in package.json).

## Observability

### Logging (Pino)

- Use `pino-http` middleware to automatically log all requests with method, path, status code, response time, and authenticated user/employee ID.
- Do not log request or response bodies by default — they may contain sensitive data (passwords, PII).
- On error responses (4xx/5xx), log the sanitized request body (strip `password`, `token`, `secret`, `authorization` fields), error stack trace, authenticated user/employee ID, and request path.
- Log unexpected/unintended states as warnings even when handled gracefully — for example, missing data that should exist, enum values that don't match known values, or business logic branches that should be unreachable. These logs should include enough context to understand why the state occurred.
- Log levels: `error` for unhandled exceptions, 5xx, and external service failures; `warn` for 4xx responses and unintended states; `info` for request metadata; `debug` for detailed info only in development.
- Build a `sanitizeForLogging` utility in `lib/logging.ts` that strips sensitive fields from objects before they are logged.

### Monitoring (Sentry)

Sentry is used for error tracking and alerting across all apps. Skip Sentry's performance monitoring/tracing — it's unnecessary for a low-usage app.

- **Backend (`@sentry/node`):** Initialize in the Express app entry point. Catches unhandled exceptions, database failures, and external service errors. Errors will also be logged by Pino — that's fine, they serve different purposes (Pino for request context in logs, Sentry for alerting and error grouping).
- **Web (`@sentry/nextjs`):** Initialize in Next.js instrumentation. Catches unhandled JS errors, React rendering errors, and failed network requests. Upload source maps for readable stack traces.
- **Mobile (`@sentry/react-native`):** Initialize in the Expo app entry point. Catches native crashes, JS errors, and ANR (app not responding).

### Metrics (PostHog)

PostHog is used for product analytics on the frontend only — no backend SDK. Logs are for debugging (what went wrong), metrics are for understanding usage (what's happening).

- **Web (`posthog-js`):** auto page views, session replay, and heatmaps. Initialize in the web app's root layout.
- **Mobile (`posthog-react-native`):** auto screen views and session replay. Initialize in the mobile app's root layout.
- Call `posthog.identify()` with the user's ID and employee ID on login so events correlate across platforms.
- No custom event tracking — business events are already captured as database rows and can be queried directly.
- No backend PostHog SDK (`posthog-node`) is needed.

## Testing

We will only write tests for the backend. We will have two types of tests: unit tests and integration tests.

- Unit tests should be written for pure helper functions.
- Integration tests should be written for api routes.

We will use vitest for unit tests and vitest + supertest + testcontainers for integration tests. Testcontainers is used to start up a database and other services for integration tests.

When writing tests, follow these guidelines:

- Try to write tests first before implementing the functionality. For big refactors, write tests after the refactor is complete.
- Make sure all significant functionality is covered by tests.
- Do not write multiple tests for the same functionality.

We will use GitHub Actions for CI/CD. We will have the following workflows:

- Unit tests - run unit tests on every commit to the main branch
- Integration tests - run integration tests on every commit to the main branch
- Build - build the project on every commit to the main branch

## Environments & Debugging

- **Staging environment:** A full copy of the app used for testing and client demos. Same code as production, different data.
  - **Web:** Separate Vercel project pointing to the same repo/main branch, with environment variables pointing to the staging backend.
  - **Mobile:** EAS internal distribution build with a `staging` build profile and staging environment variables. Generates an install link for testing on devices.
  - **Backend:** Separate Railway service with its own database.
- **Seed script:** A script at `apps/api/prisma/seed.ts` that populates the staging database with realistic test data — employees with different permission sets, customers, projects in various states, time entries, expenses, etc. The seed script should be idempotent (safe to re-run) and resettable (can wipe and re-seed) and NOT contain any real user data or information (do not use real names or emails from the spec or references). When implementing the app for the first time, use the seed script to populate the database with test data, using `admin@cursive.team` for the admin user and `password` as a default password.
- **Production debugging:** Use PostHog session replay to see exactly what a user experienced, Sentry to see errors and stack traces, and Pino logs for request context. No impersonation is needed — these three tools together provide full visibility into any issue. Use direct database access via Railway's console to inspect or fix production data if needed.

## Security

BetterAuth handles the following security concerns automatically:

- **Password hashing:** scrypt with automatic 16-byte random salt per password. Salt is embedded in the hash string — no manual salt management needed.
- **Session tokens:** Cryptographically random, generated via `crypto.getRandomValues`. Stored plaintext in the database.
- **Session expiry:** 14-day expiry (configured via `session.expiresIn`) with sliding window — sessions auto-extend when the user is active after 1 day of inactivity. Both web and mobile use the same session configuration.
- **Cookies (web):** HTTP-only, Secure (in production), SameSite=Lax, signed using `BETTER_AUTH_SECRET`. Session tokens are never exposed to client-side JavaScript.
- **Mobile token storage:** Session tokens are stored in `expo-secure-store` via the `@better-auth/expo` plugin, not in AsyncStorage or other insecure storage.
- **Password reset:** Built-in token generation and verification with configurable expiry (default 1 hour).
- **CSRF protection:** Cookies are signed and verified by BetterAuth.
- **Only email + password auth is enabled** — no OAuth/social login providers.

### Additional security practices

- Check permissions on every route, server-side. Use a `requirePermissions(permissions: string[])` middleware function per-route that queries the `EmployeePermission` table after authenticating via BetterAuth's `getSession()`.
- Validate resource ownership, not just permission type. A user with `projects:view` should not be able to view projects they don't have access to via direct ID manipulation.
- Zod validation on every route input, no exceptions. Use the Zod validation helpers in the `shared` package.
- Validate IDs are the expected format (UUID for some, int for others). Don't let someone pass a string where an int is expected.
- Use Railway storage buckets with pre-signed upload and download URLs.
- Never commit `.env` files. Always add to `.gitignore`.

## Documentation

- Document all backend API endpoints in the `shared` package, where the request, response, and error responses are defined.
- Add comments for complex, unintuitive, or extremely important functionality in the codebase. Do not overuse comments.
- ALWAYS update documentation if meaningful changes are made to the codebase.
- The following files should be updated to reflect the latest changes to the codebase:
  - SPEC.md - source of truth for the project structure, tech stack, and functionality
  - AGENTS.md - instructions for coding agents to build the project
  - README.md - local developer setup and production deployment instructions

## Cursor Cloud specific instructions

### Services

| Service            | Start Command                   | Port                       | Notes                                        |
| ------------------ | ------------------------------- | -------------------------- | -------------------------------------------- |
| PostgreSQL 16      | `docker compose up -d postgres` | 5434                       | Docker must be running first                 |
| MinIO (S3 storage) | `docker compose up -d minio`    | 9002 (API), 9003 (Console) | Auto-creates bucket via minio-setup          |
| API (Express)      | `pnpm dev:api`                  | 4001                       | Requires `.env` and running DB               |
| Web (Next.js)      | `pnpm dev:web`                  | 3001                       | First page load triggers compilation (~2-5s) |
| PWA (Next.js)      | `pnpm dev:pwa`                  | 3002                       | Required for e2e field-employee flows        |

### Startup sequence

1. Ensure Docker daemon is running: `sudo dockerd &>/tmp/dockerd.log &` (if not already started)
2. `docker compose up -d` — starts PostgreSQL + MinIO
3. If DB is fresh: `pnpm migrate:dev` then `pnpm db:seed`
4. Start all three dev servers in background:
   - `pnpm dev:api > /tmp/api.log 2>&1 &`
   - `pnpm dev:web > /tmp/web.log 2>&1 &`
   - `pnpm dev:pwa > /tmp/pwa.log 2>&1 &`
5. Wait ~10 seconds for servers to be ready, then verify each is responding:
   - API: curl the `/api/health` endpoint on port 4001
   - Web: curl the `/login` page on port 3001
   - PWA: curl the `/login` page on port 3002

### Dual-app e2e testing setup

The web app (port 3001) is the office/management dashboard. The PWA (port 3002) is the field-employee mobile app. End-to-end flows are frequently tested across both — e.g. a foreman submits time in the PWA, a PM reviews/approves it in the web app. Any seed account (see README.md) can be used in either app.

When running both apps simultaneously, **open the PWA in a Chrome incognito window** (`Ctrl+Shift+N`). Both apps share the `localhost` cookie domain, so a regular window login on one will override the other's session. Incognito provides a separate cookie jar, keeping the two sessions independent.

### Key caveats

- **Docker in this environment** requires `fuse-overlayfs` storage driver and `iptables-legacy`. The Docker daemon may need to be started manually with `sudo dockerd`.
- **NEXT_PUBLIC_API_URL** must match the API server port (default 4001, set in `.env`). The fallback in code is port 4000, so the `.env` must be set correctly.
- **First page loads in Next.js dev** trigger compilation and can take 2-5 seconds. Wait for compilation to finish before testing page behavior.
- **`@spectra/shared` must be built** before running the API or web: `pnpm build:shared` (the `dev:api` and `dev:web` scripts do this automatically).
- **Mobile app lint** (`@spectra/mobile`) has a pre-existing ESLint flat config issue (ESLint 9 requires `eslint.config.js` but the mobile app uses the old format). Use `pnpm turbo lint` and expect the mobile lint to fail.
- **Integration tests** use Testcontainers to spin up ephemeral PostgreSQL containers, so Docker must be running. One customer creation test has a pre-existing failure.
- **Seed credentials**: `admin@cursive.team` / `password` (admin with all permissions). See README.md for all test accounts.

### Email access from Cursor Cloud agents

Use this flow when an agent needs to access the QA email inbox for manual verification (for example, password reset emails or notification QA):

1. Read credentials from environment variables in the terminal:
   - `printenv QA_TESTING_EMAIL_ADDRESS`
   - `printenv QA_TESTING_EMAIL_PASSWORD`
2. Use computer control to open Chrome and navigate to the correct mailbox provider based on the email domain:
   - `gmail.com` → `https://mail.google.com/`
   - `outlook.com`, `hotmail.com`, `live.com` → `https://outlook.live.com/mail/`
   - Other domains → the matching provider login page
3. Sign in with the env var values and complete any optional onboarding prompts (skip non-required setup prompts when possible).
4. If the provider blocks login with CAPTCHA, 2FA, suspicious-login checks, or recovery prompts that require out-of-band action, stop and report the exact blocker to the user.

Security and handling rules:

- Never hardcode QA email credentials in source files, tests, scripts, screenshots, or logs.
- Never commit `.env` files or credential values.
- Do not repeat the raw password in agent responses; describe success/failure without exposing secrets.
- Prefer using the existing signed-in browser session for follow-up QA steps unless the user explicitly asks to sign out.

### Standard commands reference

Refer to `README.md` for the full list of development commands. Key ones:

- Format check: `pnpm format:check`
- Lint: `pnpm turbo lint`
- Typecheck: `pnpm turbo typecheck`
- Unit tests: `pnpm --filter @spectra/api test:unit`
- Integration tests: `pnpm --filter @spectra/api test:integration`
- Build all: `pnpm turbo build`
