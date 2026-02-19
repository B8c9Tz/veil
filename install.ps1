#Requires -Version 5.1
<#
.SYNOPSIS
    Installs the llm-browser-skill /browse Claude Code command.

.DESCRIPTION
    Sets up the headless Playwright browser skill for Claude Code on Windows.
    Installs to $HOME\.claude\skills\llm-browser and registers the /browse command.

.EXAMPLE
    .\install.ps1

.EXAMPLE
    .\install.ps1 -SkillDir "D:\tools\llm-browser"
#>

[CmdletBinding()]
param(
    [string]$SkillDir     = "$HOME\.claude\skills\llm-browser",
    [string]$CommandsDir  = "$HOME\.claude\commands",
    [switch]$SkipTest
)

$ErrorActionPreference = 'Stop'
$ScriptDir = $PSScriptRoot

# ── Helpers ──────────────────────────────────────────────────
function Write-Step  { param($msg) Write-Host "  [info]  $msg" -ForegroundColor Cyan    }
function Write-Ok    { param($msg) Write-Host "  [ok]    $msg" -ForegroundColor Green   }
function Write-Warn  { param($msg) Write-Host "  [warn]  $msg" -ForegroundColor Yellow  }
function Write-Fail  { param($msg) Write-Host "  [error] $msg" -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "  llm-browser-skill installer (PowerShell)" -ForegroundColor White
Write-Host "  =================================================" -ForegroundColor DarkGray
Write-Host ""

# ── Check Node.js ─────────────────────────────────────────────
Write-Step "Checking Node.js..."
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Fail "Node.js not found. Install from https://nodejs.org (v18+ required)."
}
$nodeVersion = node -e "process.stdout.write(process.versions.node)"
Write-Ok "Node.js $nodeVersion found."

$major = [int]($nodeVersion -split '\.')[0]
if ($major -lt 18) {
    Write-Fail "Node.js v18+ required. You have $nodeVersion."
}

# ── Create directories ────────────────────────────────────────
Write-Step "Creating directories..."
New-Item -ItemType Directory -Force -Path "$SkillDir\src" | Out-Null
New-Item -ItemType Directory -Force -Path $CommandsDir     | Out-Null
Write-Ok "Directories ready."

# ── Copy skill files ──────────────────────────────────────────
Write-Step "Copying skill files to $SkillDir..."
Copy-Item -Recurse -Force "$ScriptDir\src\*"        "$SkillDir\src\"
Copy-Item -Force          "$ScriptDir\package.json" "$SkillDir\package.json"

$lockFile = Join-Path $ScriptDir "package-lock.json"
if (Test-Path $lockFile) {
    Copy-Item -Force $lockFile "$SkillDir\package-lock.json"
}
Write-Ok "Skill files copied."

# ── npm install ───────────────────────────────────────────────
Write-Step "Installing npm dependencies..."
Push-Location $SkillDir
try {
    & npm install --silent
    if ($LASTEXITCODE -ne 0) { Write-Fail "npm install failed." }
    Write-Ok "Dependencies installed."
} finally {
    Pop-Location
}

# ── Playwright Chromium ───────────────────────────────────────
Write-Step "Installing Playwright Chromium (may take a minute)..."
Push-Location $SkillDir
try {
    & npx playwright install chromium
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "Playwright reported a non-zero exit. Browser may still work."
    } else {
        Write-Ok "Chromium installed."
    }
} finally {
    Pop-Location
}

# ── Install Claude Code /browse command ───────────────────────
Write-Step "Installing /browse command..."
Copy-Item -Force "$ScriptDir\commands\browse.md" "$CommandsDir\browse.md"
Write-Ok "/browse command installed to $CommandsDir\browse.md"

# ── Smoke test ────────────────────────────────────────────────
if (-not $SkipTest) {
    Write-Step "Running smoke test..."
    $result = & node "$SkillDir\src\browser.js" --self-test 2>$null
    if ($result -match '"status":\s*"ok"') {
        Write-Ok "Smoke test passed."
    } else {
        Write-Warn "Smoke test inconclusive. Playwright may still be functional."
    }
}

# ── Done ─────────────────────────────────────────────────────
Write-Host ""
Write-Host "  Installation complete!" -ForegroundColor Green
Write-Host ""
Write-Host "  Usage in Claude Code:" -ForegroundColor White
Write-Host "    /browse https://claude.ai/share/your-link-here" -ForegroundColor Cyan
Write-Host ""
Write-Host "  To uninstall:" -ForegroundColor White
Write-Host "    Remove-Item -Recurse -Force '$SkillDir'" -ForegroundColor DarkGray
Write-Host "    Remove-Item '$CommandsDir\browse.md'" -ForegroundColor DarkGray
Write-Host ""
