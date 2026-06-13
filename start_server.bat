@echo off
title ShortsForge — API Server
echo.
echo  ======================================
echo   ShortsForge API Server
echo  ======================================
echo.
cd /d "%~dp0"

:: Try to find python / python3
where python >nul 2>&1
if %errorlevel% == 0 (
    set PYTHON=python
) else (
    where python3 >nul 2>&1
    if %errorlevel% == 0 (
        set PYTHON=python3
    ) else (
        echo  [ERROR] Python not found on PATH.
        echo  Please install Python 3.9+ and try again.
        pause
        exit /b 1
    )
)

echo  Starting FastAPI server on http://127.0.0.1:8000 ...
echo  Press Ctrl+C to stop.
echo.
%PYTHON% -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload
pause
