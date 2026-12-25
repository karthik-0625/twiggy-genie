
$ErrorActionPreference = "Stop"

$SecureToken = Read-Host "Enter your Neon access token" -AsSecureString
$BSTR = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureToken)

try {
    $Token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($BSTR)

    $Headers = @{
        Authorization = "Bearer $Token"
        Accept = "application/json, text/event-stream"
    }

    function Send-McpRequest($Body) {
        $Response = Invoke-WebRequest `
            -UseBasicParsing `
            -Uri "http://localhost:4000/mcp" `
            -Method Post `
            -Headers $Headers `
            -ContentType "application/json" `
            -Body ($Body | ConvertTo-Json -Depth 15)

        $Content = $Response.Content

        if ($Content -match '(?m)^data:\s*(\{.*\})\s*$') {
            return ($Matches[1] | ConvertFrom-Json)
        }

        return ($Content | ConvertFrom-Json)
    }

    Write-Host "`nInitializing MCP connection..." -ForegroundColor Cyan

    $InitBody = @{
        jsonrpc = "2.0"
        id = 1
        method = "initialize"
        params = @{
            protocolVersion = "2025-03-26"
            capabilities = @{}
            clientInfo = @{
                name = "Twiggy Genie MCP Verification"
                version = "1.0.0"
            }
        }
    }

    $Init = Send-McpRequest $InitBody

    if ($Init.error) {
        throw "MCP initialization failed: $($Init.error.message)"
    }

    $Notification = @{
        jsonrpc = "2.0"
        method = "notifications/initialized"
    }

    $null = Invoke-WebRequest `
        -UseBasicParsing `
        -Uri "http://localhost:4000/mcp" `
        -Method Post `
        -Headers $Headers `
        -ContentType "application/json" `
        -Body ($Notification | ConvertTo-Json -Depth 10)

    Write-Host "MCP initialization successful." -ForegroundColor Green

    Write-Host "`nDiscovering MCP tools..." -ForegroundColor Cyan

    $ListBody = @{
        jsonrpc = "2.0"
        id = 2
        method = "tools/list"
        params = @{}
    }

    $Result = Send-McpRequest $ListBody

    if ($Result.error) {
        throw "Tool discovery failed: $($Result.error.message)"
    }

    $Tools = $Result.result.tools

    Write-Host "`n=== AVAILABLE MCP TOOLS ===" -ForegroundColor Green

    foreach ($Tool in $Tools) {
        Write-Host "[FOUND] $($Tool.name)" -ForegroundColor Green
    }

    Write-Host "`nTotal tools discovered: $($Tools.Count)"

    if ($Tools.Count -eq 7) {
        Write-Host "All seven MCP tools discovered successfully!" -ForegroundColor Green
    } else {
        Write-Host "Expected 7 tools; discovered $($Tools.Count)." -ForegroundColor Yellow
    }
}
finally {
    $Token = $null
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($BSTR)
}
