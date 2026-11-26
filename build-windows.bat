@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul

cd /d "%~dp0"

echo ============================================================
echo   NovelForge - Gerador de Executavel Windows (.exe)
echo ============================================================
echo.

if not exist "package.json" (
  echo [ERRO] Execute este script na pasta raiz do projeto NovelForge.
  pause
  exit /b 1
)

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERRO] Node.js nao encontrado. Instale o Node.js LTS 20+ em https://nodejs.org/
  pause
  exit /b 1
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERRO] npm nao encontrado no PATH. Reinstale o Node.js LTS.
  pause
  exit /b 1
)

echo [1/4] Instalando dependencias limpas do projeto...
call npm install --no-audit --no-fund
if %errorlevel% neq 0 (
  if exist "package-lock.json" (
    echo [AVISO] package-lock.json incompativel com este ambiente Windows. Regenerando lockfile...
    del /f /q "package-lock.json" >nul 2>nul
    call npm install --no-audit --no-fund
  )
)
if %errorlevel% neq 0 (
  echo [AVISO] Tentando resolver dependencias com --legacy-peer-deps...
  call npm install --no-audit --no-fund --legacy-peer-deps
)
if %errorlevel% neq 0 (
  echo [ERRO] Falha ao instalar dependencias do projeto.
  pause
  exit /b 1
)

echo.
echo [2/4] Verificando Electron e Electron Builder instalados...
if not exist "node_modules\electron\package.json" (
  echo [INFO] Instalando dependencias de desenvolvimento ^(electron / electron-builder^)...
  call npm install --no-audit --no-fund --include=dev
) else if not exist "node_modules\electron-builder\package.json" (
  echo [INFO] Instalando dependencias de desenvolvimento ^(electron / electron-builder^)...
  call npm install --no-audit --no-fund --include=dev
)
if not exist "node_modules\electron\package.json" (
  echo [ERRO] Pacote "electron" nao encontrado em node_modules.
  pause
  exit /b 1
)
if not exist "node_modules\electron-builder\package.json" (
  echo [ERRO] Pacote "electron-builder" nao encontrado em node_modules.
  pause
  exit /b 1
)

echo.
echo [3/4] Compilando interface, servidor local e app Electron...
call npm run dist:win
if %errorlevel% neq 0 (
  echo [ERRO] Falha ao gerar o executavel Windows.
  pause
  exit /b 1
)

echo.
echo [4/4] Verificando executaveis gerados em "release"...
dir /b "release\*.exe" >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERRO] Nenhum arquivo .exe encontrado na pasta "release".
  pause
  exit /b 1
)

echo Executavel gerado com sucesso na pasta "release"!
dir /b "release\*.exe"
echo.
if exist "release" explorer "release"
pause
