[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$ProjectId,
  [string]$Region = 'us-central1',
  [string]$FirestoreLocation = '',
  [string]$Repository = 'table121',
  [string]$DeployerMember,
  [string]$ImpersonateServiceAccount,
  [switch]$Apply
)
. (Join-Path $PSScriptRoot 'common.ps1')
Set-GcpContext $ProjectId $Region $ImpersonateServiceAccount ([bool]$Apply)
if (-not $FirestoreLocation) { $FirestoreLocation = $Region }
if ($Repository -notmatch '^[a-z][a-z0-9-]{0,61}[a-z0-9]$') { throw 'Invalid Artifact Registry repository ID.' }
if ($DeployerMember -and $DeployerMember -notmatch '^(user|serviceAccount):[^\s]+@[^\s]+$') { throw 'DeployerMember must be user:email or serviceAccount:email.' }

Write-Host "Bootstrap plan for existing project $ProjectId in $Region. Apply=$Apply. This script does not create a project or attach billing."
Invoke-GcpStep @('services','enable','run.googleapis.com','artifactregistry.googleapis.com','firestore.googleapis.com','firebaserules.googleapis.com','cloudfunctions.googleapis.com','cloudbuild.googleapis.com','eventarc.googleapis.com','cloudscheduler.googleapis.com','iam.googleapis.com')
Ensure-GcpResource @('artifacts','repositories','describe',$Repository,'--location',$Region) @('artifacts','repositories','create',$Repository,'--location',$Region,'--repository-format=docker','--description=Table121 local builds')
Ensure-GcpResource @('firestore','databases','describe','--database=(default)') @('firestore','databases','create','--database=(default)','--location',$FirestoreLocation,'--type=firestore-native','--delete-protection')

foreach ($id in 'table121-api','table121-maintenance','table121-scheduler','table121-build') {
  $email = "$id@$ProjectId.iam.gserviceaccount.com"
  Ensure-GcpResource @('iam','service-accounts','describe',$email) @('iam','service-accounts','create',$id,'--display-name',$id)
  if ($DeployerMember) { Invoke-GcpStep @('iam','service-accounts','add-iam-policy-binding',$email,'--member',$DeployerMember,'--role=roles/iam.serviceAccountUser') }
}
foreach ($id in 'table121-api','table121-maintenance') {
  Invoke-GcpStep @('projects','add-iam-policy-binding',$ProjectId,'--member',"serviceAccount:$id@$ProjectId.iam.gserviceaccount.com",'--role=roles/datastore.user')
}
Invoke-GcpStep @('projects','add-iam-policy-binding',$ProjectId,'--member',"serviceAccount:table121-build@$ProjectId.iam.gserviceaccount.com",'--role=roles/cloudbuild.builds.builder')
Write-Host 'Runtime accounts can use Firestore. The scheduler receives only function-level invoker access during function deployment. No service-account keys are created.'
Write-Host 'Next: deploy Firestore rules/indexes, provision Auth0, then deploy the API and maintenance function.'
