# NovelForge Mobile (Android) — Guia de Compilação e Instalação (.apk)

Este guia explica como gerar o arquivo **APK** instalável do **NovelForge** para smartphones e tablets Android usando **Capacitor**, mantendo o aplicativo **Windows (Electron)** intacto e funcional.

---

## 1. Requisitos no Computador de Build

Instale as seguintes ferramentas no Windows (ou Linux/macOS):

1. **Node.js 20 LTS ou superior**: https://nodejs.org/
2. **Java JDK 17 ou 21** (recomendado: **Eclipse Temurin JDK 21** ou o JBR incluso no Android Studio):
   - Verifique no terminal:
     ```bat
     java -version
     ```
3. **Android Studio** (inclui o **Android SDK**, **Platform Tools / ADB** e **Build-Tools**):
   - Baixe em: https://developer.android.com/studio
   - Durante a instalação, garanta que estejam marcados:
     - **Android SDK Platform** (API 35 ou superior)
     - **Android SDK Build-Tools**
     - **Android SDK Platform-Tools**
4. **Variável de ambiente `ANDROID_HOME`**:
   - No Windows, o caminho padrão é:
     ```text
     C:\Users\SEU_USUARIO\AppData\Local\Android\Sdk
     ```
   - O script `build-android.bat` tenta detectar essa pasta automaticamente caso `ANDROID_HOME` ainda não esteja configurada.

---

## 2. Gerar APK Instalável (Debug — Uso Pessoal e Testes)

Na pasta raiz do projeto NovelForge:

1. Dê duplo clique em **`build-android.bat`** (ou execute no terminal):
   ```bat
   build-android.bat
   ```
2. O script irá automaticamente:
   - Verificar Node.js, npm, Java JDK 17+ e Android SDK;
   - Instalar dependências caso `node_modules` ainda não exista;
   - Compilar a interface web + dicionário offline `pt-BR` + SQLite WebAssembly (`npm run build`);
   - Sincronizar os arquivos com o projeto nativo (`npx cap sync android`);
   - Executar o Gradle (`gradlew.bat assembleDebug`);
   - Copiar o instalador final para:
     ```text
     release-android\NovelForge-Android.apk
     ```

> **Segurança de dados**: O script nunca apaga manuscritos locais (`data/novelforge.sqlite`) nem altera os arquivos de build do Windows (`build-windows.bat`, `electron/`, `electron-builder.yml`).

---

## 3. Gerar APK de Release Assinado (Produção)

Para distribuir ou publicar uma versão assinada de produção, você precisa criar uma chave privada (**keystore**). **Nunca commite sua keystore nem suas senhas no Git** (eles já estão protegidos no `.gitignore`).

### 3.1 Criar a keystore (apenas uma vez)

Execute no terminal dentro da pasta raiz do projeto:

```bat
keytool -genkey -v -keystore android\novelforge-release.keystore -alias novelforge -keyalg RSA -keysize 2048 -validity 10000
```

Guarde o arquivo `android\novelforge-release.keystore` e as senhas escolhidas em local seguro.

### 3.2 Configurar `android/keystore.properties`

Crie o arquivo `android\keystore.properties` com o conteúdo abaixo (esse arquivo é ignorado pelo Git):

```properties
storeFile=novelforge-release.keystore
storePassword=SUA_SENHA_DA_KEYSTORE
keyAlias=novelforge
keyPassword=SUA_SENHA_DA_CHAVE
```

*(Alternativamente, você pode passar via variáveis de ambiente: `NOVELFORGE_KEYSTORE_PATH`, `NOVELFORGE_KEYSTORE_PASSWORD`, `NOVELFORGE_KEY_ALIAS` e `NOVELFORGE_KEY_PASSWORD`.)*

### 3.3 Compilar o APK Release Assinado

Execute:

```bat
build-android.bat --release
```

O arquivo assinado será gerado em:

```text
release-android\NovelForge-Android-release.apk
```

---

## 4. Instalar o APK no Smartphone ou Tablet Android

### Opção A — Instalação Direta pelo Celular (Mais Simples)

1. Copie `release-android\NovelForge-Android.apk` para o celular (cabo USB, WhatsApp/Telegram para si mesmo, Google Drive ou e-mail).
2. Abra o arquivo `.apk` no gerenciador de arquivos do Android.
3. Se o Android solicitar permissão, toque em **Configurações** e ative **Permitir desta fonte** (instalação de apps desconhecidos).
4. Toque em **Instalar** e abra o **NovelForge**.

### Opção B — Instalação via Cabo USB (ADB)

1. No Android, ative **Opções do desenvolvedor** → **Depuração USB**.
2. Conecte o celular ao PC e execute:
   ```bat
   adb install -r release-android\NovelForge-Android.apk
   ```

---

## 5. Configurar Login do Google Drive no Android (Opcional)

O NovelForge funciona **100% offline** sem login (editor, banco SQLite local no aparelho, corretor ortográfico/gramatical `pt-BR`, detector de repetições, sinônimos, exportação e compartilhamento nativo).

Caso queira habilitar a sincronização opcional com **Google Docs / Google Drive** no APK Android:

1. No **Google Cloud Console** do seu projeto Firebase (`APIs & Services > Credentials`), crie ou utilize um **OAuth 2.0 Client ID** com o URI de redirecionamento:
   ```text
   com.novelforge.studio://oauth2redirect
   ```
2. Registre o pacote **`com.novelforge.studio`** e as impressões digitais **SHA-1 / SHA-256** da sua keystore no Firebase Console (`Project Settings > Your apps > Android app`).
3. Antes de rodar `build-android.bat`, defina em um arquivo `.env.local` (não versionado):
   ```env
   VITE_GOOGLE_ANDROID_OAUTH_CLIENT_ID=SEU_CLIENT_ID.apps.googleusercontent.com
   ```
4. Recompile o APK com `build-android.bat`.

---

## 6. Abrir no Android Studio (Opcional)

Se desejar depurar em emulador ou celular diretamente pelo Android Studio:

```bat
npm run android:sync
npm run android:open
```

---

## 7. Build do Windows (Preservado)

A versão Desktop Windows (Electron) continua operando exatamente como antes:

```bat
build-windows.bat
```
