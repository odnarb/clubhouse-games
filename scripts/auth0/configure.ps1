[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Domain,
  [Parameter(Mandatory)][string]$Audience,
  [string[]]$WebOrigins=@('http://localhost:5173','http://127.0.0.1:5173'),
  [string]$NamePrefix='Table121',
  [string]$DatabaseConnection='Table121-Username-Password',
  [string]$OutputPath='',
  [Security.SecureString]$ManagementToken,
  [switch]$Apply
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if ($Domain -notmatch '^[a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$') { throw 'Domain must be the Auth0 tenant hostname without a protocol or path.' }
if (([Uri]$Audience).Scheme -ne 'https') { throw 'Audience must be an HTTPS API identifier.' }
if ([string]::IsNullOrWhiteSpace($NamePrefix) -or $NamePrefix.Length -gt 80 -or $DatabaseConnection.Length -gt 128 -or $DatabaseConnection -notmatch '^[A-Za-z0-9](?:-?[A-Za-z0-9])*$') { throw 'Invalid Auth0 resource name.' }
$origins = @($WebOrigins | ForEach-Object {
  $uri = [Uri]$_
  $isLocal = $uri.Host -in @('localhost','127.0.0.1')
  if (($uri.Scheme -ne 'https' -and -not ($isLocal -and $uri.Scheme -eq 'http')) -or $uri.AbsolutePath -ne '/' -or $uri.Query -or $uri.Fragment) { throw "Invalid web origin: $_" }
  $_.TrimEnd('/')
} | Select-Object -Unique)
$nativeCallback = "com.table121.cribbage://$Domain/capacitor/com.table121.cribbage/callback"
Write-Host "Auth0 plan: API $Audience, $NamePrefix Web (SPA), $NamePrefix Android (Native), database $DatabaseConnection. Apply=$Apply"
Write-Host ('SPA origins: ' + ($origins -join ', ') + '; callback/logout paths use the trailing /.')
Write-Host "Native callback/logout: $nativeCallback"
Write-Host 'Email/password signup and reset are hosted by Auth0 Universal Login. Clients use authorization-code PKCE, never embedded client secrets.'
if (-not $Apply) { return }

$token = $env:AUTH0_MANAGEMENT_TOKEN
$secretPointer = [IntPtr]::Zero
if ($ManagementToken) {
  $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($ManagementToken)
  $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
}
if (-not $token) {
  if ($secretPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer) }
  throw 'Provide -ManagementToken from Read-Host -AsSecureString or set AUTH0_MANAGEMENT_TOKEN locally. Do not put a token in the command line or repository.'
}
$script:authHeaders = @{ Authorization="Bearer $token" }
$script:authBase = "https://$Domain/api/v2"

