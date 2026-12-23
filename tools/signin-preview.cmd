@echo off
rem THE SIGN-IN PREVIEW IN ONE DOUBLE-CLICK: starts this tree's own Electron with ETIUDA_SIGNIN_PREVIEW=1 set for that one start
rem (shell/main.js signinPreviewing), with a profile of its own under %LOCALAPPDATA%\Etiuda-signin-preview, so the desk in daily
rem use is untouched. An installed Etiuda takes no such variable. Never packaged: the files list in electron-builder.js holds no
rem tools/ (tests/desk-signin.mjs ds12e). With --where it prints what it would start, and starts nothing.
setlocal
set "ROOT=%~dp0.."
set "EXE=%ROOT%\node_modules\electron\dist\electron.exe"
set "PROFILE=%LOCALAPPDATA%\Etiuda-signin-preview"
if /i "%~1"=="--where" echo %EXE% %ROOT% --user-data-dir=%PROFILE%
if /i "%~1"=="--where" exit /b 0
if not exist "%EXE%" echo This tree's Electron was not found at %EXE%. Run npm install in the tree first.
if not exist "%EXE%" pause
if not exist "%EXE%" exit /b 1
set "ETIUDA_SIGNIN_PREVIEW=1"
start "" "%EXE%" "%ROOT%" "--user-data-dir=%PROFILE%"
endlocal
