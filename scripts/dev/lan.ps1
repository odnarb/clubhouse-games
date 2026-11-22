[CmdletBinding()]
param(
  [switch]$Stop,
  [switch]$Status,
  [switch]$StartBackups,
  [switch]$UseLastBackup,
  [ValidateRange(30, 3600)][int]$BackupIntervalSeconds = 300,
  [switch]$OpenFirewall,
  [ValidateSet('Private', 'Public')][string]$FirewallProfile = 'Private',
  [string]$LanAddress,
  [string]$NodeDirectory,
  [string]$JavaHome
)

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$stateRoot = Join-Path $projectRoot '.cache/lan'
$statePath = Join-Path $stateRoot 'processes.json'
$dataPath = Join-Path $stateRoot 'firestore-data'
$utf8 = [Text.UTF8Encoding]::new($false)

function Is-PrivateAddress([string]$Address) {
  $parsed = $null
  if (-not [Net.IPAddress]::TryParse($Address, [ref]$parsed)) { return $false }
  $bytes = $parsed.GetAddressBytes()
  return $bytes.Length -eq 4 -and ($bytes[0] -eq 10 -or ($bytes[0] -eq 172 -and $bytes[1] -ge 16 -and $bytes[1] -le 31) -or ($bytes[0] -eq 192 -and $bytes[1] -eq 168))
}

function Process-Identity([int]$ProcessId) {
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
  if (-not $process) { return $null }
  return [pscustomobject]@{
    pid = [int]$process.ProcessId
    created = $process.CreationDate.ToUniversalTime().ToString('o')
    executable = $process.ExecutablePath
    parent = [int]$process.ParentProcessId
  }
}

function Matches-Process($Recorded, $Current) {
  if (-not $Current) { return $false }
  # PowerShell 7 may parse JSON ISO dates into DateTime, while Windows PowerShell
  # preserves strings. Compare exact UTC ticks, never their display formatting.
  return $Current.pid -eq $Recorded.pid -and
    ([datetime]$Current.created).ToUniversalTime().Ticks -eq ([datetime]$Recorded.created).ToUniversalTime().Ticks -and
    $Current.executable -eq $Recorded.executable
}

function Assert-Owned($Recorded) {
  $current = Process-Identity $Recorded.pid
  if ($current -and -not (Matches-Process $Recorded $current)) {
    throw "PID $($Recorded.pid) has been reused. No unrelated process will be stopped. Inspect $statePath."
  }
  return $current
}

function Write-State($State) {
  [IO.File]::WriteAllText($statePath, ($State | ConvertTo-Json -Depth 8), $utf8)
}

function Read-State {
  if (-not (Test-Path -LiteralPath $statePath)) { return $null }
  $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
  if ($state.version -ne 1 -or $state.root -ne $projectRoot -or $state.dataPath -ne $dataPath) {
    throw "The launcher state does not belong to this checkout: $statePath"
  }
  return $state
}

function Stop-OwnedProcess($Recorded) {
  if (-not (Assert-Owned $Recorded)) { return }
  $all = @(Get-CimInstance Win32_Process)
  $queue = [Collections.Generic.List[object]]::new()
  $queue.Add($Recorded)
  for ($index = 0; $index -lt $queue.Count; $index++) {
    $parent = $queue[$index]
    foreach ($child in $all | Where-Object { $_.ParentProcessId -eq $parent.pid }) {
      $identity = [pscustomobject]@{
        pid = [int]$child.ProcessId
        created = $child.CreationDate.ToUniversalTime().ToString('o')
        executable = $child.ExecutablePath
      }
      if (([datetime]$identity.created).ToUniversalTime().Ticks -ge ([datetime]$parent.created).ToUniversalTime().Ticks) { $queue.Add($identity) }
    }
  }
  # Stop the verified parent first so a watcher cannot respawn children during cleanup.
  foreach ($record in $queue) {
    if (Matches-Process $record (Process-Identity $record.pid)) {
      try { Stop-Process -Id $record.pid -ErrorAction Stop } catch {
        if (Matches-Process $record (Process-Identity $record.pid)) { throw }
      }
    }
  }
  foreach ($record in $queue) {
    for ($attempt = 0; $attempt -lt 10 -and (Matches-Process $record (Process-Identity $record.pid)); $attempt++) { Start-Sleep -Milliseconds 50 }
    if (Matches-Process $record (Process-Identity $record.pid)) { throw "Owned process $($record.pid) did not stop. The manifest was retained." }
  }
}

