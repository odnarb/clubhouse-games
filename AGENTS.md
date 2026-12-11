# Table121

React + Vite + Tailwind CSS project exported from Figma Make and adapted into an Android app with Capacitor. Fireside is the interface for connected and offline play. The connected MVP uses Auth0, Express and Firestore. Offline mode uses local bot games and device storage. The original Desktop export is preserved; work in this workspace copy.

## Development Server

A server is not guaranteed to be running. Use `npm run dev` for local development (127.0.0.1:5173), or `npm run build` followed by `npm run preview` for the production bundle. Ignore Android and cache output in file watching, as configured in Vite.

- Preview URL: Read the URL printed by Vite
- Hot reload: Changes to source files are reflected immediately

## Project Structure

This is the canonical project structure. Start with task-relevant files below. Only follow imports or inspect other files when required, when a documented path is missing, or when the repository contradicts this guide.

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx` into the `#root` element
- `src/App.tsx` - Full-screen app entry, native lifecycle and Android back handling
- `src/index.css` - Global CSS entrypoint and Tailwind CSS v4 import
- `index.html` - Vite HTML shell containing the `#root` element and loading `src/main.tsx`
- `package.json` - Project dependencies and the Vite build, development, preview, and formatting scripts
- `vite.config.ts` - Vite configuration with React, Tailwind CSS v4 and the `@` alias for `src`
- `src/game/` - Rules, scoring and bot logic
- `src/mvp/` - Connected client, Auth0 sessions, API transport and online screens
- `shared/protocol.ts` - Public client/server contracts (never expose server-only hands/deck)
- `server/` - Auth0 validation, membership/game/social/tournament API, persistence and maintenance
- `src/online/` - Offline simulated service and versioned saved-state recovery
- `tests/server/` - Memory and real Firestore emulator conformance tests
- `scripts/dev/` - Local API, web and Firestore emulator launchers
- `scripts/gcp/`, `scripts/auth0/`, `infra/` - Manual CLI provisioning/deployment, dry runs by default
- `docs/DEPLOYMENT.md`, `docs/AUTH0.md`, `ROADMAP.md`, `VALIDATION-MVP.md` - Setup, work tracker and verified coverage
- `android/`, `capacitor.config.ts` - Android 12+ native host
- `ANDROID.md`, `scripts/build-android.ps1` - Build, signing, installation and native verification
- `package-lock.json` - Canonical dependency lock; use Node 24 (22.12+ supported) and npm

## Dependencies

- Runtime: React 19 and React DOM 19
- Styling: Tailwind CSS v4 with the `@tailwindcss/vite` plugin
- Build tooling: Vite 8, TypeScript 5.7, and `@vitejs/plugin-react`
- Formatting: oxfmt

## Verification and deployment boundaries

- Make a local Git commit after each completed, verified edit. Stage the files or hunks for that edit and leave unrelated work in place.
- Run `npm test`, `npm run test:server` and `npm run build:all` for relevant changes. For database changes, run the server suite with the local Firestore emulator; a skipped emulator test is not coverage of Firestore.
- Run `infra/validate.ps1` after changing deployment scripts. Do not claim this offline validation proves cloud IAM or live Auth0 settings.
- No CI/CD is requested. Deployment scripts are run locally with explicit project/tenant configuration.
- Never put secrets in `VITE_*`, commit credential files or upload debug signing keys. Keep generated APKs/captures under ignored `artifacts/`.
- Production must reject dev authentication, memory storage and emulator configuration. Preserve hidden-hand redaction, per-member authorization, transaction revision checks and idempotency.
- Accounts and tournament entries are free. Paid entries/Stripe remain disabled until that work is explicitly implemented.

## Styling

This project uses **Tailwind CSS v4** through the `@tailwindcss/vite` plugin configured in `vite.config.ts`. `src/index.css` imports Tailwind with `@import 'tailwindcss';`. Use Tailwind utility classes directly in JSX and put global CSS or Tailwind v4 theme customization in `src/index.css`. This scaffold does not need a Tailwind config file or PostCSS config.

`src/main.tsx` imports `src/index.css`, so global font wiring belongs in `src/index.css`. Keep CSS `@import` statements first, then add any `@font-face` rules and font-family defaults there.

Tailwind emits utility classes in `@layer utilities`, and CSS outside any cascade layer overrides every layer regardless of specificity. Put global element styles, such as resets and defaults for `body`, headings, `button`, or `input`, inside `@layer base { ... }` so utility classes on those elements still apply. Tailwind's Preflight already applies `box-sizing: border-box`, removes default margins, and sets `font: inherit` on form controls, so do not repeat those rules.
