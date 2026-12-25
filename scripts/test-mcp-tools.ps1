
$ErrorActionPreference = "Stop"

$Token = Read-Host "Paste your fresh Neon access token"
$ItemId = Read-Host "Enter the exact cart item ID"

if ([string]::IsNullOrWhiteSpace($Token)) {
    throw "Authentication token is required."
}

if ([string]::IsNullOrWhiteSpace($ItemId)) {
    throw "Cart item ID is required."
}

$Confirmation = Read-Host "Are you sure you want to REMOVE this cart item? (YES/NO)"

if ($Confirmation -cne "YES") {
    Write-Host "Cancelled. Cart was not modified." -ForegroundColor Yellow
    exit
}

$Headers = @{
    Authorization = "Bearer $Token"
    Accept = "application/json, text/event-stream"
}

$Body = @{
    jsonrpc = "2.0"
    id = 8
    method = "tools/call"
    params = @{
        name = "remove_cart_item"
        arguments = @{
            itemId = $ItemId
            userConfirmed = $true
        }
    }
} | ConvertTo-Json -Depth 10

Write-Host "`nRemoving cart item..." -ForegroundColor Cyan

$Response = Invoke-WebRequest `
    -Uri "http://localhost:4000/mcp" `
    -Method Post `
    -Headers $Headers `
    -ContentType "application/json" `
    -Body $Body

Write-Host "`n=== REMOVE CART RESPONSE ===" -ForegroundColor Green
$Response.Content
