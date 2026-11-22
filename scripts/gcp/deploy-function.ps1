[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$ProjectId,
  [string]$Region='us-central1',
  [string]$FunctionName='table121-maintenance',
  [string]$Schedule='every 24 hours',
  [string]$ImpersonateServiceAccount,
  [string]$NpmCliPath,
  [switch]$EnableSchedule,
  [switch]$PrepareOnly,
  [switch]$Apply
)
. (Join-Path $PSScriptRoot 'common.ps1')
Set-GcpContext $ProjectId $Region $ImpersonateServiceAccount ([bool]$Apply)
if ($Apply -and $PrepareOnly) { throw 'Choose -PrepareOnly for local staging or -Apply for deployment, not both.' }
$executeBuild = $Apply -or $PrepareOnly
if ($FunctionName -notmatch '^[a-z][a-z0-9-]{0,61}[a-z0-9]$') { throw 'Invalid function name.' }
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$stage = Join-Path $root '.cache/function-source'
$envPath = Join-Path $root '.cache/deploy/function-env.json'
$functionEnv = @{ NODE_ENV='production'; STORAGE_DRIVER='firestore'; DEV_AUTH_ENABLED='false'; GOOGLE_CLOUD_PROJECT=$ProjectId }
Write-Host "Build local function source and deploy an IAM-private Gen2 HTTP function. Apply=$Apply PrepareOnly=$PrepareOnly"
Push-Location $root
try {
  Invoke-LocalCommand 'node' @('server/build.mjs') -Execute:$executeBuild
  if ($executeBuild) {
    New-Item -ItemType Directory -Force -Path $stage,(Split-Path -Parent $envPath) | Out-Null
    # An allowlisted stage avoids uploading local credentials, Android keys, or captures.
    Copy-Item -LiteralPath (Join-Path $root 'server-dist/function.mjs') -Destination (Join-Path $stage 'function.mjs') -Force
    # npm lockfiles have a packages[""] key, which Windows PowerShell's JSON
    # conversion cannot represent. Read only the needed locked versions in Node.
    $dependencyJson = & node -p "JSON.stringify(Object.fromEntries(['@google-cloud/functions-framework','@google-cloud/firestore'].map(name => [name, require('./package-lock.json').packages['node_modules/' + name].version])))"
    if ($LASTEXITCODE -ne 0) { throw 'Required locked Function dependencies are missing. Run npm ci first.' }
    $dependencies = $dependencyJson | ConvertFrom-Json
    $manifest = [ordered]@{ name='table121-maintenance'; version='0.1.0'; private=$true; type='module'; main='function.mjs'; engines=@{node='22'}; scripts=@{start='functions-framework --target=maintenance'}; dependencies=$dependencies }
    $rootManifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
    if ($rootManifest.PSObject.Properties.Name -contains 'overrides') { $manifest.overrides = $rootManifest.overrides }
    $manifest | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath (Join-Path $stage 'package.json') -Encoding UTF8
    Copy-Item -LiteralPath (Join-Path $root 'package-lock.json') -Destination (Join-Path $stage 'package-lock.json') -Force
    [IO.File]::WriteAllLines((Join-Path $stage '.gcloudignore'), [string[]]@('**','!function.mjs','!package.json','!package-lock.json','!.gcloudignore'), [Text.UTF8Encoding]::new($false))
    $functionEnv | ConvertTo-Json | Set-Content -LiteralPath $envPath -Encoding UTF8
    if (-not $NpmCliPath) {
      $npmPath = (Get-Command npm -ErrorAction Stop).Source
      $bundledCli = Join-Path (Split-Path -Parent $npmPath) 'node_modules/npm/bin/npm-cli.js'
      $NpmCliPath = if (Test-Path -LiteralPath $bundledCli) { $bundledCli } else { $npmPath }
    }
    if (-not (Test-Path -LiteralPath $NpmCliPath -PathType Leaf) -or [IO.Path]::GetExtension($NpmCliPath) -in @('.ps1','.cmd','.bat')) { throw 'Supply -NpmCliPath pointing to npm/bin/npm-cli.js.' }
    Push-Location $stage
    try { Invoke-LocalCommand 'node' @($NpmCliPath,'install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund') -Execute } finally { Pop-Location }
  } else { Write-Host 'Stage only function.mjs, package.json and package-lock.json under .cache/function-source; dependency versions come from the root lock.' }
  if ($PrepareOnly) { Write-Host "Local Function source prepared at $stage. No cloud commands were run."; return }
  Invoke-GcpStep @('functions','deploy',$FunctionName,'--gen2','--runtime=nodejs22','--region',$Region,'--source',$stage,
    '--entry-point=maintenance','--trigger-http','--no-allow-unauthenticated',
    '--service-account',"table121-maintenance@$ProjectId.iam.gserviceaccount.com",
    '--build-service-account',"projects/$ProjectId/serviceAccounts/table121-build@$ProjectId.iam.gserviceaccount.com",
    '--memory=256Mi','--timeout=120s','--max-instances=1','--env-vars-file',$envPath)
  $uri = '<private-function-uri>'
  $runService = $FunctionName
  if ($Apply) {
    $uri = Read-GcpValue @('functions','describe',$FunctionName,'--gen2','--region',$Region,'--format=value(serviceConfig.uri)')
    $resource = Read-GcpValue @('functions','describe',$FunctionName,'--gen2','--region',$Region,'--format=value(serviceConfig.service)')
    $runService = ($resource -split '/')[-1]
    $policy = Read-GcpValue @('run','services','get-iam-policy',$runService,'--region',$Region,'--format=json') | ConvertFrom-Json
    $bindings = if ($policy.PSObject.Properties.Name -contains 'bindings') { @($policy.bindings) } else { @() }
    foreach ($binding in $bindings) {
      if ($binding.role -eq 'roles/run.invoker' -and @($binding.members | Where-Object { $_ -in @('allUsers','allAuthenticatedUsers') }).Count) {
        throw 'Maintenance function is unexpectedly public. Remove the public invoker binding before enabling its schedule.'
      }
    }
    Write-Host "Private maintenance function: $uri"
  }
  if ($EnableSchedule) {
    $scheduler = "table121-scheduler@$ProjectId.iam.gserviceaccount.com"
    Invoke-GcpStep @('run','services','add-iam-policy-binding',$runService,'--region',$Region,'--member',"serviceAccount:$scheduler",'--role=roles/run.invoker')
    $job = "$FunctionName-daily"
    $jobArgs = @('--location',$Region,'--schedule',$Schedule,'--time-zone=Etc/UTC','--uri',$uri,'--http-method=POST',
      '--oidc-service-account-email',$scheduler,'--oidc-token-audience',$uri,'--message-body={}')
    Ensure-GcpResource @('scheduler','jobs','describe',$job,'--location',$Region) (@('scheduler','jobs','create','http',$job) + $jobArgs)
    Invoke-GcpStep (@('scheduler','jobs','update','http',$job) + $jobArgs)
  }
} finally { Pop-Location }
