[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$ProjectId,
  [Parameter(Mandatory)][string]$Auth0Domain,
  [Parameter(Mandatory)][string]$Auth0Audience,
  [Parameter(Mandatory)][string]$WebClientId,
  [string]$Region='us-central1',
  [string]$Service='table121-api',
  [string]$Repository='table121',
  [string]$ImageTag='',
  [string]$WebOrigin='',
  [string]$ApiUrl='',
  [string]$PublishedPlayStoreUrl='',
  [string]$ImpersonateServiceAccount,
  [switch]$SkipTests,
  [switch]$Apply
)
. (Join-Path $PSScriptRoot 'common.ps1')
Set-GcpContext $ProjectId $Region $ImpersonateServiceAccount ([bool]$Apply)
Assert-PublicAuth0Config $Auth0Domain $Auth0Audience
foreach ($name in @($Service,$Repository)) { if ($name -notmatch '^[a-z][a-z0-9-]{0,61}[a-z0-9]$') { throw 'Invalid service/repository name.' } }
if ($WebClientId -notmatch '^[A-Za-z0-9_-]+$') { throw 'WebClientId must be the public Auth0 SPA client ID.' }
if ($PublishedPlayStoreUrl -and $PublishedPlayStoreUrl -cne 'https://play.google.com/store/apps/details?id=com.table121.cribbage') {
  throw 'PublishedPlayStoreUrl must be the canonical Google Play listing for com.table121.cribbage.'
}
if (-not $ImageTag) { $ImageTag = 'local-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss') }
if ($ImageTag -notmatch '^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$') { throw 'Invalid container image tag.' }
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$image = "$Region-docker.pkg.dev/$ProjectId/$Repository/${Service}:$ImageTag"
$origins = @('https://localhost')
if ($WebOrigin) {
  $originUri = [Uri]$WebOrigin
  if ($originUri.Scheme -ne 'https' -or $originUri.AbsolutePath -ne '/' -or $originUri.Query -or $originUri.Fragment) { throw 'WebOrigin must be an HTTPS origin without a path, query or fragment.' }
  $origins += $WebOrigin.TrimEnd('/')
}
$environment = @{
  NODE_ENV='production'; STORAGE_DRIVER='firestore'; DEV_AUTH_ENABLED='false';
  GOOGLE_CLOUD_PROJECT=$ProjectId; AUTH0_DOMAIN=$Auth0Domain; AUTH0_AUDIENCE=$Auth0Audience;
  CORS_ORIGINS=($origins -join ',')
}
$envPath = Join-Path $root '.cache/deploy/run-env.json'
$priorImpersonation = $env:CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT
Write-Host "Local Docker build/push and Cloud Run deployment. Project=$ProjectId Region=$Region Apply=$Apply"
Write-Host 'Only public Auth0 client configuration goes into the web build. API keys/client secrets are not accepted by this script.'
Push-Location $root
try {
  # Docker's gcloud credential helper is a separate process; the CLI flag alone
  # would not propagate impersonation to it. Restore the caller's environment below.
  if ($Apply -and $ImpersonateServiceAccount) { $env:CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT = $ImpersonateServiceAccount }
  if ($Apply) {
    $null = Get-Command docker -ErrorAction Stop
    $null = Get-Command node -ErrorAction Stop
    if ([version](& node -p 'process.versions.node') -lt [version]'22.12.0') { throw 'Use Node 22.12 or newer for local checks.' }
    Invoke-LocalCommand 'docker' @('info','--format','{{.ServerVersion}}') -Execute
    $null = Read-GcpValue @('projects','describe',$ProjectId,'--format=value(projectId)')
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $envPath) | Out-Null
    $environment | ConvertTo-Json | Set-Content -LiteralPath $envPath -Encoding UTF8
  }
  if (-not $SkipTests) {
    Invoke-LocalCommand 'node' @('node_modules/tsx/dist/cli.mjs','--test','tests/*.test.ts') -Execute:$Apply
    Invoke-LocalCommand 'node' @('node_modules/tsx/dist/cli.mjs','--test','tests/server/*.test.ts') -Execute:$Apply
  }
  Invoke-GcpStep @('auth','configure-docker',"$Region-docker.pkg.dev")
  $buildArgs = @('build','--platform=linux/amd64','--pull','-t',$image,
    '--build-arg',"VITE_AUTH0_DOMAIN=$Auth0Domain",'--build-arg',"VITE_AUTH0_CLIENT_ID=$WebClientId",
    '--build-arg',"VITE_AUTH0_AUDIENCE=$Auth0Audience",'--build-arg',"VITE_API_URL=$ApiUrl")
  if ($PublishedPlayStoreUrl) {
    $buildArgs += @('--build-arg',"VITE_PLAY_STORE_URL=$PublishedPlayStoreUrl",'--build-arg','VITE_PLAY_STORE_PUBLISHED=true')
  }
  $buildArgs += '.'
  Invoke-LocalCommand 'docker' $buildArgs -Execute:$Apply
  Invoke-LocalCommand 'docker' @('push',$image) -Execute:$Apply
  Invoke-GcpStep @('run','deploy',$Service,'--region',$Region,'--image',$image,'--platform=managed',
    '--service-account',"table121-api@$ProjectId.iam.gserviceaccount.com",'--allow-unauthenticated',
    '--port=8080','--memory=512Mi','--cpu=1','--min-instances=0','--max-instances=3','--concurrency=40','--timeout=60',
    '--env-vars-file',$envPath)
  if ($Apply) {
    $url = Read-GcpValue @('run','services','describe',$Service,'--region',$Region,'--format=value(status.url)')
    $manifest = @{ project=$ProjectId; region=$Region; service=$Service; url=$url; image=$image; deployedAt=[DateTime]::UtcNow.ToString('o') }
    New-Item -ItemType Directory -Force -Path (Join-Path $root 'artifacts/deploy') | Out-Null
    $manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $root 'artifacts/deploy/cloud-run.json') -Encoding UTF8
    Write-Host "Cloud Run: $url"
    Write-Host 'Add this exact origin to the Auth0 SPA client callbacks, logout URLs and web origins (rerun configure.ps1), then complete the two-account smoke test.'
  }
} finally { Pop-Location; $env:CLOUDSDK_AUTH_IMPERSONATE_SERVICE_ACCOUNT = $priorImpersonation }
