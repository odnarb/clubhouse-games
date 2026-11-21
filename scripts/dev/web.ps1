[CmdletBinding()]
param([string]$NodeDirectory, [int]$ApiPort=8080)
$ErrorActionPreference='Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$prior = @{}
foreach ($name in 'PATH','VITE_DEV_AUTH','VITE_API_URL') { $prior[$name]=[Environment]::GetEnvironmentVariable($name,'Process') }
try {
  if ($NodeDirectory) { $env:PATH="$NodeDirectory;$env:PATH" }
  $env:VITE_DEV_AUTH='true'; $env:VITE_API_URL="http://127.0.0.1:$ApiPort"
  Push-Location $root
  try { & node 'node_modules/vite/bin/vite.js'; if ($LASTEXITCODE -ne 0) { throw "Local web server exited with code $LASTEXITCODE." } } finally { Pop-Location }
} finally { foreach ($name in $prior.Keys) { [Environment]::SetEnvironmentVariable($name,$prior[$name],'Process') } }
