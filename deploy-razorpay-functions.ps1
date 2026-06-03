$ErrorActionPreference = 'Stop'

$projectRef = 'ltkzbnbflwqjjxmeugiv'
$envFile = Join-Path $PSScriptRoot 'supabase\functions\.env.local'

if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
    throw 'npx is required but was not found on this machine.'
}

if (-not (Test-Path $envFile)) {
    throw "Missing local env file: $envFile"
}

if (-not $env:SUPABASE_ACCESS_TOKEN) {
    throw 'Set SUPABASE_ACCESS_TOKEN in this terminal before running this script.'
}

$envValues = @{}

Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith('#')) {
        return
    }

    $parts = $line.Split('=', 2)
    if ($parts.Count -eq 2) {
        $envValues[$parts[0].Trim()] = $parts[1].Trim()
    }
}

$keyId = $envValues['RAZORPAY_KEY_ID']
$keySecret = $envValues['RAZORPAY_KEY_SECRET']

if (-not $keyId -or -not $keySecret) {
    throw 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing from supabase/functions/.env.local'
}

Write-Host 'Setting Razorpay secrets in Supabase...'
npx supabase secrets set --project-ref $projectRef RAZORPAY_KEY_ID=$keyId RAZORPAY_KEY_SECRET=$keySecret

Write-Host 'Deploying razorpay-create-order...'
npx supabase functions deploy razorpay-create-order --project-ref $projectRef --no-verify-jwt

Write-Host 'Deploying razorpay-verify-payment...'
npx supabase functions deploy razorpay-verify-payment --project-ref $projectRef --no-verify-jwt

Write-Host 'Deploying razorpay-sync-order...'
npx supabase functions deploy razorpay-sync-order --project-ref $projectRef --no-verify-jwt

Write-Host 'Razorpay Edge Functions deployed successfully.'