function Stop-Stack($State) {
  foreach ($service in $State.services) { $null = Assert-Owned $service }
  $emulator = $State.services | Where-Object { $_.name -eq 'firestore' } | Select-Object -First 1
  $backup = $State.services | Where-Object { $_.name -eq 'backup' } | Select-Object -First 1
  if ($backup -and (Assert-Owned $backup)) {
    # Let an in-progress export finish before stopping its process or exporting again.
    [IO.File]::WriteAllText((Join-Path $stateRoot 'backup.stop'), 'stop', $utf8)
    $deadline = [DateTime]::UtcNow.AddSeconds(60)
    while ((Assert-Owned $backup) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 250 }
    if (Assert-Owned $backup) { throw 'The backup helper has not finished its current export. Services were retained; retry -Stop shortly.' }
  }
  if ($emulator -and $State.firestoreReady -and -not (Assert-Owned $emulator)) {
    $remainingListeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -in 8085, 9150 })
    if ($remainingListeners.Count) {
      throw "The recorded Firebase hub exited, but emulator ports still have listeners (PID $($remainingListeners.OwningProcess -join ', ')). They were not stopped because their ownership cannot be verified. The manifest and any running database were retained; inspect the logs before recovery."
    }
    Write-Warning 'The recorded emulator already exited. No new export is possible; the previous saved snapshot is retained.'
  }
  if ($UseLastBackup) {
    # Explicit recovery choice after an interrupted export. Verify a usable snapshot first.
    $saved = & $emulator.executable (Join-Path $PSScriptRoot 'backups.mjs') selected
    if ($LASTEXITCODE -ne 0 -or -not $saved) { throw 'No verified saved backup is available; the running database was retained.' }
    Write-Warning 'Stopping with the selected saved backup. Changes since that snapshot will not be saved.'
  }
  foreach ($service in $State.services | Where-Object { $_.name -notin @('firestore','backup') }) { Stop-OwnedProcess $service }
  if ($emulator -and (Assert-Owned $emulator) -and $State.firestoreReady) {
    # Freeze application writes before exporting. A failed export leaves the database alive.
    $listener = Get-NetTCPConnection -State Listen -LocalPort 4400 -ErrorAction SilentlyContinue
    if (-not ($listener | Where-Object { $_.OwningProcess -eq $emulator.pid })) {
      throw "The owned Firestore hub is not ready on 4400. Its process was left running; inspect $($emulator.stderr) and retry -Stop."
    }
    if (-not $UseLastBackup) {
      try {
        $snapshot = & $emulator.executable (Join-Path $PSScriptRoot 'backups.mjs') snapshot shutdown
        if ($LASTEXITCODE -ne 0) { throw 'Snapshot validation or export failed.' }
        $savedSnapshot = $snapshot | ConvertFrom-Json
      } catch {
        throw "Firestore export failed; the database was left running to preserve its data. Retry -Stop after fixing the error. For interrupted-export recovery, see docs/LOCAL-BACKUPS.md. $($_.Exception.Message)"
      }
    }
    Stop-OwnedProcess $emulator
    if ($savedSnapshot) { Write-Output "Saved local accounts and games: $($savedSnapshot.id)" }
  } elseif ($emulator -and -not $State.firestoreReady) {
    # Startup never reached a usable database; no API was launched and the prior import remains on disk.
    Stop-OwnedProcess $emulator
  }
  if ($State.firewallCreated) {
    $rule = Get-NetFirewallRule -Name $State.firewallName -ErrorAction SilentlyContinue
    if ($rule -and $rule.Description -eq "Table121 LAN launcher: $projectRoot") {
      Remove-NetFirewallRule -Name $State.firewallName
    }
  }
  Remove-Item -LiteralPath $statePath -ErrorAction SilentlyContinue
  Write-Output 'Stopped the services owned by this launcher.'
}

