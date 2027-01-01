@echo off
setlocal
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm are required. Install the current Node.js LTS release, then run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing PromptCheck dependencies...
  call npm install
  if errorlevel 1 (
    echo Dependency installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo Starting PromptCheck. Keep this window open while using the app.
call npm run dev -- --open
endlocal