function Invoke-Auth0 {
  param([string]$Method, [string]$Path, $Body)
  $request = @{ Method=$Method; Uri=($script:authBase + '/' + $Path); Headers=$script:authHeaders; ContentType='application/json' }
  if ($null -ne $Body) { $request.Body = ConvertTo-Json -InputObject $Body -Depth 20 -Compress }
  try { return Invoke-RestMethod @request } catch {
    # Never serialize a client response or request headers: responses can contain secrets.
    $hasResponse = $_.Exception.PSObject.Properties.Name -contains 'Response'
    $status = if ($hasResponse -and $_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 'network' }
    throw "Auth0 $Method $Path failed ($status). Check tenant access, Management API scopes and request settings. No credentials were printed."
  }
}
function Get-Auth0List {
  param([string]$Path, [string]$Query='')
  $all=@()
  for ($page=0; $page -lt 100; $page++) {
    $suffix = if ($Query) { "&$Query" } else { '' }
    $batch=@(Invoke-Auth0 'GET' ("${Path}?per_page=100&page=$page&include_totals=false$suffix") $null)
    $all += $batch
    if ($batch.Count -lt 100) { return $all }
  }
  throw "Auth0 list $Path exceeded 10,000 records; use explicit resource IDs instead of this setup script."
}
function Merge-Values {
  param($Existing, [string[]]$NewValues)
  return @(@($Existing) + @($NewValues) | Where-Object { $_ } | Select-Object -Unique)
}
function Ensure-Client {
  param([string]$Name, [string]$Type, [string[]]$Callbacks, [string[]]$BrowserOrigins)
  $matches=@($script:clients | Where-Object { $_.name -eq $Name })
  if ($matches.Count -gt 1) { throw "More than one Auth0 client is named $Name; resolve the duplicate before applying." }
  $client = if ($matches.Count) { $matches[0] } else { $null }
  if ($client -and $client.app_type -ne $Type) { throw "Existing $Name has a different app type; refusing to convert it." }
  $payload = @{
    name=$Name; app_type=$Type; token_endpoint_auth_method='none'; grant_types=@('authorization_code','refresh_token');
    callbacks=$Callbacks; allowed_logout_urls=$Callbacks; web_origins=$BrowserOrigins; allowed_origins=$BrowserOrigins;
    oidc_conformant=$true; jwt_configuration=@{alg='RS256'};
    refresh_token=@{rotation_type='rotating';expiration_type='expiring';token_lifetime=2592000;idle_token_lifetime=604800;infinite_token_lifetime=$false;infinite_idle_token_lifetime=$false;leeway=10}
  }
  if ($client) {
    foreach ($field in 'callbacks','allowed_logout_urls','web_origins','allowed_origins') {
      $existing = if ($client.PSObject.Properties.Name -contains $field) { $client.$field } else { @() }
      $payload[$field] = Merge-Values $existing $payload[$field]
    }
    $null = Invoke-Auth0 'PATCH' ("clients/" + [Uri]::EscapeDataString($client.client_id)) $payload
    return [string]$client.client_id
  }
  $created = Invoke-Auth0 'POST' 'clients' $payload
  return [string]$created.client_id
}
try {
  $apis = @(Get-Auth0List 'resource-servers')
  $api = @($apis | Where-Object { $_.identifier -eq $Audience })
  if ($api.Count -gt 1) { throw 'Duplicate API identifiers returned by Auth0.' }
  if (-not $api.Count) {
    $null = Invoke-Auth0 'POST' 'resource-servers' @{name="$NamePrefix API";identifier=$Audience;signing_alg='RS256';allow_offline_access=$true;token_lifetime=3600;token_lifetime_for_web=3600}
  } else {
    if ($api[0].signing_alg -ne 'RS256') { throw 'The existing API must use RS256. Refusing to silently change its signing algorithm.' }
    $null = Invoke-Auth0 'PATCH' ("resource-servers/" + $api[0].id) @{allow_offline_access=$true}
  }
  $script:clients = @(Get-Auth0List 'clients' 'fields=client_id,name,app_type,callbacks,allowed_logout_urls,web_origins,allowed_origins&include_fields=true')
  $webCallbacks = @($origins | ForEach-Object { $_ + '/' })
  $webId = Ensure-Client "$NamePrefix Web" 'spa' $webCallbacks $origins
  $nativeId = Ensure-Client "$NamePrefix Android" 'native' @($nativeCallback) @('https://localhost','capacitor://localhost')
  $connections = @(Get-Auth0List 'connections' 'strategy=auth0&fields=id,name,strategy&include_fields=true')
  $matching = @($connections | Where-Object { $_.name -eq $DatabaseConnection })
  if ($matching.Count -gt 1) { throw 'Duplicate database connection names returned by Auth0.' }
  if ($matching.Count) { $connectionId = $matching[0].id } else {
    $connection = Invoke-Auth0 'POST' 'connections' @{name=$DatabaseConnection;strategy='auth0';options=@{passwordPolicy='good';requires_username=$false;disable_signup=$false}}
    $connectionId = $connection.id
  }
  # Dedicated endpoint preserves all other assignments; do not use deprecated enabled_clients PATCH fields.
  $null = Invoke-Auth0 'PATCH' ("connections/$connectionId/clients") @(@{client_id=$webId;status=$true},@{client_id=$nativeId;status=$true})
  $result = @{domain=$Domain;audience=$Audience;webClientId=$webId;nativeClientId=$nativeId;databaseConnection=$DatabaseConnection;nativeCallback=$nativeCallback;webOrigins=$origins}
  $root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
  if (-not $OutputPath) { $OutputPath = Join-Path $root 'artifacts/auth0/public-config.json' }
  $OutputPath = [IO.Path]::GetFullPath($OutputPath)
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $OutputPath) | Out-Null
  $result | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $OutputPath -Encoding UTF8
  Write-Host "Auth0 configured. SPA client ID: $webId; Native client ID: $nativeId. Public configuration saved to $OutputPath."
  Write-Host 'Configure your Auth0 email provider and test signup, verification email, password reset, login and logout before opening registration to users.'
} finally {
  $script:authHeaders.Clear(); $token=$null
  if ($secretPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer) }
}