function Get-Health([string]$Url) {
  try { return Invoke-RestMethod -Uri $Url -TimeoutSec 2 } catch { return $null }
}

function Show-State($State) {
  if (-not $State) { Write-Output 'No local LAN stack is recorded. Start it with scripts/dev/lan.ps1.'; return }
  foreach ($service in $State.services) {
    $current = Process-Identity $service.pid
    $label = if (Matches-Process $service $current) { 'running' } elseif ($current) { 'PID reused; not owned' } else { 'stopped' }
    Write-Output "$($service.name): $label (PID $($service.pid))"
  }
  $hub = Get-Health 'http://127.0.0.1:4400/emulators'
  $api = Get-Health 'http://127.0.0.1:8080/healthz'
  $web = Get-Health "$($State.url)/healthz"
  Write-Output "Firestore readiness: $([bool]$hub.firestore)"
  Write-Output "API readiness: $($api.status -eq 'ok' -and $api.storage -eq 'firestore')"
  Write-Output "Browser proxy readiness: $($web.status -eq 'ok' -and $web.storage -eq 'firestore')"
  Write-Output "Phone/browser: $($State.url)"
  $backupStatusPath = Join-Path $stateRoot 'backup-status.json'
  if (Test-Path -LiteralPath $backupStatusPath) {
    $backupStatus = Get-Content -LiteralPath $backupStatusPath -Raw | ConvertFrom-Json
    Write-Output "Last backup (UTC): $($backupStatus.lastSuccess)"
    if ($backupStatus.lastError) { Write-Warning "Backup needs attention: $($backupStatus.lastError)" }
  } else { Write-Output 'Last backup: not yet recorded' }
  Write-Output "Logs and process state: $stateRoot"
}

if (@($Stop.IsPresent, $Status.IsPresent, $StartBackups.IsPresent | Where-Object { $_ }).Count -gt 1) { throw 'Use only one of -Stop, -Status or -StartBackups.' }
if ($UseLastBackup -and -not $Stop) { throw '-UseLastBackup requires -Stop and explicitly discards changes newer than the last saved snapshot.' }
$previous = Read-State
if ($Status) { Show-State $previous; return }
if ($Stop) { if ($previous) { Stop-Stack $previous } else { Write-Output 'No owned LAN stack is recorded.' }; return }
if ($previous -and -not $StartBackups) {
  Show-State $previous
  throw 'A launcher state already exists. Use -Stop before starting again; services are never replaced or killed by port number.'
}

if ($StartBackups) {
  if (-not $previous -or -not $previous.firestoreReady) { throw 'Start the local stack before enabling backups.' }
  $emulator = $previous.services | Where-Object { $_.name -eq 'firestore' } | Select-Object -First 1
  if (-not $emulator -or -not (Assert-Owned $emulator)) { throw 'The recorded Firestore process is no longer owned.' }
  $existingBackup = $previous.services | Where-Object { $_.name -eq 'backup' } | Select-Object -First 1
  if ($existingBackup -and (Assert-Owned $existingBackup)) { Write-Output 'Automatic backups are already running.'; return }
  Remove-Item -LiteralPath (Join-Path $stateRoot 'backup.stop') -ErrorAction SilentlyContinue
  $stdout = Join-Path $stateRoot 'backup.stdout.log'; $stderr = Join-Path $stateRoot 'backup.stderr.log'
  $arguments = @(('"' + (Join-Path $PSScriptRoot 'backups.mjs') + '"'), 'watch', "$BackupIntervalSeconds")
  $process = Start-Process -FilePath $emulator.executable -ArgumentList $arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  $identity = Process-Identity $process.Id
  if (-not $identity) { throw "Backup helper exited. Read $stderr" }
  $previous.services = @($previous.services | Where-Object { $_.name -ne 'backup' }) + @([pscustomobject]@{ name = 'backup'; pid = $identity.pid; created = $identity.created; executable = $identity.executable; stdout = $stdout; stderr = $stderr })
  Write-State $previous
  Write-Output "Automatic backups enabled every $BackupIntervalSeconds seconds. Check -Status for the last completed snapshot."
  return
}

