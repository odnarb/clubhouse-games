function Get-Table121BuildNode([string]$NodeDirectory) {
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
  foreach ($candidate in $nodeCandidates) {
    if (Test-Path -LiteralPath $candidate) {
      $version = & $candidate -p 'process.versions.node' 2>$null
      if ($LASTEXITCODE -eq 0 -and [version]$version -ge [version]'22.12.0') { return $candidate }
    }
  }
  throw 'The web build needs Node 22.12 or newer. Pass -NodeDirectory to select an installed runtime.'
}
