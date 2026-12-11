[CmdletBinding()]
param(
  [string]$NodeDirectory,
  [string]$SdkPath = (Join-Path $env:LOCALAPPDATA 'Android/Sdk'),
  [string]$JavaHome = $env:JAVA_HOME,
  [switch]$UseWindowsTrustStore,
  [string]$LocalServerUrl,
  # Accepted for older build commands. Wi-Fi setup is available in every sideload APK.
  [switch]$LocalTesting,
  # Keep this build off the Wi-Fi update feed while testing it on an emulator.
  [switch]$StageOnly,
  [switch]$SkipWebBuild
)

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$androidRoot = Join-Path $projectRoot 'android'
$cacheRoot = Join-Path $projectRoot '.cache'
$artifactRoot = if ($StageOnly) { Join-Path $cacheRoot 'android-candidate' } else { Join-Path $projectRoot 'artifacts' }

function Invoke-Checked {
  param([string]$Program, [string[]]$Arguments)
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$Program failed with exit code $LASTEXITCODE."
  }
}

# A browser manifest reader or virus scanner can briefly hold a Windows sharing lock.
function Publish-StagedFile([string]$Source, [string]$Destination) {
  for ($attempt = 1; ; $attempt++) {
    try {
      if ([IO.File]::Exists($Destination)) {
        [IO.File]::Replace($Source, $Destination, [NullString]::Value)
      } else {
        [IO.File]::Move($Source, $Destination)
      }
      return
    } catch [IO.IOException] {
      $code = $_.Exception.GetBaseException().HResult -band 0xffff
      if ($code -notin 32,33 -or $attempt -ge 25) { throw }
      Start-Sleep -Milliseconds 200
    }
  }
}

. (Join-Path $PSScriptRoot 'build-node.ps1')
$nodeExe = Get-Table121BuildNode $NodeDirectory
$NodeDirectory = Split-Path -Parent $nodeExe
if (-not $JavaHome) { throw 'Set JAVA_HOME or pass -JavaHome pointing to JDK 21.' }
$javaExe = Join-Path $JavaHome 'bin/java.exe'
$keytoolExe = Join-Path $JavaHome 'bin/keytool.exe'
if (-not (Test-Path -LiteralPath $javaExe)) { throw "Java was not found at $javaExe." }
if (-not (Test-Path -LiteralPath (Join-Path $SdkPath 'platforms/android-36/android.jar'))) {
  throw "Android API 36 is required in $SdkPath. Pass -SdkPath for the complete SDK installation."
}
$capacitorCli = Join-Path $projectRoot 'node_modules/@capacitor/cli/bin/capacitor'
$viteCli = Join-Path $projectRoot 'node_modules/vite/bin/vite.js'
$typescriptCli = Join-Path $projectRoot 'node_modules/typescript/bin/tsc'
if (-not (Test-Path -LiteralPath $capacitorCli)) { throw 'Dependencies are missing. Run npm ci with Node 22.12+ first.' }

