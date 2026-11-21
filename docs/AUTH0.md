# Auth0 account setup

Table121 uses Auth0 Universal Login for email/password signup, login, password reset, and logout. The browser and Android app are public PKCE clients. The backend validates access tokens and provisions a free membership from the authenticated subject on the first member request. Passwords and Auth0 client secrets never enter Firestore or the React bundle.

The tenant is not configured yet. Choose a tenant/domain and stable HTTPS API identifier, then run the local setup script. An audience identifier can be an HTTPS-shaped name; it does not have to serve a website. Use the same value everywhere.

## Provision from the CLI

The script uses the Auth0 Management API. Supply a short-lived Management API token for your tenant with these scopes:

- `read:resource_servers`, `create:resource_servers`, `update:resource_servers`
- `read:clients`, `create:clients`, `update:clients`
- `read:connections`, `create:connections`, `update:connections`

The setup reads no connection `options` and does not patch existing connection options. If you later change a connection's options, Auth0 requires the corresponding options-specific scopes. See [Auth0 connection-options scopes](https://auth0.com/docs/troubleshoot/product-lifecycle/deprecations-and-migrations/migrate-connection-options-scope).

Run from the repository root:

```powershell
$auth0Domain = 'YOUR_TENANT.us.auth0.com'
$auth0Audience = 'https://YOUR_API_IDENTIFIER'

# Plan: no token, network access, or tenant changes
./scripts/auth0/configure.ps1 -Domain $auth0Domain -Audience $auth0Audience

# Apply: paste the token at a hidden prompt, never in a saved command
$managementToken = Read-Host 'Auth0 Management API token' -AsSecureString
try {
  ./scripts/auth0/configure.ps1 -Domain $auth0Domain -Audience $auth0Audience -ManagementToken $managementToken -Apply
} finally { $managementToken.Dispose() }
```

Alternatively, a local process can supply `AUTH0_MANAGEMENT_TOKEN`. Clear it when finished. The script omits tokens and client-secret responses from output and saves only public configuration in `artifacts/auth0/public-config.json`. Do not grant Management API access to the web or Native application itself.

The setup ensures:

| Resource | Configuration |
| --- | --- |
| `Table121 API` | RS256 API, supplied audience, offline access enabled |
| `Table121 Web` | SPA; authorization code + PKCE; rotating refresh tokens; public client |
| `Table121 Android` | Native; authorization code + PKCE; rotating refresh tokens; public client |
| `Table121-Username-Password` | Auth0 database connection; email/password; self signup enabled on creation |

The names can be overridden using `-NamePrefix` and `-DatabaseConnection`. Repeated setup reuses exact resource names, preserves existing allowed callbacks/origins, and adds newly supplied origins. Duplicate names or a conflicting app type fail instead of selecting an arbitrary resource. An existing API must already use RS256. Existing database password/signup settings are preserved; confirm signup has not previously been disabled.

The script assigns the connection to both clients through the [dedicated connection/client endpoint](https://auth0.com/docs/api/management/v2/connections/patch-clients), preserving unrelated assignments. It does not use the deprecated `enabled_clients` update field. The clients do not use an embedded secret or the resource-owner-password grant.

## Redirects and origins

For local web work, the initial SPA callback and logout allowlists contain:

```text
http://localhost:5173/
http://127.0.0.1:5173/
```

Web origins and CORS origins use those values without a trailing slash. The application redirects to `location.origin + '/'`; setup preserves that exact slash for callback/logout matching.

After Cloud Run deployment, rerun the setup with the actual URL. This appends the deployed origin and retains existing local entries:

```powershell
$managementToken = Read-Host 'Auth0 Management API token' -AsSecureString
try {
  ./scripts/auth0/configure.ps1 -Domain $auth0Domain -Audience $auth0Audience -WebOrigins @('https://YOUR_DEPLOYED_SERVICE_URL') -ManagementToken $managementToken -Apply
} finally { $managementToken.Dispose() }
```

Use exact HTTPS origins for production. Add custom domains explicitly. Remove development origins from the production tenant manually when development moves to a separate tenant.

The Android callback **and logout URL** are exactly:

```text
com.table121.cribbage://YOUR_AUTH0_DOMAIN/capacitor/com.table121.cribbage/callback
```

Replace only `YOUR_AUTH0_DOMAIN` with the domain used by the application, without a protocol. The package/scheme is `com.table121.cribbage`. Android uses `https://localhost` inside its WebView; the Native client's origin configuration also permits `capacitor://localhost`. The application validates the callback domain/path and hands the response back to the Auth0 SDK, which performs PKCE/state validation.

## Client and server variables

| Variable | Where it belongs |
| --- | --- |
| `VITE_AUTH0_DOMAIN` | Web/APK build; Auth0 hostname |
| `VITE_AUTH0_AUDIENCE` | Web/APK build; API identifier |
| `VITE_AUTH0_CLIENT_ID` | SPA ID for web, Native ID for Android |
| `VITE_API_URL` | Empty for the Cloud Run hosted SPA; API HTTPS URL for Android/separate hosting |
| `AUTH0_DOMAIN`, `AUTH0_AUDIENCE` | API runtime; must match the client |
| `AUTH0_MANAGEMENT_TOKEN` | Optional temporary local provisioning process only |

All `VITE_` values are public and compiled into the application. Never place a client secret, Management API token, Google credential, Stripe secret, or signing key in them. The SDK keeps tokens in memory. A process restart can require login again; persistent native secure-storage sessions are a later enhancement. Refresh token rotation and logout should be verified on the actual tenant/device.

No Auth0 Action is required for membership provisioning. The backend uses the JWT subject, with an optional name claim; members can choose their display name in the app. The MVP does not require an email-verification claim to join. Do not treat the existence of a membership as proof of a verified email address.

## Finish tenant configuration and test

Configure the tenant's Universal Login experience and a production email provider/sender, then verify the signup and password-reset email templates. The setup script does not set provider credentials, branding, sender domain, or application legal links. New tenant defaults are not evidence that email delivery is ready for launch.

Test a new email/password account in a clean browser and on Android: signup, welcome/verification email, verification link, sign out, sign in, reset password, and return to the app after canceling login. Test two distinct accounts for membership and table access. The generated database connection must be enabled for both clients; an existing default database connection may also be enabled in a reused tenant, so review the login choices if the wrong database appears.

For a first-party app, review the API's user-consent behavior in Auth0 and confirm the intended signup experience. Enable relevant tenant attack protections and rate limits for public registration. Do not enable password grants to work around a callback or audience error; check the exact callback, client type, audience, issuer and deployed build variables instead.

Reference: [Auth0 client creation settings](https://auth0.com/docs/api/management/v2/clients/post-clients) and [database connection creation](https://auth0.com/docs/api/management/v2/connections/post-connections).
