# Offline checks: no gcloud/Docker/Auth0 account or network access required.
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
function Assert-Infra([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
$files = @(Get-ChildItem -LiteralPath (Join-Path $root 'scripts'),(Join-Path $root 'scripts/gcp'),(Join-Path $root 'scripts/auth0'),(Join-Path $root 'scripts/dev'),$PSScriptRoot -Filter '*.ps1' -File)
foreach ($file in $files) {
  $tokens=$null; $parseErrors=$null
  $null=[System.Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$tokens,[ref]$parseErrors)
  Assert-Infra ($parseErrors.Count -eq 0) ("PowerShell parse errors: " + $file.Name + ' ' + ($parseErrors -join '; '))
}

# Guards make the dry-run promise executable: any unexpected external call fails.
function gcloud { throw 'Dry-run unexpectedly called gcloud.' }
function docker { throw 'Dry-run unexpectedly called Docker.' }
function npm { throw 'Dry-run unexpectedly called npm.' }
function node { throw 'Dry-run unexpectedly called Node.' }
function Invoke-RestMethod { throw 'Dry-run unexpectedly attempted HTTP.' }
$project='demo-table121'
& (Join-Path $root 'scripts/gcp/bootstrap.ps1') -ProjectId $project -DeployerMember 'user:deployer@example.com' *> $null
& (Join-Path $root 'scripts/gcp/firestore.ps1') -ProjectId $project *> $null
$deploy=Join-Path $root 'scripts/gcp/deploy.ps1'
$run=@{ProjectId=$project; Auth0Domain='example.us.auth0.com'; Auth0Audience='https://api.table121.example'; WebClientId='publicWebId'; ImageTag='validation'}
$defaultPlan=(& $deploy @run *>&1 | Out-String)
Assert-Infra ($defaultPlan -notmatch 'VITE_PLAY_STORE_') 'The default deploy must leave store distribution disabled.'
$storeUrl='https://play.google.com/store/apps/details?id=com.table121.cribbage'
$publishedPlan=(& $deploy @run -PublishedPlayStoreUrl $storeUrl *>&1 | Out-String)
Assert-Infra ($publishedPlan.Contains("--build-arg VITE_PLAY_STORE_URL=$storeUrl --build-arg VITE_PLAY_STORE_PUBLISHED=true")) 'The opt-in Docker build must compile the Play listing and publication flag.'
$rejected=$false
try { & $deploy @run -PublishedPlayStoreUrl 'https://play.google.com/store/apps/details?id=other.app' *> $null } catch { $rejected=$true }
Assert-Infra $rejected 'An unrelated Play listing must be rejected.'
& (Join-Path $root 'scripts/gcp/deploy-function.ps1') -ProjectId $project -EnableSchedule *> $null
& (Join-Path $root 'scripts/auth0/configure.ps1') -Domain 'example.us.auth0.com' -Audience 'https://api.table121.example' *> $null
$rejected=$false
try { & (Join-Path $root 'scripts/gcp/bootstrap.ps1') -ProjectId '../wrong-project' *> $null } catch { $rejected=$true }
Assert-Infra $rejected 'Invalid project IDs must fail before any action.'
Write-Host "Parsed $($files.Count) PowerShell scripts; all five mutation scripts passed offline dry runs."

# Exercise fresh provisioning and a repeat update against a local Management API
# double, including preservation of existing callbacks and omission of secrets.
$mockState=@{ Apis=@(); Clients=@(); Connections=@(); Assignments=@(); Creates=0 }
function Invoke-RestMethod {
  param([string]$Method='GET',[string]$Uri,$Headers,[string]$ContentType,[string]$Body)
  Assert-Infra ($Uri.StartsWith('https://example.us.auth0.com/api/v2/')) 'Unexpected Auth0 test URL.'
  Assert-Infra ($Headers.ContainsKey('Authorization')) 'Management API needs a bearer header.'
  $path=([Uri]$Uri).AbsolutePath.Substring('/api/v2/'.Length)
  $payload=if ($Body) { $Body | ConvertFrom-Json } else { $null }
  if ($Method -eq 'GET') {
    switch ($path) {
      'resource-servers' { return $mockState.Apis }
      'clients' { return $mockState.Clients }
      'connections' { return $mockState.Connections }
      default { throw "Unexpected GET $path" }
    }
  }
  if ($Method -eq 'POST') {
    $mockState.Creates++
    switch ($path) {
      'resource-servers' { $payload | Add-Member id 'api_1'; $mockState.Apis+=@($payload); return $payload }
      'clients' {
        $payload | Add-Member client_id ('client_' + $mockState.Clients.Count)
        $payload | Add-Member client_secret 'NEVER_PRINT_CLIENT_SECRET_TEST_SENTINEL'
        $mockState.Clients+=@($payload); return $payload
      }
      'connections' { $payload | Add-Member id 'con_1'; $mockState.Connections+=@($payload); return $payload }
      default { throw "Unexpected POST $path" }
    }
  }
  if ($Method -eq 'PATCH') {
    if ($path -eq 'resource-servers/api_1') { return }
    if ($path -eq 'connections/con_1/clients') {
      Assert-Infra (@($payload).Count -eq 2) 'Connection assignments must be a two-client JSON array.'
      $mockState.Assignments=@($payload); return
    }
    if ($path -like 'clients/*') {
      $id=$path.Split('/')[1]
      $payload | Add-Member client_id $id
      $mockState.Clients=@($mockState.Clients | Where-Object { $_.client_id -ne $id }) + @($payload)
      return
    }
  }
  throw "Unexpected Management API request: $Method $path"
}
$publicOutput=Join-Path $root '.cache/infra-validation/auth0-public.json'
$testToken=ConvertTo-SecureString 'test-token-not-real' -AsPlainText -Force
try {
  $setup=Join-Path $root 'scripts/auth0/configure.ps1'
  $first=(& $setup -Domain 'example.us.auth0.com' -Audience 'https://api.table121.example' -ManagementToken $testToken -OutputPath $publicOutput -Apply *>&1 | Out-String)
  Assert-Infra ($mockState.Creates -eq 4) 'First run should create one API, two clients and one database connection.'
  $second=(& $setup -Domain 'example.us.auth0.com' -Audience 'https://api.table121.example' -WebOrigins @('https://table121.example') -ManagementToken $testToken -OutputPath $publicOutput -Apply *>&1 | Out-String)
  Assert-Infra ($mockState.Creates -eq 4) 'Repeat run must reuse existing Auth0 resources.'
  $spa=@($mockState.Clients | Where-Object { $_.app_type -eq 'spa' })[0]
  Assert-Infra ($spa.callbacks -contains 'http://localhost:5173/' -and $spa.callbacks -contains 'https://table121.example/') 'Repeat setup must preserve callbacks and add the deployed origin with an exact trailing slash.'
  Assert-Infra ($spa.web_origins -contains 'https://table121.example' -and $spa.allowed_logout_urls -contains 'https://table121.example/') 'Browser origins omit the slash; callbacks/logout include it.'
  Assert-Infra ($spa.token_endpoint_auth_method -eq 'none' -and $spa.refresh_token.rotation_type -eq 'rotating') 'SPA must use PKCE-compatible public-client settings and rotating refresh tokens.'
  Assert-Infra (@($mockState.Assignments | Where-Object { $_.status }).Count -eq 2) 'Both client assignments must be enabled.'
  $saved=Get-Content -LiteralPath $publicOutput -Raw
  Assert-Infra (($first+$second+$saved) -notmatch 'NEVER_PRINT_CLIENT_SECRET_TEST_SENTINEL|test-token-not-real|client_secret') 'Credentials leaked into output.'
} finally { $testToken.Dispose() }
Write-Host 'Auth0 fresh/repeat provisioning, callback preservation, PKCE settings, connection assignments, and secret redaction passed against the offline API double.'

# Verify Firestore rule-release payloads and create-if-missing index behavior.
# The fake server appends its automatic __name__ field, as real Firestore does.
$firestoreState=@{ ByCollection=@{}; IndexCreates=0; RuleReleases=0 }
$mockLog=Join-Path $root '.cache/infra-validation/firestore-calls.log'
Set-Content -LiteralPath $mockLog -Value ''
function gcloud {
  if (($args -join ' ') -notmatch '^auth print-access-token ') { throw 'Unexpected gcloud call during offline Firestore check.' }
  $global:LASTEXITCODE=0
  return 'test-gcp-token-not-real'
}
function Invoke-RestMethod {
  param([string]$Method='GET',[string]$Uri,$Headers,[string]$ContentType,[string]$Body)
  Add-Content -LiteralPath $mockLog -Value "$Method $Uri"
  Assert-Infra ($Headers.ContainsKey('Authorization')) 'Firestore REST calls need a bearer header.'
  $payload=if ($Body) { $Body | ConvertFrom-Json } else { $null }
  if ($Uri -eq 'https://firebaserules.googleapis.com/v1/projects/demo-table121/rulesets' -and $Method -eq 'Post') {
    Assert-Infra ($payload.source.files[0].content -match 'allow read, write: if false') 'Client rules must deny direct access.'
    return [pscustomobject]@{ name='projects/demo-table121/rulesets/test-ruleset' }
  }
  if ($Uri -eq 'https://firebaserules.googleapis.com/v1/projects/demo-table121/releases/cloud.firestore') {
    if ($Method -eq 'GET') { return [pscustomobject]@{ name='projects/demo-table121/releases/cloud.firestore' } }
    if ($Method -eq 'Patch') {
      Assert-Infra ($payload.release.rulesetName -eq 'projects/demo-table121/rulesets/test-ruleset' -and $payload.updateMask -eq 'rulesetName') 'Invalid Firestore release update payload.'
      $firestoreState.RuleReleases++; return
    }
  }
  if ($Uri -match '^https://firestore.googleapis.com/v1/projects/demo-table121/databases/\(default\)/collectionGroups/([A-Za-z]+)/indexes$') {
    $collection=$Matches[1]
    if (-not $firestoreState.ByCollection.ContainsKey($collection)) { $firestoreState.ByCollection[$collection]=@() }
    if ($Method -eq 'GET') { return [pscustomobject]@{ indexes=@($firestoreState.ByCollection[$collection]) } }
    if ($Method -eq 'Post') {
      $payload.fields=@($payload.fields) + @([pscustomobject]@{fieldPath='__name__';order='ASCENDING'})
      $firestoreState.ByCollection[$collection]+=@($payload); $firestoreState.IndexCreates++; return
    }
  }
  throw "Unexpected Firestore REST request: $Method $Uri"
}
$indexCount=@((Get-Content -LiteralPath (Join-Path $root 'firestore.indexes.json') -Raw | ConvertFrom-Json).indexes).Count
$first=(& (Join-Path $root 'scripts/gcp/firestore.ps1') -ProjectId $project -Apply *>&1 | Out-String)
Assert-Infra ($firestoreState.IndexCreates -eq $indexCount) 'First Firestore run should create every declared composite index.'
$second=(& (Join-Path $root 'scripts/gcp/firestore.ps1') -ProjectId $project -Apply *>&1 | Out-String)
Assert-Infra ($firestoreState.IndexCreates -eq $indexCount -and $firestoreState.RuleReleases -eq 2) 'Repeat Firestore deployment should reuse all indexes and release the rules.'
Assert-Infra (($first+$second) -notmatch 'test-gcp-token-not-real') 'GCP bearer token leaked into output.'
Write-Host "Firestore rules and $indexCount composite indexes passed fresh/repeat REST checks, including array indexes and automatic document-name fields."
Write-Host 'These checks do not deploy resources or validate real tenant/IAM permissions. Docker/GCP/Auth0 live smoke tests remain required before launch.'
