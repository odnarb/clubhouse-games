[CmdletBinding()]
param([Parameter(Mandatory)][string]$ProjectId, [string]$Region='us-central1', [string]$Repository='table121', [string]$ImpersonateServiceAccount)
. (Join-Path $PSScriptRoot 'common.ps1')
Set-GcpContext $ProjectId $Region $ImpersonateServiceAccount $true
foreach ($tool in 'node','npm','docker','gcloud') { $command = Get-Command $tool -ErrorAction Stop; Write-Host "$tool found: $($command.Source)" }
$nodeVersion = & node --version
if ([version](& node -p 'process.versions.node') -lt [version]'22.12.0') { throw 'Node 22.12 or newer is required.' }
Write-Host "Node: $nodeVersion"
Invoke-LocalCommand 'docker' @('info','--format','{{.ServerVersion}}') -Execute
$project = Read-GcpValue @('projects','describe',$ProjectId,'--format=value(projectId)')
Write-Host "GCP project access confirmed: $project"
Invoke-GcpStep @('auth','list','--filter=status:ACTIVE','--format=table(account,status)')
Invoke-GcpStep @('firestore','databases','describe','--database=(default)','--format=table(name,locationId,type)')
Invoke-GcpStep @('artifacts','repositories','describe',$Repository,'--location',$Region,'--format=table(name,format)')
Write-Host 'Read-only preflight passed. No services, IAM bindings, databases or deployments were changed.'
