[CmdletBinding()]
param([Parameter(Mandatory)][string]$ProjectId, [string]$Region='us-central1', [string]$ImpersonateServiceAccount, [switch]$Apply)
. (Join-Path $PSScriptRoot 'common.ps1')
Set-GcpContext $ProjectId $Region $ImpersonateServiceAccount ([bool]$Apply)
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$indexConfig = Get-Content -LiteralPath (Join-Path $projectRoot 'firestore.indexes.json') -Raw | ConvertFrom-Json
function Get-IndexSignature {
  param($Fields)
  return (($Fields | Where-Object { $_.fieldPath -ne '__name__' } | ForEach-Object {
    $mode = if ($_.PSObject.Properties.Name -contains 'order') { $_.order } elseif ($_.PSObject.Properties.Name -contains 'arrayConfig') { $_.arrayConfig } else { 'UNSUPPORTED' }
    $_.fieldPath + ':' + $mode
  }) -join '|')
}
Write-Host "Deploy deny-all client Firestore rules and required composite indexes to $ProjectId. Apply=$Apply"
if (-not $Apply) {
  Write-Host 'REST: create ruleset from firestore.rules; create/update release cloud.firestore.'
  foreach ($index in $indexConfig.indexes) { Write-Host ('REST: ensure index ' + $index.collectionGroup + ' ' + (Get-IndexSignature $index.fields)) }
  return
}

$accessToken = Read-GcpValue @('auth','print-access-token')
$headers = @{ Authorization = "Bearer $accessToken" }
try {
  $rulesRoot = "https://firebaserules.googleapis.com/v1/projects/$ProjectId"
  # Read a plain .NET string; Windows PowerShell 5.1 otherwise serializes
  # Get-Content's provider metadata into a large, invalid rules payload.
  $rulesText = [IO.File]::ReadAllText((Join-Path $projectRoot 'firestore.rules'))
  $rulesBody = @{ source = @{ files = @(@{ name='firestore.rules'; content=$rulesText }) } } | ConvertTo-Json -Depth 10
  $ruleset = Invoke-RestMethod -Method Post -Uri "$rulesRoot/rulesets" -Headers $headers -ContentType 'application/json' -Body $rulesBody
  $release = @{ name="projects/$ProjectId/releases/cloud.firestore"; rulesetName=$ruleset.name }
  $releaseExists = $true
  try { $null = Invoke-RestMethod -Uri "$rulesRoot/releases/cloud.firestore" -Headers $headers } catch {
    if ([int]$_.Exception.Response.StatusCode -ne 404) { throw }
    $releaseExists = $false
  }
  if ($releaseExists) {
    $body = @{ release=$release; updateMask='rulesetName' } | ConvertTo-Json -Depth 10
    $null = Invoke-RestMethod -Method Patch -Uri "$rulesRoot/releases/cloud.firestore" -Headers $headers -ContentType 'application/json' -Body $body
  } else {
    $null = Invoke-RestMethod -Method Post -Uri "$rulesRoot/releases" -Headers $headers -ContentType 'application/json' -Body ($release | ConvertTo-Json)
  }
  Write-Host 'Deny-all client rules released. Server SDK authorization is enforced through IAM and API access checks.'
  foreach ($index in $indexConfig.indexes) {
    $collection = [Uri]::EscapeDataString($index.collectionGroup)
    $uri = "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/collectionGroups/$collection/indexes"
    $existing = @()
    $pageUri = $uri
    do {
      $page = Invoke-RestMethod -Uri $pageUri -Headers $headers
      if ($page.PSObject.Properties.Name -contains 'indexes') { $existing += @($page.indexes) }
      $pageUri = if ($page.PSObject.Properties.Name -contains 'nextPageToken' -and $page.nextPageToken) { $uri + '?pageToken=' + [Uri]::EscapeDataString($page.nextPageToken) } else { $null }
    } while ($pageUri)
    $signature = Get-IndexSignature $index.fields
    $found = @($existing | Where-Object {
      $fieldSignature = Get-IndexSignature $_.fields
      $_.queryScope -eq $index.queryScope -and $fieldSignature -eq $signature
    })
    if (-not $found.Count) {
      $body = @{ queryScope=$index.queryScope; fields=$index.fields } | ConvertTo-Json -Depth 10
      $null = Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType 'application/json' -Body $body
      Write-Host "Index creation requested: $($index.collectionGroup) $signature"
    } else { Write-Host "Index already exists: $($index.collectionGroup) $signature" }
  }
  Write-Host 'Wait for new indexes to become READY before accepting production traffic. No existing indexes were deleted.'
} finally { $headers.Clear(); $accessToken = $null }
