param([Parameter(Mandatory=$true)][string]$Coordinator,[string]$Profile='warmlink',[ValidateSet('on','off')][string]$Traffic,[ValidateSet('on','off')][string]$TextAlerts)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$env:AWS_REGION='ap-south-1'
$env:AWS_PROFILE=$Profile
$env:AWS_PAGER=''
$aws="$PWD/.local/awscli/Amazon/AWSCLIV2/aws.exe"
if (!(Test-Path $aws)) { $aws='aws.exe' }
function Invoke-WarmLinkAws {
    $result = & $aws @args
    if ($LASTEXITCODE -ne 0) { throw 'AWS command failed. Check your sign-in, account permissions and stack events.' }
    return $result
}
$plan=Invoke-WarmLinkAws freetier get-account-plan-state --region us-east-1 --output json | ConvertFrom-Json
if ($plan.accountPlanType -ne 'FREE' -or $plan.accountPlanStatus -ne 'ACTIVE') { throw 'An active Free account plan was not confirmed. No deployment started.' }
npm.cmd run build
if($LASTEXITCODE){throw 'Client build failed'}
node infra/package.mjs
if($LASTEXITCODE){throw 'Packaging failed'}
$stack='warmlink-winter'
$parameters=@("InitialCoordinator=$Coordinator")
if ($Traffic) { $parameters+="Traffic=$Traffic" }
if ($TextAlerts) { $parameters+="TextAlerts=$TextAlerts" }
Invoke-WarmLinkAws cloudformation deploy --template-file infra/site.yml --stack-name $stack --parameter-overrides @parameters --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset
Invoke-WarmLinkAws lambda update-function-code --function-name "$stack-site" --zip-file fileb://.local/function.zip --query LastUpdateStatus --output text
Invoke-WarmLinkAws lambda wait function-updated-v2 --function-name "$stack-site"
$url=Invoke-WarmLinkAws cloudformation describe-stacks --stack-name $stack --query "Stacks[0].Outputs[?OutputKey=='Address'].OutputValue | [0]" --output text
$homepage=Invoke-WebRequest -UseBasicParsing $url
if ($homepage.Content -notmatch 'WarmLink') {throw 'Homepage did not pass verification.'}
Write-Output "Team URL  $url"
Write-Output "Judges URL  ${url}demo"
