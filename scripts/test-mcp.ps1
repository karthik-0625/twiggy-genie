
$ErrorActionPreference = "Stop"

$McpUrl = "http://localhost:4000/mcp"

Write-Host "`n=== TWIGGY GENIE MCP TEST ===" -ForegroundColor Cyan

$Token = Read-Host "Paste your Neon access token"

if ([string]::IsNullOrWhiteSpace($Token)) {
    throw "Authentication token is required."
}

$Headers = @{
    Authorization = "Bearer $Token"
    Accept = "application/json, text/event-stream"
}

$Body = @{
    jsonrpc = "2.0"
    id = 1
    method = "initialize"
    params = @{
        protocolVersion = "2025-03-26"
        capabilities = @{}
        clientInfo = @{
            name = "twiggy-powershell-test"
            version = "1.0.0"
        }
    }
} | ConvertTo-Json -Depth 10

Write-Host "`nInitializing MCP..."

$Init = Invoke-WebRequest `
    -Uri $McpUrl `
    -Method Post `
    -Headers $Headers `
    -ContentType "application/json" `
    -Body $Body

Write-Host "`nINITIALIZATION RESPONSE:"
$Init.Content

Write-Host "`nMCP test initialization completed."
