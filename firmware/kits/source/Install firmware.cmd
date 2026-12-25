@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "PY=%LOCALAPPDATA%\Chumbii\tools-4.8.1\Scripts\python.exe"
if exist "%PY%" (
  "%PY%" -c "import esptool, serial; assert esptool.__version__=='4.8.1'" 2>nul
  if not errorlevel 1 goto ready
)
py -3 -c "import sys; assert sys.version_info >= (3,9)" >nul 2>&1
if errorlevel 1 goto fallback
py -3 -m venv "%LOCALAPPDATA%\Chumbii\tools-4.8.1" || goto failed
goto setup
:fallback
python -c "import sys; assert sys.version_info >= (3,9)" >nul 2>&1
if errorlevel 1 goto missing
python -m venv "%LOCALAPPDATA%\Chumbii\tools-4.8.1" || goto failed
:setup
"%PY%" -m pip install --disable-pip-version-check esptool==4.8.1 || goto failed
:ready
"%PY%" installer.py %1
set "result=%errorlevel%"
goto done
:missing
echo Install Python 3.12 from python.org with the Python launcher, then try again.
goto failed
:failed
echo Setup stopped. Check Python and your internet connection.
set "result=1"
:done
popd
pause
exit /b %result%