if (-not $LanAddress) {
  $candidates = @(Get-NetIPConfiguration | Where-Object { $_.NetAdapter.Status -eq 'Up' -and $_.IPv4DefaultGateway } | ForEach-Object {
    foreach ($address in $_.IPv4Address) { if (Is-PrivateAddress $address.IPAddress) { $address.IPAddress } }
  } | Select-Object -Unique)
  if ($candidates.Count -ne 1) { throw "Pass -LanAddress with this PC's private Wi-Fi/Ethernet IPv4 address. Candidates: $($candidates -join ', ')" }
  $LanAddress = $candidates[0]
}
if (-not (Is-PrivateAddress $LanAddress)) { throw '-LanAddress must be an RFC1918 private IPv4 address (10.x, 172.16-31.x, or 192.168.x).' }
if (-not (Get-NetIPAddress -AddressFamily IPv4 -IPAddress $LanAddress -ErrorAction SilentlyContinue)) { throw "$LanAddress is not assigned to this PC." }

$nodeCandidates = @()
if ($NodeDirectory) { $nodeCandidates += Join-Path $NodeDirectory 'node.exe' }
else {
  $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCommand) { $nodeCandidates += $nodeCommand.Source }
  if (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue) {
    $nodeCandidates += @(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies/node/bin/node.exe' })
  }
  $nodeCandidates += @(Get-ChildItem 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.*/dependencies/node/bin/node.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object FullName)
}
$nodeExe = $null
foreach ($candidate in $nodeCandidates) {
  if (Test-Path -LiteralPath $candidate) {
    $major = & $candidate -p 'parseInt(process.versions.node)' 2>$null
    if ($LASTEXITCODE -eq 0 -and [int]$major -ge 22) { $nodeExe = $candidate; break }
  }
}
if (-not $nodeExe) { throw 'Node 22+ is required. Pass -NodeDirectory with a current Node installation.' }
function Is-CurrentJava([string]$Directory) {
  if (-not $Directory) { return $false }
  $release = Join-Path $Directory 'release'
  if (-not (Test-Path -LiteralPath $release) -or -not (Test-Path -LiteralPath (Join-Path $Directory 'bin/java.exe'))) { return $false }
  $version = Get-Content -LiteralPath $release | Where-Object { $_ -match '^JAVA_VERSION="(\d+)' } | Select-Object -First 1
  return $version -and $version -match '^JAVA_VERSION="(\d+)' -and [int]$Matches[1] -ge 21
}
if (-not $JavaHome) {
  $javaCandidates = @($env:JAVA_HOME)
  $javaCommand = Get-Command java -ErrorAction SilentlyContinue
  if ($javaCommand) { $javaCandidates += Split-Path -Parent (Split-Path -Parent $javaCommand.Source) }
  $javaCandidates += @(Get-ChildItem 'C:/Program Files/Eclipse Adoptium/jdk-21*' -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | ForEach-Object FullName)
  $JavaHome = $javaCandidates | Where-Object { Is-CurrentJava $_ } | Select-Object -First 1
}
if (-not (Is-CurrentJava $JavaHome)) { throw 'Java 21+ is required. Pass -JavaHome with its installation directory.' }
foreach ($dependency in 'node_modules/firebase-tools/lib/bin/firebase.js', 'node_modules/tsx/dist/loader.mjs', 'node_modules/vite/bin/vite.js') {
  if (-not (Test-Path -LiteralPath (Join-Path $projectRoot $dependency))) { throw 'Run npm ci with Node 22+ before starting local testing.' }
}
foreach ($port in 5173, 8080, 8085, 4400, 4500, 9150) {
  $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
  if ($listeners.Count) { throw "Port $port is already in use (PID $($listeners.OwningProcess -join ', ')). Stop the corresponding development service, then retry. No process was changed." }
}