$priorEnvironment = @{}
foreach ($name in 'PATH','JAVA_HOME','ANDROID_HOME','ANDROID_SDK_ROOT','ANDROID_USER_HOME','GRADLE_USER_HOME','TABLE121_LOCAL_SERVER_URL','TABLE121_LOCAL_NATIVE','VITE_LOCAL_NATIVE') {
  $priorEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

Push-Location $projectRoot
try {
  # The optional address pre-fills Wi-Fi settings. Both play modes use the same app.
  $env:TABLE121_LOCAL_SERVER_URL = $LocalServerUrl
  $env:TABLE121_LOCAL_NATIVE = 'true'
  $env:VITE_LOCAL_NATIVE = $env:TABLE121_LOCAL_NATIVE
  if ($SkipWebBuild) { throw '-SkipWebBuild is no longer supported. The APK must include the current web assets.' }
  $env:PATH = "$NodeDirectory;$($priorEnvironment['PATH'])"
  $env:JAVA_HOME = $JavaHome
  $env:ANDROID_HOME = $SdkPath
  $env:ANDROID_SDK_ROOT = $SdkPath
  $env:ANDROID_USER_HOME = Join-Path $cacheRoot 'android'
  $env:GRADLE_USER_HOME = Join-Path $cacheRoot 'gradle'
  New-Item -ItemType Directory -Force -Path $cacheRoot,$artifactRoot,$env:ANDROID_USER_HOME,$env:GRADLE_USER_HOME | Out-Null

  Invoke-Checked $nodeExe @($typescriptCli, '--noEmit')
  Invoke-Checked $nodeExe @($viteCli, 'build')
  if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'dist/index.html'))) {
    throw 'dist/index.html is missing. Build the web application before packaging.'
  }
  if (-not (Test-Path -LiteralPath $androidRoot)) {
    Invoke-Checked $nodeExe @($capacitorCli, 'add', 'android')
  }
  $localProperties = Join-Path $androidRoot 'local.properties'
  [IO.File]::WriteAllText($localProperties, "sdk.dir=$($SdkPath.Replace('\','/'))`n", [Text.UTF8Encoding]::new($false))
  Invoke-Checked $nodeExe @($capacitorCli, 'sync', 'android')

  $signingDirectory = Join-Path $cacheRoot 'signing'
  $debugKeystore = Join-Path $signingDirectory 'table121-debug.keystore'
  New-Item -ItemType Directory -Force -Path $signingDirectory | Out-Null
  if (-not (Test-Path -LiteralPath $debugKeystore)) {
    Invoke-Checked $keytoolExe @('-genkeypair','-keystore',$debugKeystore,'-storepass','android','-keypass','android','-alias','androiddebugkey','-dname','CN=Android Debug,O=Android,C=US','-keyalg','RSA','-keysize','2048','-validity','10000')
  }

  Push-Location $androidRoot
  try {
    $gradleArguments = @('--no-daemon','--console=plain','assembleDebug')
    if ($UseWindowsTrustStore) {
      $gradleArguments += @('-Djavax.net.ssl.trustStoreType=Windows-ROOT','-Djavax.net.ssl.trustStore=NONE')
    }
    Invoke-Checked (Join-Path $androidRoot 'gradlew.bat') $gradleArguments
  } finally {
    Pop-Location
  }

  $sourceApk = Join-Path $androidRoot 'app/build/outputs/apk/debug/app-debug.apk'
  $artifactName = 'Table121-debug.apk'
  $destinationApk = Join-Path $artifactRoot $artifactName
  $buildInfo = Get-Content -LiteralPath (Join-Path $androidRoot 'app/build/outputs/apk/debug/output-metadata.json') -Raw | ConvertFrom-Json
  $staged = Join-Path $artifactRoot ('.pending-' + [guid]::NewGuid().ToString('N') + '.apk')
  $suffixes = @('', '.sha256', '.json')
  try {
    [IO.File]::Copy($sourceApk, $staged)
    Invoke-Checked (Join-Path $SdkPath 'build-tools/36.0.0/apksigner.bat') @('verify','--verbose',$staged)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $apk = [IO.Compression.ZipFile]::OpenRead($staged)
    try {
      $reader = [IO.StreamReader]::new($apk.GetEntry('assets/capacitor.config.json').Open())
      try { $packagedConfig = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
      if (-not $apk.GetEntry('assets/public/index.html') -or $packagedConfig.appId -ne 'com.table121.cribbage' -or
          $packagedConfig.server.url -or $packagedConfig.plugins.Table121Local.enabled -ne $true) {
        throw 'The APK must contain the bundled clubhouse and the private Wi-Fi connection.'
      }
    } finally { $apk.Dispose() }
    $hash = (Get-FileHash -LiteralPath $staged -Algorithm SHA256).Hash.ToLowerInvariant()
    $manifest = [ordered]@{
      version = $buildInfo.elements[0].versionName
      versionCode = $buildInfo.elements[0].versionCode
      bytes = (Get-Item -LiteralPath $staged).Length
      sha256 = $hash
      builtAt = (Get-Item -LiteralPath $sourceApk).LastWriteTimeUtc.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'")
      localServerUrl = $(if ($packagedConfig.plugins.Table121Local.defaultOrigin) { $packagedConfig.plugins.Table121Local.defaultOrigin })
      localRuntime = 'bundled'
    }
    $utf8 = [Text.UTF8Encoding]::new($false)
    [IO.File]::WriteAllText("$staged.sha256", "$hash  $artifactName`n", $utf8)
    [IO.File]::WriteAllText("$staged.json", ($manifest | ConvertTo-Json), $utf8)
    # Replace complete files on the same volume. The manifest is published last.
    foreach ($suffix in $suffixes) {
      $target = "$destinationApk$suffix"
      Publish-StagedFile "$staged$suffix" $target
    }
  } finally {
    foreach ($suffix in $suffixes) { [IO.File]::Delete("$staged$suffix") }
  }
  Write-Output "APK: $destinationApk"
  Write-Output "SHA-256: $hash"
} finally {
  Pop-Location
  foreach ($name in $priorEnvironment.Keys) {
    [Environment]::SetEnvironmentVariable($name, $priorEnvironment[$name], 'Process')
  }
}
