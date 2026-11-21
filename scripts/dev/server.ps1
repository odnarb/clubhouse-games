[CmdletBinding()]
param([ValidateSet('memory','firestore')][string]$Storage='memory', [string]$NodeDirectory, [int]$Port=8080)
$ErrorActionPreference='Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$prior = @{}
foreach ($name in 'PATH','NODE_ENV','PORT','DEV_AUTH_ENABLED','STORAGE_DRIVER','GOOGLE_CLOUD_PROJECT','FIRESTORE_EMULATOR_HOST') { $prior[$name]=[Environment]::GetEnvironmentVariable($name,'Process') }
try {
  if ($NodeDirectory) { $env:PATH="$NodeDirectory;$env:PATH" }
  $env:NODE_ENV='development'; $env:PORT="$Port"; $env:DEV_AUTH_ENABLED='true'; $env:STORAGE_DRIVER=$Storage
  $env:GOOGLE_CLOUD_PROJECT='demo-table121'
  $env:FIRESTORE_EMULATOR_HOST=if ($Storage -eq 'firestore') { '127.0.0.1:8085' } else { $null }
  Push-Location $root
  try { & node 'node_modules/tsx/dist/cli.mjs' watch 'server/index.ts'; if ($LASTEXITCODE -ne 0) { throw "Local API exited with code $LASTEXITCODE." } } finally { Pop-Location }
} finally { foreach ($name in $prior.Keys) { [Environment]::SetEnvironmentVariable($name,$prior[$name],'Process') } }
