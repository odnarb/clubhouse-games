# Local development and GCP deployment

The repository contains a React/Capacitor client, a Node API for Cloud Run, Firestore persistence, and an IAM-private Gen2 maintenance Function. Cloud Run serves both the built website and `/api` routes. Auth0 handles email/password registration and login. Membership is free; Stripe and paid tournaments are future work.

**Cloud services are not deployed yet.** The GCP project, region, Auth0 tenant, and client IDs remain to be selected. Examples below use placeholders. The deployment scripts default to printing a plan; add `-Apply` to execute it. There is no CI/CD or GitHub Actions workflow.

## Run locally without cloud accounts

Install Node 22.12+ (Node 24 recommended), Java 21+, and the locked npm dependencies. Run commands from the project root. A normal installation should report the intended Node version in `node --version`. The `-NodeDirectory` option on the development launchers can select another installation; they invoke the local JavaScript tools directly.

```powershell
npm ci
npm run build:all
npm run test:all
powershell -ExecutionPolicy Bypass -File infra/validate.ps1
```

For a local memory-backed API, open two terminals:

```powershell
# Terminal 1
./scripts/dev/server.ps1 -Storage memory
# Terminal 2
./scripts/dev/web.ps1
```

Use the local development sign-in in the UI. Browser refresh preserves the selected local identity; restarting the memory server resets its data. Offline bot practice is independent of the API. Development sign-in is allowed only in the development build on a loopback hostname and in a nonproduction backend; production images explicitly disable it.

For real Firestore transaction behavior, open the emulator first, then the API and web app:

```powershell
# Terminal 1: local-only demo project, no Google credentials required
./scripts/dev/firestore.ps1
# Terminal 2
./scripts/dev/server.ps1 -Storage firestore
# Terminal 3
./scripts/dev/web.ps1
```

The emulator listens on `127.0.0.1:8085`, with project ID `demo-table121`. Downloads are cached in `.cache/emulators`. Emulator data is temporary. Stop a separately running emulator before using the managed test command:

```powershell
./scripts/dev/firestore.ps1 -RunTests
```

If a corporate certificate authority is trusted by Windows but a Node download fails certificate validation, use `NODE_OPTIONS=--use-system-ca` with Node 24. Do not turn off TLS verification. Java must be on `PATH`; set `JAVA_HOME` to the actual JDK installation when required.

## Choose deployment configuration

`infra/deployment.example.json` lists the public inputs. It is a reference template, not a credential file or automatically loaded config. Supply explicit script parameters so the project is visible in each command.

| Input | Meaning |
| --- | --- |
| Project ID | Existing GCP project with billing enabled |
| Region | Cloud Run, Artifact Registry, Function and Scheduler region |
| Firestore location | Database location chosen at creation; confirm before applying bootstrap |
| Auth0 domain | Tenant hostname without `https://` |
| Audience | Stable HTTPS API identifier, shared by API and clients |
| SPA client ID | Public ID used in the Cloud Run web build |
| Native client ID | Separate public ID used in the Android build |
| Web origin | Exact deployed website origin or custom domain |

Install the Google Cloud CLI and Docker with Linux container support. The API image is built on the local machine and pushed to Artifact Registry. The Function bundle is prepared locally; Gen2 Functions uses an on-demand Cloud Build job to produce its runtime image. This is a manual CLI deployment, not a CI/CD pipeline.

## Authenticate the local CLI

A GCP API key cannot create infrastructure, push an image, or deploy a service. Authenticate the CLI using a Google identity that has deployment permissions. Local application-default credentials are only needed when running the server directly against a real Firestore project; deployed services use their attached service accounts.

```powershell
gcloud auth login
# Optional: only for local SDK access to a real project, never for the emulator
gcloud auth application-default login
```

