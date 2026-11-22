[CmdletBinding()]
param([switch]$List, [switch]$Snapshot, [string]$Restore, [switch]$RecoverLock, [string]$NodeDirectory)
$ErrorActionPreference = 'Stop'
if (@($List.IsPresent, $Snapshot.IsPresent, [bool]$Restore, $RecoverLock.IsPresent | Where-Object { $_ }).Count -gt 1) { throw 'Choose only one backup action.' }
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$candidates = @()
if ($NodeDirectory) { $candidates += Join-Path $NodeDirectory 'node.exe' }
else {
  $statePath = Join-Path $projectRoot '.cache/lan/processes.json'
  if (Test-Path -LiteralPath $statePath) {
    $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    if ($state.root -eq $projectRoot) { $candidates += @($state.services | Where-Object { $_.name -eq 'firestore' } | ForEach-Object executable) }
  }
  $command = Get-Command node -ErrorAction SilentlyContinue
  if ($command) { $candidates += $command.Source }
  $candidates += @(Get-ChildItem 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.*/dependencies/node/bin/node.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object FullName)
}
$nodeExe = $null
foreach ($candidate in $candidates) {
  if (Test-Path -LiteralPath $candidate) {
    $major = & $candidate -p 'parseInt(process.versions.node)' 2>$null
    if ($LASTEXITCODE -eq 0 -and [int]$major -ge 22) { $nodeExe = $candidate; break }
  }
}
if (-not $nodeExe) { throw 'Node 22+ is required. Pass -NodeDirectory with its installation directory.' }
$action = if ($Snapshot) { 'snapshot' } elseif ($Restore) { 'restore' } elseif ($RecoverLock) { 'recover-lock' } else { 'list' }
if ($Restore) { & $nodeExe (Join-Path $PSScriptRoot 'backups.mjs') $action $Restore }
else { & $nodeExe (Join-Path $PSScriptRoot 'backups.mjs') $action }
if ($LASTEXITCODE -ne 0) { throw 'The backup operation did not complete. See the message above; existing snapshots were preserved.' }
