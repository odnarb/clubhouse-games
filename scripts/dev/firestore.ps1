[CmdletBinding()]
param([switch]$RunTests, [string]$NodeDirectory)
$ErrorActionPreference='Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$previousPath = $env:PATH
$previousCache = $env:FIREBASE_EMULATORS_PATH
if ($NodeDirectory) { $env:PATH = "$NodeDirectory;$env:PATH" }
$env:FIREBASE_EMULATORS_PATH = Join-Path $root '.cache/emulators'
Push-Location $root
try {
  $null = Get-Command java -ErrorAction Stop
  $firebase = Join-Path $root 'node_modules/firebase-tools/lib/bin/firebase.js'
  if (-not (Test-Path -LiteralPath $firebase)) { throw 'Run npm ci first. firebase-tools is a local development dependency.' }
  if ($RunTests) {
    & node $firebase emulators:exec --only firestore --project demo-table121 'node node_modules/tsx/dist/cli.mjs --test tests/server/*.test.ts'
  } else {
    & node $firebase emulators:start --only firestore --project demo-table121
  }
  if ($LASTEXITCODE -ne 0) { throw "Firestore emulator failed ($LASTEXITCODE)." }
} finally { Pop-Location; $env:PATH=$previousPath; $env:FIREBASE_EMULATORS_PATH=$previousCache }
