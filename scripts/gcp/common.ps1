Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Set-GcpContext {
  param([string]$ProjectId, [string]$Region, [string]$ImpersonateServiceAccount, [bool]$Apply)
  if ($ProjectId -notmatch '^[a-z][a-z0-9-]{4,28}[a-z0-9]$') { throw 'Supply an explicit valid GCP project ID, not a project name or API key.' }
  if ($Region -notmatch '^[a-z]+-[a-z]+[0-9]+$') { throw 'Supply a regional GCP location, for example us-central1.' }
  if ($ImpersonateServiceAccount -and $ImpersonateServiceAccount -notmatch '^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$') { throw 'Invalid impersonated service-account email.' }
  $script:GcpContext = @{ ProjectId=$ProjectId; Region=$Region; Apply=$Apply; Impersonate=$ImpersonateServiceAccount }
  if ($Apply) { $null = Get-Command gcloud -ErrorAction Stop }
}

function Get-GcpArguments {
  param([string[]]$Arguments)
  $result = @($Arguments) + @('--project', $script:GcpContext.ProjectId, '--quiet')
  if ($script:GcpContext.Impersonate) { $result += @('--impersonate-service-account', $script:GcpContext.Impersonate) }
  return $result
}

function Invoke-LocalCommand {
  param([string]$Program, [string[]]$Arguments, [switch]$Execute)
  # Arguments in these scripts contain public configuration only, never credentials.
  Write-Host ($Program + ' ' + ($Arguments -join ' '))
  if ($Execute) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE." }
  }
}

function Invoke-GcpStep {
  param([string[]]$Arguments)
  Invoke-LocalCommand -Program 'gcloud' -Arguments (Get-GcpArguments $Arguments) -Execute:$script:GcpContext.Apply
}

function Read-GcpValue {
  param([string[]]$Arguments)
  if (-not $script:GcpContext.Apply) { throw 'Read-GcpValue is only for an applied run.' }
  $allArguments = Get-GcpArguments $Arguments
  $value = & gcloud @allArguments
  if ($LASTEXITCODE -ne 0) { throw ('gcloud read failed: ' + ($Arguments[0..([Math]::Min(2, $Arguments.Length - 1))] -join ' ')) }
  return ($value -join "`n").Trim()
}

function Ensure-GcpResource {
  param([string[]]$Describe, [string[]]$Create)
  if (-not $script:GcpContext.Apply) { Invoke-GcpStep $Create; return }
  $readArguments = Get-GcpArguments (@($Describe) + @('--format=json'))
  $previousPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $output = & gcloud @readArguments 2>&1
    $resultCode = $LASTEXITCODE
  } finally { $ErrorActionPreference = $previousPreference }
  if ($resultCode -eq 0) { return }
  if (($output -join "`n") -notmatch 'NOT_FOUND|not found|does not exist|was not found') {
    throw ('Cannot inspect the existing resource. Resolve permissions/connectivity before retrying: ' + ($Describe -join ' '))
  }
  Invoke-GcpStep $Create
}

function Assert-PublicAuth0Config {
  param([string]$Domain, [string]$Audience)
  if ($Domain -notmatch '^[a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$') { throw 'Auth0Domain must be a hostname without https:// or a path.' }
  $uri = $null
  if (-not [Uri]::TryCreate($Audience, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https') { throw 'Auth0Audience must be an HTTPS API identifier.' }
}
