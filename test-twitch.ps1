# PowerShell script to help test Twitch integration
# Run this script to check your setup

Write-Host "🎮 Critter Rush - Twitch Integration Test" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Check if .env exists
if (Test-Path ".env") {
    Write-Host "✅ .env file found" -ForegroundColor Green
} else {
    Write-Host "❌ .env file not found! Create one from .env.example" -ForegroundColor Red
    exit 1
}

# Check if server is running
Write-Host "Checking if server is running on port 3000..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:3000/health" -TimeoutSec 2 -ErrorAction Stop
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ Server is running" -ForegroundColor Green
    }
} catch {
    Write-Host "❌ Server is not running! Start it with: npm start" -ForegroundColor Red
    exit 1
}

# Check WebSocket connection
Write-Host "Checking WebSocket connection..." -ForegroundColor Yellow
try {
    $wsResponse = Invoke-WebRequest -Uri "http://localhost:3000/stats" -TimeoutSec 2 -ErrorAction Stop
    if ($wsResponse.StatusCode -eq 200) {
        $stats = $wsResponse.Content | ConvertFrom-Json
        Write-Host "✅ WebSocket server ready (Connected clients: $($stats.connectedClients))" -ForegroundColor Green
    }
} catch {
    Write-Host "⚠️  Could not check WebSocket stats" -ForegroundColor Yellow
}

# Test Twitch API endpoint
Write-Host ""
Write-Host "Testing Twitch API integration..." -ForegroundColor Yellow
$testUsername = Read-Host "Enter a Twitch username to test (or press Enter to skip)"
if ($testUsername) {
    try {
        $userResponse = Invoke-WebRequest -Uri "http://localhost:3000/api/user/$testUsername" -TimeoutSec 5 -ErrorAction Stop
        if ($userResponse.StatusCode -eq 200) {
            $userInfo = $userResponse.Content | ConvertFrom-Json
            Write-Host "✅ Twitch API working!" -ForegroundColor Green
            Write-Host "   Username: $($userInfo.username)" -ForegroundColor White
            Write-Host "   Display Name: $($userInfo.displayName)" -ForegroundColor White
            Write-Host "   Profile Picture: $($userInfo.profilePictureUrl)" -ForegroundColor White
        }
    } catch {
        if ($_.Exception.Response.StatusCode -eq 404) {
            Write-Host "⚠️  User '$testUsername' not found (check if username is correct)" -ForegroundColor Yellow
        } else {
            Write-Host "❌ Twitch API error - check your TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET" -ForegroundColor Red
        }
    }
}

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "1. Make sure ngrok is running: ngrok http 3000" -ForegroundColor White
Write-Host "2. Update WEBHOOK_URL in .env with your ngrok URL" -ForegroundColor White
Write-Host "3. Create 'Join Race' channel point reward on Twitch" -ForegroundColor White
Write-Host "4. Redeem the reward and watch the overlay!" -ForegroundColor White
Write-Host ""

