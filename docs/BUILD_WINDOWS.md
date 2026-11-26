# Compilação Desktop e Instalador Windows (.exe) — NovelForge

O NovelForge foi projetado para rodar como aplicativo web local ou como aplicativo **Electron Desktop** independente (sem dependência de navegador externo nem Google AI Studio), com instalador Windows (`.exe` NSIS permitindo escolher a pasta de instalação + executável portátil `.exe`), além de suporte a Linux e macOS.

## Arquitetura do Pacote Desktop

- `electron/main.ts` — Processo principal Electron com trava de instância única, inicialização embutida do servidor compilado `dist-server/server.js` em porta loopback (`127.0.0.1`), proteção de navegação/popups externos, diálogos nativos (`dialog.showOpenDialog`, `dialog.showSaveDialog`) com validação de extensão/tamanho e persistência isolada em `app.getPath('userData')/data`.
- `electron/preload.ts` — Ponte segura `contextBridge` (`window.novelforgeDesktop`) com `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
- `tsconfig.server.json` — Compila o backend (`server.ts` e `server/**/*.ts`) para `dist-server/`, permitindo execução pura com Node.js sem `tsx` ou `vite` em produção.
- `electron-builder.yml` — Configuração NSIS (`oneClick: false`, `allowToChangeInstallationDirectory: true`, atalhos na Área de Trabalho e Menu Iniciar), portátil x64, AppImage/DEB e DMG, com `asarUnpack` para `dictionary-pt` e `sql.js` + ícones em `build/icon.ico` e `build/icon.png`.

## Passos para gerar o instalador `.exe` no Windows (ou CI)

1. Instale as dependências e o Electron Builder em ambiente desktop:
   ```bash
   npm install
   npm install -D electron electron-builder
   ```
2. Compile frontend (`dist/`), backend (`dist-server/`) e processo principal Electron (`dist-electron/`):
   ```bash
   npm run desktop:build
   ```
3. Gere o instalador Windows NSIS (`.exe` com escolha de pasta) e a versão portátil:
   ```bash
   npm run desktop:win
   ```
   Ou apenas o executável portátil:
   ```bash
   npm run desktop:portable
   ```
4. Os artefatos serão gerados na pasta `release/`:
   - `NovelForge-Setup-1.0.0-x64.exe` (Instalador NSIS com escolha de diretório, atalho na Área de Trabalho e Menu Iniciar)
   - Executável portátil `.exe` pronto para rodar sem instalação.

## Persistência Local e Backups no Desktop

- Banco SQLite (`novelforge.sqlite`) salvo em `app.getPath('userData')/data` via variável `NOVELFORGE_DATA_DIR`.
- Em modo Desktop (`NOVELFORGE_DESKTOP=1`), o usuário pode selecionar livremente uma pasta de backup (como `Documentos/NovelForge`) através do seletor nativo de diretório.

## Integração Opcional Direta com Google Docs API

- O NovelForge importa arquivos `.docx`, `.odt`, `.html`, `.md` e `.txt` 100% offline.
- Para conexão direta via OAuth2 no aplicativo desktop instalado, crie um **Client ID OAuth 2.0 do tipo Desktop App** no Google Cloud Console (com redirect loopback `http://127.0.0.1` e escopo `https://www.googleapis.com/auth/drive.readonly`) para evitar dependências de origem web do Google AI Studio.