For service-account impersonation, pass `-ImpersonateServiceAccount 'deployer@PROJECT_ID.iam.gserviceaccount.com'` to the GCP scripts. Your authenticated identity needs permission to impersonate that account. The Docker deployment propagates impersonation to its gcloud credential helper for the duration of the script and then restores the previous environment. See [Google's CLI authentication guide](https://docs.cloud.google.com/sdk/docs/authenticate).

If an organization supplies a service-account credential file, keep it outside the repository and authenticate with `gcloud auth activate-service-account --key-file 'C:\private\deployer.json'`. Do not commit it, bake it into an image, or put it in a `VITE_` variable. No deployment script generates a key.

## Bootstrap an existing project

Choose the real values before running these examples. First inspect the plan:

```powershell
$projectId = 'YOUR_PROJECT_ID'
$region = 'us-central1'
./scripts/gcp/bootstrap.ps1 -ProjectId $projectId -Region $region
# Execute after reviewing project and database location:
./scripts/gcp/bootstrap.ps1 -ProjectId $projectId -Region $region -DeployerMember 'user:YOUR_EMAIL' -Apply
./scripts/gcp/firestore.ps1 -ProjectId $projectId -Region $region -Apply
```

Bootstrap enables required APIs, ensures a Docker repository named `table121`, creates the default Firestore Native database with deletion protection if absent, and ensures four service accounts. It does not create a project or attach billing. Repeated runs inspect existing resources; permission/network failures stop the run instead of being treated as missing resources.

| Account | Granted access |
| --- | --- |
| `table121-api` | Firestore data access (`roles/datastore.user`) |
| `table121-maintenance` | Firestore data access (`roles/datastore.user`) |
| `table121-scheduler` | Invoker on the maintenance Function's underlying Cloud Run service, only when scheduling is enabled |
| `table121-build` | Cloud Build builder role for the Function image |

`-DeployerMember` grants `iam.serviceAccountUser` on these four service accounts. It does not grant project-wide deployment administration. The bootstrap operator must already be allowed to enable services, manage project IAM/service accounts, create the database, and create Artifact Registry repositories. Subsequent operators need Cloud Run/Functions deployment permissions, Artifact Registry writer, Cloud Build access, permission to act as the selected accounts, and rules/index administration when deploying Firestore configuration. Scheduler setup also requires Scheduler management. Organization policy can impose additional requirements; diagnose failed IAM operations before retrying.

All mobile/browser Firestore reads and writes are denied by `firestore.rules`. The API uses the server SDK with IAM and checks member/table authorization itself. `firestore.ps1` releases the rules and creates missing composite indexes without deleting existing indexes. Wait until indexes are **READY** before accepting traffic. Rules propagation and index creation are asynchronous. The rules and index JSON also support the local Firebase CLI emulator.

## Configure Auth0, then deploy the API

Follow [AUTH0.md](AUTH0.md) to create the API, SPA client, Native client, and email/password connection. Start with the local web origins; add the actual Cloud Run URL after the first deployment.

```powershell
$auth0Domain = 'YOUR_TENANT.us.auth0.com'
$auth0Audience = 'https://YOUR_API_IDENTIFIER'
$webClientId = 'YOUR_PUBLIC_SPA_CLIENT_ID'

./scripts/gcp/preflight.ps1 -ProjectId $projectId -Region $region
./scripts/gcp/deploy.ps1 -ProjectId $projectId -Region $region -Auth0Domain $auth0Domain -Auth0Audience $auth0Audience -WebClientId $webClientId
./scripts/gcp/deploy.ps1 -ProjectId $projectId -Region $region -Auth0Domain $auth0Domain -Auth0Audience $auth0Audience -WebClientId $webClientId -Apply
```

Preflight is read-only. Deployment runs the game/server tests, builds a Linux/amd64 image locally, pushes it, then deploys that exact tag. `-SkipTests` is available for a repeated deployment whose unchanged sources have already passed. The image build compiles the website and backend, runs as the unprivileged `node` user, and has production development-auth disabled. Generated output and credential patterns are excluded from the Docker build context; the Function uploads only its generated bundle and package manifests.

The service starts at zero minimum instances with a three-instance maximum, 512 MiB memory, and a 60-second request timeout. These are initial settings, not a load-test claim. Firestore, image storage, Function builds, and Scheduler can incur charges even with a zero minimum. Set a project budget and adjust limits for the expected usage before public launch.

Cloud Run allows public invocation so browser/native clients can reach Auth0-protected routes. This does not grant anonymous membership access: the API validates the Auth0 access token's signature, issuer, audience and expiry. The health endpoint and static website are public. The maintenance Function uses a separate private service.

The deployment prints the service URL and saves public metadata to `artifacts/deploy/cloud-run.json`. Its website uses same-origin API requests, and the API accepts its own origin. Android origin `https://localhost` is explicitly allowed. For a separately hosted website, pass its exact `-WebOrigin` and set `-ApiUrl` to the API's HTTPS URL. Do not use wildcard CORS origins.

Rerun the Auth0 setup with the exact deployed origin before testing sign-in. If needed, redeploy with `-WebOrigin` set to that URL. Changing Auth0 client IDs, API URL or other `VITE_` variables requires rebuilding the website/APK; runtime server environment variables cannot change values already compiled into the client.

When the Table121 listing is publicly available, add `-PublishedPlayStoreUrl 'https://play.google.com/store/apps/details?id=com.table121.cribbage'` to the deploy command. Use the canonical URL without tracking parameters. This builds the Google Play download button and matching QR code into the hosted website. Supply the option on subsequent deployments that should continue advertising Google Play. Omitting it builds the default “Coming soon” state.

## Deploy the maintenance Function

```powershell
# Print plan first
./scripts/gcp/deploy-function.ps1 -ProjectId $projectId -Region $region -EnableSchedule
# Optional: build/stage locally without gcloud or cloud changes
./scripts/gcp/deploy-function.ps1 -ProjectId $projectId -Region $region -PrepareOnly
# Deploy private HTTP Function and daily authenticated Scheduler job
./scripts/gcp/deploy-function.ps1 -ProjectId $projectId -Region $region -EnableSchedule -Apply
```

The Function exports `maintenance`, uses Node 22, and runs under `table121-maintenance`. The script stages only `function.mjs`, `package.json`, and the locked dependency manifest in `.cache/function-source`. It deploys with unauthenticated invocation disabled and verifies that no public invoker binding is present. Without `-EnableSchedule`, no schedule is created.

The optional daily Scheduler job uses an OIDC token issued for `table121-scheduler`, with the Function URL as its audience. Its permission is limited to invoking that service. Cleanup expires stale pending requests/invites, closes abandoned waiting tables, and removes expired rate-limit data. It does not delete completed match history or member accounts. Monitor the Function logs and a first scheduled invocation before relying on cleanup.

## Build the Android client against the live API

Select the **Native** client ID, not the SPA ID:

```powershell
$env:VITE_AUTH0_DOMAIN = $auth0Domain
$env:VITE_AUTH0_AUDIENCE = $auth0Audience
$env:VITE_AUTH0_CLIENT_ID = 'YOUR_PUBLIC_NATIVE_CLIENT_ID'
$env:VITE_API_URL = 'https://YOUR_DEPLOYED_SERVICE_URL'
$env:VITE_DEV_AUTH = 'false'
npm run android:debug
```

See [ANDROID.md](../ANDROID.md) for the Android SDK, signing, USB installation, and release build steps. The native app supports Android 12+ and returns from Auth0 through the registered `com.table121.cribbage` callback. Production APKs contain only public Auth0/API configuration. A release signing key remains local and must be supplied separately for distribution.

## Launch verification and rollback

The offline infrastructure checks in `infra/validate.ps1` parse scripts, exercise no-mutation plans, and mock Auth0 creation/update requests, callback preservation, and credential omission. They do not validate real IAM, a Docker daemon, an Auth0 tenant, or a deployed service. Record actual cloud/phone results in the project validation record after configuration is supplied.

Before opening the service, verify:

1. Health responds; unauthenticated member/API requests fail. A wrong-audience or expired token fails too.
2. Email/password signup, email delivery, verification link, reset password, login and logout work on web and the phone. Auth0 email verification is available; the MVP does not gate membership on the verification claim.
3. Two separate members can request/accept friendship, create/join/invite to a table, chat, play a full match, reconnect and see history. Private table data and the other player's hand remain inaccessible to unrelated members.
4. Free tournaments accept members and progress through their supported bracket flow. No paid entry is collected.
5. Data survives API restart; Firestore indexes are READY; emulator endpoints and development login are absent from the production configuration.
6. Anonymous Function requests are rejected, while the Scheduler run succeeds. API/Function logs contain no bearer tokens or passwords.
7. Portrait, landscape, keyboard, system-back and Auth0 callback behavior pass on the Android 12 phone.

Each API deploy uses a new image tag. To roll back, use Cloud Run traffic management to send traffic to a previously verified revision, or redeploy the prior image tag with the same public configuration. Keep old images until the new revision passes the two-account smoke test. There is no destructive database reset or automatic migration in these scripts.

Reference: [Artifact Registry local Docker workflow](https://docs.cloud.google.com/artifact-registry/docs/docker/store-docker-container-images), [Gen2 Function CLI deployment](https://docs.cloud.google.com/sdk/gcloud/reference/functions/deploy), and [Firestore rules releases](https://firebase.google.com/docs/rules/manage-deploy).
