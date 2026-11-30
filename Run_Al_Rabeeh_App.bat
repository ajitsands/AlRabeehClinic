@echo off
:: =========================================================================
::  Al Rabeeh Dental & Orthodontic EMRS (v1.0.0) - Local App Launcher
:: =========================================================================
title Al Rabeeh Dental ^& Orthodontic EMRS v1.0.0 (Local Server - Port 3000)
color 0B
cls

echo =========================================================================
echo   AL RABEEH DENTAL ^& ORTHODONTIC CENTER - EMRS v1.0.0
echo   Local Development ^& Clinical Workstation Launcher
echo =========================================================================
echo.

:: 1. Verify Node.js & npm installation
where node >nul 2>&1
if %errorLevel% neq 0 (
    color 0C
    echo [ERROR] Node.js is not installed or not in your system PATH.
    echo Please install Node.js LTS from https://nodejs.org/ and try again.
    echo.
    pause
    exit /b 1
)

:: 2. Navigate to the React/Vite frontend directory
set "APP_DIR=%~dp0dental-app"
if not exist "%APP_DIR%\package.json" (
    color 0C
    echo [ERROR] Could not find dental-app\package.json at:
    echo "%APP_DIR%"
    echo.
    pause
    exit /b 1
)

cd /d "%APP_DIR%"

:: 3. Auto-install dependencies if node_modules is missing
if not exist "%APP_DIR%\node_modules" (
    echo [1/2] First-time setup: Installing npm packages...
    call npm install
    if %errorLevel% neq 0 (
        color 0C
        echo [ERROR] npm install failed. Please check your internet connection.
        pause
        exit /b 1
    )
    echo.
)

:: 4. Display Quick Credentials & Open Browser Automatically
echo [READY] Launching Al Rabeeh EMRS v1.0.0 on http://localhost:3000 ...
echo.
echo   Quick Demo Login Credentials:
echo   ---------------------------------------------------------------------
echo   - Super Admin (Audit ^& Versions):  superadmin        /  admin123
echo   - Dental / RCT Specialist:         dr_salman         /  doc123
echo   - Orthodontist (Multi-Sitting):    dr_sarah          /  doc123
echo   - Front Desk Receptionist:         reception_manama  /  rec123
echo   - Branch Admin:                    admin_manama      /  admin123
echo   ---------------------------------------------------------------------
echo   (Tip: Run Start_Bahrain_Card_Bridge.bat separately if using USB CPR Reader)
echo.

:: Open browser automatically after 2 seconds
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

:: Start Vite Development Server
call npm run dev

if %errorLevel% neq 0 (
    echo.
    echo [NOTICE] Server stopped with exit code %errorLevel%.
    pause
)
