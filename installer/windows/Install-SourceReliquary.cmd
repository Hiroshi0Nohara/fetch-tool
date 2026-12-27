@echo off
rem ---------------------------------------------------------------------------
rem  One-click entry point for Source Reliquary on current Windows 11 (26H2).
rem  Double-click this file. It runs install.ps1 in a visible console, bypassing
rem  the default execution policy for this one process only (no machine-wide
rem  policy change, no admin prompt).
rem
rem  Arguments are forwarded, e.g.:
rem      Install-SourceReliquary.cmd -DryRun
rem      Install-SourceReliquary.cmd -Scope extended
rem      Install-SourceReliquary.cmd -Uninstall
rem ---------------------------------------------------------------------------
setlocal
title Source Reliquary installer
set "SCRIPT=%~dp0install.ps1"
if not exist "%SCRIPT%" (
  echo install.ps1 was not found next to this file.
  echo Keep both files in the same folder and run this again.
  pause
  exit /b 1
)
where powershell >nul 2>nul
if errorlevel 1 (
  echo Windows PowerShell was not found. On Windows 11 it is always present;
  echo if it has been removed, install PowerShell 7 and run install.ps1 directly.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
set "CODE=%ERRORLEVEL%"
echo.
if not "%CODE%"=="0" (
  echo The installer stopped with code %CODE%. The log path is printed above.
) else (
  echo Finished.
)
echo Press any key to close this window.
pause >nul
exit /b %CODE%
