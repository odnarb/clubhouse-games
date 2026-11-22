param([Parameter(Mandatory)][string]$ProjectRoot, [ValidateSet('running','stopped')][string]$Mode)
$ErrorActionPreference = 'Stop'
$expectedRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
if ([IO.Path]::GetFullPath($ProjectRoot) -ne $expectedRoot) { throw 'Backup ownership check belongs to another checkout.' }
$statePath = Join-Path $expectedRoot '.cache/lan/processes.json'
if ($Mode -eq 'stopped') {
  if (Test-Path -LiteralPath $statePath) { throw 'Stop the LAN stack with lan.ps1 -Stop before restoring or recovering a backup lock.' }
  $listeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -in 5173,8080,8085,4400,4500,9150 })
  if ($listeners.Count) { throw 'Local service ports are still occupied. Stop those services before restoring.' }
  return
}
if (-not (Test-Path -LiteralPath $statePath)) { throw 'No owned LAN stack is recorded.' }
$state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
if ($state.version -ne 1 -or $state.root -ne $expectedRoot -or $state.dataPath -ne (Join-Path $expectedRoot '.cache/lan/firestore-data') -or -not $state.firestoreReady) { throw 'The LAN manifest is not a ready stack belonging to this checkout.' }
$recorded = $state.services | Where-Object { $_.name -eq 'firestore' } | Select-Object -First 1
if (-not $recorded) { throw 'No owned Firestore hub is recorded.' }
$current = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$recorded.pid)" -ErrorAction Stop
if (-not $current -or $current.ExecutablePath -ne $recorded.executable -or $current.CreationDate.ToUniversalTime().Ticks -ne ([datetime]$recorded.created).ToUniversalTime().Ticks) { throw 'The recorded Firestore process is no longer owned.' }
$listener = @(Get-NetTCPConnection -State Listen -LocalPort 4400 -ErrorAction Stop)
if (-not ($listener | Where-Object { $_.OwningProcess -eq $recorded.pid })) { throw 'Port 4400 does not belong to the recorded Firestore hub.' }
