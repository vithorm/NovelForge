@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul

cd /d "%~dp0"

echo ============================================================
echo   NovelForge - Gerador de Aplicativo Android (.apk)
echo ============================================================
echo.
echo   Uso:
echo     build-android.bat             ^(Gera APK Debug instalavel^)
echo     build-android.bat --release   ^(Gera APK Release assinado^)
echo.

if not exist "package.json" (
  echo [ERRO] Execute este script na pasta raiz do projeto NovelForge.
  pause
  exit /b 1
)

if not exist "capacitor.config.ts" (
  echo [ERRO] Arquivo capacitor.config.ts nao encontrado na pasta raiz.
  pause
  exit /b 1
)

if not exist "android\" (
  echo [ERRO] Pasta android\ nao encontrada. Execute "npx cap add android" primeiro.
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

where java >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERRO] Java JDK 17+ nao encontrado no PATH.
  echo [DICA] Instale o Android Studio ou o Eclipse Temurin JDK 17/21 e configure JAVA_HOME.
  echo [DICA] Consulte o guia completo em BUILD_ANDROID.md.
  pause
  exit /b 1
)

if "%ANDROID_HOME%"=="" (
  if not "%ANDROID_SDK_ROOT%"=="" (
    set "ANDROID_HOME=%ANDROID_SDK_ROOT%"
  ) else if exist "%LOCALAPPDATA%\Android\Sdk" (
    set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
    echo [INFO] Android SDK detectado automaticamente em: !ANDROID_HOME!
  )
)

if "%ANDROID_HOME%"=="" (
  echo [ERRO] Variavel ANDROID_HOME nao configurada e SDK padrao nao encontrado.
  echo [DICA] Instale o Android Studio ^(SDK Platform + Build-Tools^) e configure ANDROID_HOME.
  echo [DICA] Consulte o guia completo em BUILD_ANDROID.md.
  pause
  exit /b 1
)

if not exist "node_modules\@capacitor\core\package.json" (
  echo [1/2] Instalando dependencias do projeto...
  call npm install --no-audit --no-fund
  if %errorlevel% neq 0 (
    echo [AVISO] Tentando resolver dependencias com --legacy-peer-deps...
    call npm install --no-audit --no-fund --legacy-peer-deps
  )
  if %errorlevel% neq 0 (
    echo [ERRO] Falha ao instalar dependencias do projeto.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Dependencias ja instaladas.
)

echo.
echo [2/2] Compilando web, sincronizando Capacitor e gerando APK...
call node scripts/build-android.mjs %*
if %errorlevel% neq 0 (
  echo.
  echo [ERRO] Falha ao gerar o APK Android. Verifique as mensagens acima.
  pause
  exit /b 1
)

echo.
echo Arquivos gerados em "release-android":
dir /b "release-android\*.apk"
echo.
if exist "release-android" explorer "release-android"
pause
