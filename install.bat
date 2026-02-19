@echo off
REM ============================================================
REM llm-browser-skill — install.bat
REM Installs the /browse Claude Code skill on Windows (CMD)
REM ============================================================

setlocal EnableDelayedExpansion

set "SKILL_DIR=%USERPROFILE%\.claude\skills\llm-browser"
set "COMMANDS_DIR=%USERPROFILE%\.claude\commands"
set "SCRIPT_DIR=%~dp0"

echo.
echo  llm-browser-skill installer (Windows)
echo  =====================================================

REM ── Check Node.js ─────────────────────────────────────────
echo [info]  Checking Node.js...
where node >nul 2>&1
if errorlevel 1 (
    echo [error] Node.js not found. Install from https://nodejs.org ^(v18+^)
    exit /b 1
)
for /f "tokens=*" %%v in ('node -e "process.stdout.write(process.versions.node)"') do set NODE_VER=%%v
echo [ok]    Node.js %NODE_VER% found.

REM ── Create skill directory ────────────────────────────────
echo [info]  Creating skill directory at %SKILL_DIR%...
if not exist "%SKILL_DIR%\src" mkdir "%SKILL_DIR%\src"
if not exist "%COMMANDS_DIR%"  mkdir "%COMMANDS_DIR%"

REM ── Copy files ────────────────────────────────────────────
echo [info]  Copying skill files...
xcopy /E /I /Y "%SCRIPT_DIR%src" "%SKILL_DIR%\src\" >nul
copy /Y "%SCRIPT_DIR%package.json" "%SKILL_DIR%\package.json" >nul
if exist "%SCRIPT_DIR%package-lock.json" (
    copy /Y "%SCRIPT_DIR%package-lock.json" "%SKILL_DIR%\package-lock.json" >nul
)
echo [ok]    Skill files copied.

REM ── Install npm dependencies ──────────────────────────────
echo [info]  Installing npm dependencies...
pushd "%SKILL_DIR%"
call npm install --silent
if errorlevel 1 (
    echo [error] npm install failed.
    popd
    exit /b 1
)
echo [ok]    npm dependencies installed.

REM ── Install Playwright Chromium ───────────────────────────
echo [info]  Installing Playwright Chromium ^(may take a minute^)...
call npx playwright install chromium
if errorlevel 1 (
    echo [warn]  Playwright install may have had issues. Check above output.
) else (
    echo [ok]    Chromium installed.
)
popd

REM ── Install Claude Code command ───────────────────────────
echo [info]  Installing /browse command...
copy /Y "%SCRIPT_DIR%commands\browse.md" "%COMMANDS_DIR%\browse.md" >nul
echo [ok]    /browse command installed to %COMMANDS_DIR%\browse.md

REM ── Smoke test ────────────────────────────────────────────
echo [info]  Running smoke test...
node "%SKILL_DIR%\src\browser.js" --self-test >nul 2>&1
if errorlevel 1 (
    echo [warn]  Smoke test did not return ok — check Playwright installation.
) else (
    echo [ok]    Smoke test passed.
)

echo.
echo  Installation complete!
echo.
echo    Usage in Claude Code:
echo      /browse https://claude.ai/share/your-link-here
echo.
echo    To uninstall:
echo      rmdir /s /q "%SKILL_DIR%"
echo      del "%COMMANDS_DIR%\browse.md"
echo.

endlocal
