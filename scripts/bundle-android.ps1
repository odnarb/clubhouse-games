[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Keystore,
  [Parameter(Mandatory)][string]$KeyAlias,
  [string]$NodeDirectory,
  [string]$SdkPath = (Join-Path $env:LOCALAPPDATA 'Android/Sdk'),
  [string]$JavaHome = $env:JAVA_HOME,
  [switch]$UseWindowsTrustStore
)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$androidRoot = Join-Path $projectRoot 'android'
$outputDir = Join-Path $projectRoot 'artifacts/release'
if ($KeyAlias.StartsWith('-')) { throw 'The upload key alias must not start with a dash.' }
$keystoreFile = (Get-Item -LiteralPath $Keystore -ErrorAction Stop).FullName
if (-not [IO.File]::Exists($keystoreFile)) { throw 'Select an existing upload keystore file.' }
if ($KeyAlias -eq 'androiddebugkey' -or $keystoreFile -eq (Join-Path $projectRoot '.cache/signing/table121-debug.keystore')) {
  throw 'Select the Play upload key. The development key is for debug APKs.'
}
if (-not $env:TABLE121_UPLOAD_STORE_PASSWORD) { throw 'Supply TABLE121_UPLOAD_STORE_PASSWORD in this process environment.' }
if (-not $JavaHome) { throw 'Set JAVA_HOME or pass -JavaHome pointing to JDK 21.' }
. (Join-Path $PSScriptRoot 'build-node.ps1')
$signer = Join-Path $JavaHome 'bin/jarsigner.exe'
$SdkPath = (Get-Item -LiteralPath $SdkPath -ErrorAction Stop).FullName
if (-not (Test-Path -LiteralPath $signer -PathType Leaf)) { throw 'JDK jarsigner is required.' }
if (-not (Test-Path -LiteralPath (Join-Path $SdkPath 'platforms/android-36/android.jar'))) { throw 'Install Android SDK platform 36.' }
function Invoke-Tool([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($Program)) failed with exit code $LASTEXITCODE." }
}

$prior = @{}
foreach ($name in 'PATH','JAVA_HOME','ANDROID_HOME','ANDROID_SDK_ROOT','ANDROID_USER_HOME','GRADLE_USER_HOME',
    'TABLE121_LOCAL_SERVER_URL','TABLE121_LOCAL_NATIVE','VITE_LOCAL_NATIVE','VITE_DEV_AUTH','VITE_DEV_LAN',
    'TABLE121_UPLOAD_STORE_PASSWORD','TABLE121_UPLOAD_KEY_PASSWORD') {
  $prior[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$pending = Join-Path $outputDir ('.pending-' + [guid]::NewGuid().ToString('N') + '.aab')
Push-Location $projectRoot
try {
  # Only jarsigner needs the upload key passwords. Vite, Capacitor and Gradle run without them.
  $env:TABLE121_UPLOAD_STORE_PASSWORD = $null
  $env:TABLE121_UPLOAD_KEY_PASSWORD = $null
  $node = Get-Table121BuildNode $NodeDirectory
  $env:PATH = "$(Split-Path -Parent $node);$($prior['PATH'])"
  $env:JAVA_HOME = $JavaHome
  $env:ANDROID_HOME = $SdkPath
  $env:ANDROID_SDK_ROOT = $SdkPath
  if (-not $env:ANDROID_USER_HOME) { $env:ANDROID_USER_HOME = Join-Path $projectRoot '.cache/android' }
  if (-not $env:GRADLE_USER_HOME) { $env:GRADLE_USER_HOME = Join-Path $projectRoot '.cache/gradle' }
  $env:TABLE121_LOCAL_SERVER_URL = $null
  $env:TABLE121_LOCAL_NATIVE = 'false'
  $env:VITE_LOCAL_NATIVE = 'false'
  $env:VITE_DEV_AUTH = 'false'
  $env:VITE_DEV_LAN = 'false'

  Invoke-Tool $node @('node_modules/typescript/bin/tsc','--noEmit')
  Invoke-Tool $node @('node_modules/vite/bin/vite.js','build')
  [IO.File]::WriteAllText((Join-Path $androidRoot 'local.properties'), "sdk.dir=$($SdkPath.Replace('\','/'))`n", [Text.UTF8Encoding]::new($false))
  Invoke-Tool $node @('node_modules/@capacitor/cli/bin/capacitor','sync','android')
  $gradleArgs = @('--no-daemon','--console=plain',':app:bundleRelease')
  if ($UseWindowsTrustStore) { $gradleArgs += @('-Djavax.net.ssl.trustStoreType=Windows-ROOT','-Djavax.net.ssl.trustStore=NONE') }
  Push-Location $androidRoot
  try { Invoke-Tool (Join-Path $androidRoot 'gradlew.bat') $gradleArgs } finally { Pop-Location }

  $unsigned = Join-Path $androidRoot 'app/build/outputs/bundle/release/app-release.aab'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [IO.Compression.ZipFile]::OpenRead($unsigned)
  try {
    if (-not $zip.GetEntry('base/assets/public/index.html') -or -not $zip.GetEntry('BundleConfig.pb')) { throw 'Missing bundled application assets.' }
    $reader = [IO.StreamReader]::new($zip.GetEntry('base/assets/capacitor.config.json').Open())
    try { $config = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
    if ($config.appId -ne 'com.table121.cribbage' -or $config.server.url -or
        $config.plugins.Table121Local.enabled -ne $false -or $config.plugins.Table121Local.defaultOrigin) {
      throw 'The Android bundle contains an unexpected application ID or local server configuration.'
    }
  } finally { $zip.Dispose() }

  $null = New-Item -ItemType Directory -Force -Path $outputDir
  $env:TABLE121_UPLOAD_STORE_PASSWORD = $prior['TABLE121_UPLOAD_STORE_PASSWORD']
  $env:TABLE121_UPLOAD_KEY_PASSWORD = if ($prior['TABLE121_UPLOAD_KEY_PASSWORD']) { $prior['TABLE121_UPLOAD_KEY_PASSWORD'] } else { $env:TABLE121_UPLOAD_STORE_PASSWORD }
  $keyOptions = @('-keystore',$keystoreFile,'-storepass:env','TABLE121_UPLOAD_STORE_PASSWORD')
  Invoke-Tool $signer ($keyOptions + @('-keypass:env','TABLE121_UPLOAD_KEY_PASSWORD','-signedjar',$pending,$unsigned,$KeyAlias))
  Invoke-Tool $signer (@('-verify','-strict') + $keyOptions + @($pending,$KeyAlias))
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $pending).Hash.ToLowerInvariant()
  $bundle = Join-Path $outputDir 'Table121-upload.aab'
  if ([IO.File]::Exists($bundle)) { [IO.File]::Replace($pending,$bundle,[NullString]::Value) }
  else { [IO.File]::Move($pending,$bundle) }
  Write-Output "Signed and verified bundle: $bundle"
  Write-Output "SHA-256: $hash"
} finally {
  Pop-Location
  foreach ($name in $prior.Keys) { [Environment]::SetEnvironmentVariable($name,$prior[$name],'Process') }
  if ([IO.File]::Exists($pending)) { [IO.File]::Delete($pending) }
}
