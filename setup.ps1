$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Test-Path '.local/db/DynamoDBLocal.jar')) {
    New-Item -ItemType Directory -Force .local | Out-Null
    $url='https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.zip'
    curl.exe -fsSL $url -o .local/db.zip
    if ($LASTEXITCODE) {throw 'Download failed'}
    $expected = curl.exe -fsSL "$url.sha256"
    if (-not ($expected -match (Get-FileHash .local/db.zip -Algorithm SHA256).Hash)) {throw 'DynamoDB Local checksum failed'}
    Expand-Archive -LiteralPath .local/db.zip -DestinationPath .local/db
}
npm.cmd ci --no-audit --no-fund
if ($LASTEXITCODE) {throw 'npm ci failed'}
npm.cmd run build
if ($LASTEXITCODE) {throw 'Vite build failed'}
npm.cmd start
