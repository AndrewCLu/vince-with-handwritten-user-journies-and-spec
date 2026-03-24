# Spectra OS

A custom operating system built for Spectra Electrical Construction. Full-stack monorepo with Express API, Next.js web app, and Expo mobile app.

## Tech Stack

- **Backend**: Express, Prisma, PostgreSQL, BetterAuth, Pino, Sentry
- **Web**: Next.js 15, Tailwind CSS 4, shadcn-style components
- **Mobile**: Expo SDK 52, React Native, NativeWind, Expo Router
- **Shared**: TypeScript types, Zod schemas, permission constants
- **Testing**: Vitest, Supertest, Testcontainers
- **Monorepo**: pnpm workspaces, Turborepo

## Prerequisites

- Node.js 20+
- pnpm 9+
- Docker (for local PostgreSQL and integration tests)
- Expo CLI (`npx expo`) for mobile development
- iOS Simulator (Xcode) and/or Android Emulator for mobile testing

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Set up environment variables

```bash
cp .env.example .env
```

Edit `.env` with your values. At minimum, you need:

- `DATABASE_URL` - PostgreSQL connection string
- `BETTER_AUTH_SECRET` - Random secret for BetterAuth (generate with `openssl rand -hex 32`)

### 3. Start local services

```bash
docker compose up -d
```

This starts:

- PostgreSQL 16 on port **5434**
- MinIO (S3-compatible storage) on port **9002** (API) and **9003** (console UI)

The MinIO console is available at http://localhost:9003 (user: `minioadmin`, pass: `minioadmin`).

### 4. Run database migrations

Prisma CLI doesn't automatically read the root `.env` file, so you need to pass it via `dotenv`:

```bash
pnpm --filter @spectra/api exec dotenv -e ../../.env -- prisma migrate dev
```

### 5. Generate Prisma client

This is automatically run after `migrate dev`, but you can run it manually if needed:

```bash
pnpm --filter @spectra/api exec dotenv -e ../../.env -- prisma generate
```

### 6. Build the shared package

The seed script and API server import from `@spectra/shared`, so build it before seeding:

```bash
pnpm --filter @spectra/shared build
```

### 7. Seed the database

```bash
pnpm --filter @spectra/api exec dotenv -e ../../.env -- tsx prisma/seed.ts
```

This populates the database with test data including employees, customers, projects, time entries, and more. See `apps/api/prisma/seed.ts` for details.

### 8. Start the development servers

In separate terminals:

```bash
# API server (port 4001)
pnpm --filter @spectra/api dev

# Web app (port 3001)
pnpm --filter @spectra/web dev

# Mobile app
pnpm --filter @spectra/mobile dev
```

If you prefer using the root helper scripts, run `pnpm dev:api` for the API. It automatically applies any pending Prisma migrations (`prisma migrate deploy`) before starting the server, which helps avoid schema drift issues during local development.

Or use Turborepo to run all at once:

```bash
pnpm turbo dev
```

### 9. Test accounts

The seed script creates the following users. All passwords are `password`.

| Email                   | Name           | Role                                 | Permissions                                                                       |
| ----------------------- | -------------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| admin@cursive.team      | Admin User     | Owner                                | admin (all access)                                                                |
| pm@cursive.team         | Pat Manager    | Project Manager (Journey 22 minimal) | customers:create, employees:create_field                                          |
| supervisor@cursive.team | Sam Supervisor | Supervisor                           | employees:view_field, projects:view, projects:manager                             |
| foreman@cursive.team    | Frank Foreman  | Foreman                              | employees:view_field, projects:view                                               |
| journeyman@cursive.team | Jay Walker     | Journeyman                           | (no permissions)                                                                  |
| office@cursive.team     | Olivia Office  | Office Staff                         | employees:view_all, projects:view, accounts_receivable, accounts_payable, payroll |

Alex Apprentice (EMP006) is an employee with no user account.

## Development Commands

### All packages

```bash
pnpm turbo build        # Build all packages
pnpm turbo typecheck    # Typecheck all packages
pnpm turbo lint         # Lint all packages
```

### API