New-Item -ItemType Directory -Force -Path $stateRoot | Out-Null
$configPath = Join-Path $stateRoot 'firebase.json'
$config = @{
  firestore = @{ rules = (Join-Path $projectRoot 'firestore.rules'); indexes = (Join-Path $projectRoot 'firestore.indexes.json') }
  emulators = @{
    firestore = @{ host = '127.0.0.1'; port = 8085 }
    hub = @{ host = '127.0.0.1'; port = 4400 }
    logging = @{ host = '127.0.0.1'; port = 4500 }
    ui = @{ enabled = $false }
    singleProjectMode = $true
  }
}
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 6), $utf8)
$url = "http://${LanAddress}:5173"
$digest = [Security.Cryptography.SHA256]::Create()
$ruleSuffix = ([BitConverter]::ToString($digest.ComputeHash([Text.Encoding]::UTF8.GetBytes($projectRoot)))).Replace('-', '').Substring(0, 12)
$state = [pscustomobject]@{
  version = 1; root = $projectRoot; dataPath = $dataPath; url = $url; services = @()
  firestoreReady = $false
  firewallName = "Table121-LAN-$ruleSuffix"; firewallCreated = $false
}
$priorEnvironment = @{}
$environmentNames = @('PATH','JAVA_HOME','NODE_ENV','PORT','DEV_AUTH_ENABLED','STORAGE_DRIVER','GOOGLE_CLOUD_PROJECT','GCLOUD_PROJECT','FIRESTORE_PROJECT_ID','FIRESTORE_EMULATOR_HOST','FIREBASE_EMULATORS_PATH','VITE_DEV_AUTH','VITE_DEV_LAN','VITE_DEV_NATIVE_LAN','VITE_API_URL','TABLE121_API_PORT','CORS_ORIGINS','GOOGLE_APPLICATION_CREDENTIALS','K_SERVICE','FUNCTION_TARGET','GAE_ENV','CI')
foreach ($name in $environmentNames) { $priorEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }

function Start-ServiceProcess([string]$Name, [string[]]$Arguments) {
  $stdout = Join-Path $stateRoot "$Name.stdout.log"
  $stderr = Join-Path $stateRoot "$Name.stderr.log"
  # Start-Process joins ArgumentList; quote every native argument so spaces in the checkout are preserved.
  $quoted = @($Arguments | ForEach-Object { '"' + $_.Replace('"', '\"') + '"' })
  # Firebase stages exports relative to its cwd; keep them outside Vite's watched source tree.
  $workingDirectory = if ($Name -eq 'firestore') { $stateRoot } else { $projectRoot }
  $process = Start-Process -FilePath $nodeExe -ArgumentList $quoted -WorkingDirectory $workingDirectory -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  $identity = Process-Identity $process.Id
  if (-not $identity) { throw "$Name exited immediately. Read $stderr" }
  $record = [pscustomobject]@{ name = $Name; pid = $identity.pid; created = $identity.created; executable = $identity.executable; stdout = $stdout; stderr = $stderr }
  $state.services += $record
  Write-State $state
  return $record
}

function Wait-Ready($Service, [string]$Address, [scriptblock]$Accept, [int]$Seconds = 90) {
  $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
  while ([DateTime]::UtcNow -lt $deadline) {
    if (-not (Assert-Owned $Service)) { throw "$($Service.name) exited. Read $($Service.stderr) and $($Service.stdout)." }
    $response = Get-Health $Address
    if ($response -and (& $Accept $response)) { return }
    Start-Sleep -Milliseconds 500
  }
  throw "$($Service.name) was not ready within $Seconds seconds. Read $($Service.stderr) and $($Service.stdout)."
}

try {
  $env:PATH = "$(Split-Path -Parent $nodeExe);$(Join-Path $JavaHome 'bin');$env:PATH"
  $env:JAVA_HOME = $JavaHome
  $env:NODE_ENV = 'development'; $env:PORT = '8080'; $env:DEV_AUTH_ENABLED = 'true'; $env:STORAGE_DRIVER = 'firestore'
  $env:GOOGLE_CLOUD_PROJECT = 'demo-table121'; $env:GCLOUD_PROJECT = 'demo-table121'
  $env:FIRESTORE_PROJECT_ID = 'demo-table121'
  $env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'; $env:FIREBASE_EMULATORS_PATH = Join-Path $projectRoot '.cache/emulators'
  $env:VITE_DEV_AUTH = 'true'; $env:VITE_DEV_LAN = 'true'; $env:TABLE121_API_PORT = '8080'; $env:CI = 'true'
  $env:VITE_DEV_NATIVE_LAN = 'true'
  $env:CORS_ORIGINS = "$url,http://localhost:5173,http://127.0.0.1:5173"
  foreach ($name in 'VITE_API_URL','GOOGLE_APPLICATION_CREDENTIALS','K_SERVICE','FUNCTION_TARGET','GAE_ENV') { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
  if ($OpenFirewall) {
    $existingRule = Get-NetFirewallRule -Name $state.firewallName -ErrorAction SilentlyContinue
    if ($existingRule) { throw "Firewall rule $($state.firewallName) already exists. Inspect it before restarting with -OpenFirewall." }
    $null = New-NetFirewallRule -Name $state.firewallName -DisplayName 'Table121 local phone testing' -Description "Table121 LAN launcher: $projectRoot" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -LocalAddress $LanAddress -RemoteAddress LocalSubnet -Profile $FirewallProfile -Program $nodeExe
    $state.firewallCreated = $true
  }
  Write-State $state
  $emulatorArguments = @((Join-Path $projectRoot 'node_modules/firebase-tools/lib/bin/firebase.js'), 'emulators:start', '--only', 'firestore', '--project', 'demo-table121', '--config', $configPath, '--non-interactive')
  $selectedBackup = & $nodeExe (Join-Path $PSScriptRoot 'backups.mjs') selected-for-start
  if ($LASTEXITCODE -ne 0) { throw 'The selected database snapshot failed verification. Use backups.ps1 -List and restore a valid snapshot.' }
  if ($selectedBackup) { $emulatorArguments += @('--import', [string]$selectedBackup) }
  $firestore = Start-ServiceProcess 'firestore' $emulatorArguments
  Wait-Ready $firestore 'http://127.0.0.1:4400/emulators' { param($Response) $Response.firestore.port -eq 8085 } 120
  $state.firestoreReady = $true
  Write-State $state
  $api = Start-ServiceProcess 'api' @('--import', 'tsx', (Join-Path $projectRoot 'server/index.ts'))
  Wait-Ready $api 'http://127.0.0.1:8080/healthz' { param($Response) $Response.status -eq 'ok' -and $Response.storage -eq 'firestore' -and $Response.auth -eq 'development' }
  $web = Start-ServiceProcess 'web' @((Join-Path $projectRoot 'node_modules/vite/bin/vite.js'), '--host', $LanAddress, '--port', '5173', '--strictPort')
  Wait-Ready $web "$url/healthz" { param($Response) $Response.status -eq 'ok' -and $Response.storage -eq 'firestore' -and $Response.auth -eq 'development' }
  Remove-Item -LiteralPath (Join-Path $stateRoot 'backup.stop') -ErrorAction SilentlyContinue
  $null = Start-ServiceProcess 'backup' @((Join-Path $PSScriptRoot 'backups.mjs'), 'watch', "$BackupIntervalSeconds")
  Show-State $state
  Write-Output 'Open the phone URL on devices connected to the same trusted Wi-Fi/LAN. Choose a different local member name for each player.'
  Write-Output 'Stop and save: powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -Stop'
} catch {
  $failure = $_
  if (Test-Path -LiteralPath $statePath) {
    try { Stop-Stack $state } catch { Write-Warning "Startup cleanup needs attention: $($_.Exception.Message)" }
  }
  throw $failure
} finally {
  foreach ($name in $priorEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $priorEnvironment[$name], 'Process') }
}