```bash
pnpm dev:api                             # Root helper: build shared + apply pending migrations + start API
pnpm --filter @spectra/api dev              # Start dev server
pnpm --filter @spectra/api build            # Build
pnpm --filter @spectra/api typecheck        # Typecheck
pnpm --filter @spectra/api test:unit        # Run unit tests
pnpm --filter @spectra/api test:integration # Run integration tests (requires Docker)
pnpm --filter @spectra/api exec prisma studio # Open Prisma Studio
```

### Web

```bash
pnpm --filter @spectra/web dev       # Start dev server (port 3001, uses apps/web/.next-dev cache)
pnpm --filter @spectra/web build     # Production build
pnpm --filter @spectra/web typecheck # Typecheck
pnpm --filter @spectra/web lint      # Lint
```

### Mobile

```bash
pnpm --filter @spectra/mobile dev    # Start Expo dev server
```

Then press `i` for iOS Simulator or `a` for Android Emulator.

## Project Structure

```
spectra/
├── apps/
│   ├── api/          # Express backend
│   │   ├── prisma/   # Schema, migrations, seed
│   │   └── src/
│   │       ├── cron/      # Scheduled jobs (reminders, billing alerts, digests)
│   │       ├── lib/       # Auth, email, logging, storage, utilities
│   │       ├── middleware/ # Auth and permissions middleware
│   │       ├── routes/    # API route handlers
│   │       └── test/      # Test helpers
│   ├── web/          # Next.js web app
│   │   └── src/
│   │       ├── app/       # Pages (auth, dashboard)
│   │       ├── components/ui/ # Reusable UI components
│   │       └── lib/       # API client, auth, design tokens
│   └── mobile/       # Expo React Native app
│       ├── app/      # Screens (auth, app tabs)
│       ├── components/ui/ # Mobile UI components
│       └── lib/      # API client, auth, design tokens
└── packages/
    └── shared/       # Types, Zod schemas, permissions
```

## Mobile Deployment

The mobile app is distributed via an unlisted App Store listing. OTA (over-the-air) updates are handled by EAS Update, so most JS changes can be pushed instantly without App Store review.

### Initial Setup (one-time)

First, install EAS CLI globally:

```bash
npm install -g eas-cli
```

Then initialize and configure:

```bash
cd apps/mobile

# 1. Link to EAS project (writes projectId to app.json)
eas init

# 2. Set up Apple signing credentials (EAS manages certs/profiles for you)
eas credentials
```

After running `eas init`, update the placeholder values:

- `app.json` — `YOUR_EAS_PROJECT_ID` is auto-populated by `eas init`
- `eas.json` — set `ascAppId` and `appleTeamId` in the submit config
- `eas.json` — update `EXPO_PUBLIC_API_URL` for staging and production profiles

### App Icons

Replace the placeholder icons before your first App Store submission:

- `apps/mobile/assets/icon.png` — 1024x1024 PNG, no transparency, no rounded corners
- `apps/mobile/assets/splash-icon.png` — splash screen icon
- `apps/mobile/assets/adaptive-icon.png` — Android adaptive icon foreground

Expo/EAS Build handles resizing for all device sizes automatically.

### Building & Submitting

```bash
cd apps/mobile

# Build for App Store
eas build --platform ios --profile production

# Submit to App Store Connect
eas submit --platform ios --profile production
```

After submitting, configure the listing in [App Store Connect](https://appstoreconnect.apple.com):

1. Set distribution to **Unlisted**
2. Fill in required metadata (description, screenshots, privacy policy URL)
3. Add a demo account under App Review Information
4. Submit for review

### Pushing Updates

**JS-only changes** (most changes) — instant, no App Store review:

```bash
cd apps/mobile
eas update --branch production --message "description of changes"
```

**Native changes** (new permissions, SDK upgrades, new native modules) — requires rebuild + review:

```bash
cd apps/mobile
eas build --platform ios --profile production
eas submit --platform ios --profile production
# Then submit for review in App Store Connect
```

### Staging Builds

For internal testing with the staging API:

```bash
cd apps/mobile
eas build --platform ios --profile staging
```

This creates an internal distribution build. Install via the link EAS provides.

## Documentation

- [SPEC.md](./SPEC.md) - Full project specification (source of truth)
- [CLAUDE.md](./CLAUDE.md) - Development guidelines
- [AGENTS.md](./AGENTS.md) - AI assistant context
